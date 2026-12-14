"use strict";

const { randomUUID } = require("node:crypto");
const PRA_LOGIN_URL = "https://e.pra.punjab.gov.pk/public/txplogin.xhtml";

// Exact origin only. No userinfo, alternative ports, subdomains, or redirects.
function isAllowedPraUrl(raw) {
  try {
    const u = new URL(raw);
    return u.protocol === "https:" && u.hostname === "e.pra.punjab.gov.pk" &&
      !u.username && !u.password && !u.port;
  } catch { return false; }
}

/**
 * Manual developer observation only: NOT a TaxRocket connection and NOT a
 * read-only enforcement boundary. The human can change data on the real site.
 * Never connect this window to the desktop bridge, job workers, or app state.
 */
function launchManualObservation(electron, env) {
  const { app, BrowserWindow, dialog, session } = electron;
  if (app.isPackaged || env.TAXROCKET_PRA_DEV_MANUAL !== "1") {
    return { started: false, reason: "disabled" };
  }
  app.commandLine.appendSwitch("disable-http-cache");
  app.whenReady().then(async () => {
    const answer = await dialog.showMessageBox({
      type: "warning",
      title: "PRA manual development observation",
      message: "Real PRA portal: authentication is not verified by TaxRocket.",
      detail: "This is a separate, manual development window, not PRA Connect. Sign in directly on the official site only. Do not create or save a return, upload, generate a PSID, submit or pay. This window cannot prevent manual changes. Close it when done. No account details or screenshots are sent to TaxRocket by this tool.",
      buttons: ["Cancel", "Open official PRA login"],
      defaultId: 0,
      cancelId: 0,
      noLink: true,
    });
    if (answer.response !== 1) { app.quit(); return; }
    // Non-persistent, per-launch partition, isolated from FBR/SRB sessions.
    const isolated = session.fromPartition(`pra-manual-observation-${randomUUID()}`, { cache: false });
    isolated.setPermissionRequestHandler((_wc, _permission, done) => done(false));
    isolated.setPermissionCheckHandler(() => false);
    isolated.on("will-download", (event) => event.preventDefault());
    isolated.webRequest.onBeforeRequest((details, done) => done({ cancel: !isAllowedPraUrl(details.url) }));
    const window = new BrowserWindow({
      width: 1200, height: 800,
      title: "PRA manual observation — authentication not verified",
      webPreferences: {
        session: isolated, sandbox: true, contextIsolation: true,
        nodeIntegration: false, webSecurity: true, devTools: false, spellcheck: false,
      },
    });
    window.setMenuBarVisibility(false);
    window.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
    for (const eventName of ["will-navigate", "will-redirect"]) {
      window.webContents.on(eventName, (event, url) => { if (!isAllowedPraUrl(url)) event.preventDefault(); });
    }
    window.webContents.on("page-title-updated", (event) => event.preventDefault());
    window.on("closed", () => {
      // Best effort only; the non-persistent partition remains the primary control.
      Promise.resolve().then(() => isolated.clearStorageData()).catch(() => {}).finally(() => app.quit());
    });
    // Never report a successful connection on page load. Do not inspect DOM,
    // record URLs or cookies, issue jobs, or automate portal controls.
    try { await window.loadURL(PRA_LOGIN_URL); }
    catch { dialog.showErrorBox("PRA portal unavailable", "The official PRA login could not be opened. Authentication was not verified."); }
  }).catch(() => { app.quit(); });
  return { started: true, reason: "manual-window-only" };
}
module.exports = { PRA_LOGIN_URL, isAllowedPraUrl, launchManualObservation };
