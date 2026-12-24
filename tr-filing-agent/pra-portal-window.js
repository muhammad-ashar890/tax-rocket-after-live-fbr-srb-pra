"use strict";

// Portal-only launcher. It is deliberately separate from the job/connection
// flow: no source packet, credentials, agent worker or portal automation.
const PRA_PORTAL_LINK = "taxrocket-connect://pra-portal";
const PRA_LOGIN_URL = "https://e.pra.punjab.gov.pk/public/txplogin.xhtml";
function isPraPortalUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname === "e.pra.punjab.gov.pk" && !url.port && !url.username && !url.password;
  } catch { return false; }
}
function createPraPortalLauncher({ BrowserWindow, dialog, getParent, isBusy }) {
  let portal = null, opening = false;
  return async function openPraPortal() {
    if (opening) return;
    if (portal && !portal.isDestroyed()) { portal.show(); portal.focus(); return; }
    if (isBusy()) {
      await dialog.showMessageBox(getParent() || undefined, { type:"info", title:"TR Filing Agent", message:"A filing is in progress. Please wait until it pauses before opening PRA." });
      return;
    }
    opening = true;
    try {
      const choice = await dialog.showMessageBox(getParent() || undefined, {
        type:"question", title:"TR Filing Agent", message:"Open the official PRA sign-in?",
        detail:"This opens PRA only. No information is sent from TaxRocket and no autofill, submission or payment is performed.",
        buttons:["Open PRA", "Cancel"], defaultId:0, cancelId:1,
      });
      if (choice.response !== 0 || isBusy()) return;
      portal = new BrowserWindow({ title:"TR Filing Agent — PRA", width:1200, height:800, minWidth:800, minHeight:600, autoHideMenuBar:true,
        webPreferences:{ partition:"pra-portal-only", nodeIntegration:false, contextIsolation:true, sandbox:true } });
      const win = portal;
      win.on("closed", () => { if (portal === win) portal = null; });
      const restrict = (event, url) => { if (!isPraPortalUrl(url)) event.preventDefault(); };
      win.webContents.on("will-navigate", restrict);
      win.webContents.on("will-redirect", restrict);
      win.webContents.setWindowOpenHandler(() => ({ action:"deny" }));
      try { await win.loadURL(PRA_LOGIN_URL); }
      catch { if (!win.isDestroyed()) await dialog.showMessageBox(win, { type:"error", title:"PRA could not be opened", message:"The PRA sign-in page could not be loaded. Check your connection and try again." }); }
    } finally { opening = false; }
  };
}
module.exports = { PRA_PORTAL_LINK, PRA_LOGIN_URL, isPraPortalUrl, createPraPortalLauncher };
