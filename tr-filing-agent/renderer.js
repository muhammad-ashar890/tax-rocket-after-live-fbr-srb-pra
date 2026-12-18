const statusCard = document.getElementById("statusCard");
const accountReferenceInput = document.getElementById("accountReference");
const cnicGroup = document.getElementById("cnicGroup");
const openLoginButton = document.getElementById("openLoginButton");

const agent = window.taxRocketAgent;
const exportInspectionButton = document.getElementById(
  "exportInspectionButton",
);
const statusHistory = document.getElementById("statusHistory");
const statusNext = document.getElementById("statusNext");
const statusDetailWrap = document.getElementById("statusDetailWrap");
const statusDetail = document.getElementById("statusDetail");
const startCta = document.getElementById("startCta");

// The portal window is open once the user clicked Show IRIS window or the
// agent announced it is opening the sign-in window itself. Export needs it.
let portalOpened = false;

function syncExportButton() {
  exportInspectionButton.disabled = !portalOpened;
  exportInspectionButton.title = portalOpened
    ? ""
    : "Open the IRIS window first";
}

function markPortalOpened() {
  if (portalOpened) return;
  portalOpened = true;
  syncExportButton();
}

/// Rewrite raw internal/runtime strings into messages a filer can act on.
/// Nothing is dropped: unknown messages pass through unchanged.
const TOKEN_WORDS = {
  unverified_target: "unverified entry",
  wealth_setup_failed: "wealth setup failed",
};

function tokenWords(token) {
  return TOKEN_WORDS[token] || token.replace(/_/g, " ");
}

function friendlyMessage(message) {
  // Raw driver tags ([business_already_listed]) never belong on screen.
  message = message.replace(/ \[[a-z][a-z0-9_]+\]$/, "");
  if (message === "fetch failed" || message.startsWith("fetch failed")) {
    return "Could not reach TaxRocket. Start this agent from the web app and make sure TaxRocket is still running.";
  }
  const ipc = /^Error invoking remote method '[^']+':\s*(?:Error:\s*)?/.exec(
    message,
  );
  if (ipc) {
    const rest = message.slice(ipc[0].length).trim();
    if (rest) return rest;
  }
  if (/^Agent started — main .* Both versions must match\.$/.test(message)) {
    return "Agent started.";
  }
  const autofill = /^Autofill: (LIVE|DRY RUN|OFF)\b/.exec(message);
  if (autofill) {
    if (autofill[1] === "LIVE") {
      return "Automatic entry is on: the agent will type the approved figures.";
    }
    if (autofill[1] === "DRY RUN") {
      return "Dry run mode: the agent will only report what it would type.";
    }
    return "Automatic entry is off: the agent will only read the FBR window.";
  }
  // The critical wealth message as one complete, actionable line.
  if (/^Wealth reconciliation does NOT balance:/.test(message)) {
    const amount = /PKR (-?[\d,]+)/.exec(message);
    return `Wealth reconciliation does NOT balance: Unreconciled Amount (703000) is PKR ${amount ? amount[1] : "—"} — an outflow is missing (personal expenses, tax paid, gift, loan) or an asset was sold. Fix it in FBR before saving.`;
  }
  // Per-field refusal lines: `923184 "..." -> unverified_target`.
  const refusal = /^(.+?) -> ([a-z][a-z0-9_]*)( \(column: [^)]*\))?$/.exec(
    message,
  );
  if (refusal) {
    return `${refusal[1]} (skipped: ${tokenWords(refusal[2])})${refusal[3] || ""}`;
  }
  // Summaries that list skipped tokens: "1 unverified_target".
  if (message.includes("skipped: ")) {
    message = message.replace(/\b[a-z]+(?:_[a-z]+)+\b/g, tokenWords);
  }
  // Raw check figures: (703000=-20490000) → (703000 = -20,490,000).
  message = message.replace(
    /\((\d{4,6})=(-?\d+)\)/g,
    (_match, code, num) => `(${code} = ${Number(num).toLocaleString("en-US")})`,
  );
  return message;
}

let launchState = {
  flow: "fbr",
  token: "",
  apiBaseUrl: "",
  accountReference: "",
};

function isSrbFlow() {
  return launchState.flow === "srb";
}

function isFbrFlow() {
  return launchState.flow === "fbr";
}

/// Split a raw status string into a user-facing headline, an optional
/// next-step instruction and optional technical detail. Short plain messages
/// pass through untouched; long technical pauses keep their full text in the
/// details panel so nothing is lost for support or review.
function presentStatus(rawMessage) {
  const message = friendlyMessage(rawMessage);
  // When anything was rewritten or cut, the untouched original stays available
  // under Show technical details (support still sees exactly what happened).
  const rawDetail = message !== rawMessage ? rawMessage : undefined;
  if (/^Could not reach TaxRocket\./.test(message)) {
    return {
      headline: message,
      next: "Open this agent from TaxRocket (Open Desktop Agent), then try again.",
      detail: rawDetail,
    };
  }
  const pauseMatch =
    /^(\d+\/\d+) approved field\(s\) were entered and read back, but the return is not complete:\s*([\s\S]*)$/.exec(
      message,
    );
  if (pauseMatch) {
    return {
      headline: `${pauseMatch[1]} approved fields were entered and read back, but the return is not complete yet.`,
      next: "Review the reason in the technical details with your client, correct the row in the FBR window, then press Save in FBR yourself and confirm row 703000 shows 0. Nothing was saved, submitted or paid.",
      detail: rawDetail || message,
    };
  }
  if (message.length > 220) {
    const firstStop = message.indexOf(". ");
    let cut = firstStop > 40 && firstStop < 220 ? firstStop + 1 : 220;
    let head = message.slice(0, cut);
    if (cut < message.length) {
      // Never cut mid-word.
      const space = head.lastIndexOf(" ");
      if (space > 160) head = head.slice(0, space);
      return { headline: `${head.trim()}…`, detail: rawDetail || message };
    }
  }
  return { headline: message, detail: rawDetail };
}

// Hide known internal FBR progress events without suppressing user actions or errors.
// Do not infer filing success from these navigation events.
function fbrProgressMessage(kind, message) {
  if (!isFbrFlow()) return message;
  // Do not retain the internal build string under technical details either.
  if (/^Agent started — main .* Both versions must match\.$/.test(message))
    return "Agent started.";
  if (kind !== "progress") return message;
  if (/^(Job claimed:|Running local desktop automation for job )/i.test(message))
    return "Preparing your filing...";
  if (/^Real FBR mode active for this filing\.?$/i.test(message))
    return "Connected to FBR for this filing.";
  if (/^(Original 114\(1\)|Route=|Main .*navigator |Navigation checkpoint:|No blocking dialog detected|Agent window opened \(partition:|Job log saved to:|Read-only portal structure saved to:|Pause evidence saved:)/i.test(message))
    return null;
  if (/^draft-tab:\s*already_active/i.test(message)) return null;
  if (/^economic-transactions-start:.*(?:outside_visible_area|no click dispatched)/i.test(message))
    return "Checking your return...";
  if (/^Start Return Filing:\s*not_interactable/i.test(message)) return null;
  // Raw JSON diagnostics are not actionable progress. Keep errors untouched.
  if (/^\s*(?:\[\s*\{|\{\s*")/.test(message)) return null;
  return message;
}

function setStatus(kind, message) {
  // Announced sign-in windows count as an open portal for Support tools.
  if (
    /Opening (FBR|e-SRB|portal) sign-in now|login opened/i.test(message) ||
    (isFbrFlow() && /FBR sign-in (?:screen detected|detected|complete)/i.test(message))
  ) {
    markPortalOpened();
  }
  const userMessage = fbrProgressMessage(kind, message);
  if (userMessage === null) return;
  const view = presentStatus(userMessage);
  statusCard.className = `status status-${kind}`;
  statusCard.textContent = view.headline;
  if (view.next) {
    statusNext.hidden = false;
    statusNext.textContent = view.next;
  } else {
    statusNext.hidden = true;
    statusNext.textContent = "";
  }
  if (view.detail) {
    statusDetailWrap.hidden = false;
    statusDetail.textContent = view.detail;
  } else {
    statusDetailWrap.hidden = true;
    statusDetail.textContent = "";
  }
  if (statusHistory.lastElementChild?.textContent !== view.headline) {
    const entry = document.createElement("li");
    entry.textContent = view.headline;
    entry.dataset.kind = kind;
    statusHistory.appendChild(entry);
    while (statusHistory.children.length > 12)
      statusHistory.firstElementChild.remove();
  }
}

function renderLaunchState(nextState) {
  const incomingFlow = String(nextState?.flow || "").toLowerCase();
  launchState = {
    flow:
      incomingFlow === "srb"
        ? "srb"
        : incomingFlow === "dld"
          ? "dld"
          : "fbr",
    token: nextState?.token || "",
    apiBaseUrl: nextState?.apiBaseUrl || "",
    accountReference: nextState?.accountReference || "",
  };

  if (accountReferenceInput.value !== launchState.accountReference) {
    accountReferenceInput.value = launchState.accountReference;
  }
  // The field only appears once TaxRocket has supplied the number, and it is
  // read-only — the value is never typed by hand.
  cnicGroup.hidden = !launchState.accountReference;

  openLoginButton.textContent = isSrbFlow()
    ? "Show e-SRB window"
    : isFbrFlow()
      ? "Show IRIS window"
      : "Show portal window";
  exportInspectionButton.textContent = isSrbFlow()
    ? "Export e-SRB structure"
    : "Export IRIS structure";

  // While nothing is bound yet, the start instruction becomes the visible CTA.
  startCta.classList.toggle(
    "cta-box",
    !(launchState.token && launchState.apiBaseUrl),
  );

  if (launchState.token && launchState.apiBaseUrl) {
    setStatus(
      "ready",
      isSrbFlow()
        ? "Connection request received. e-SRB sign-in will open automatically, and this trusted device will be marked ready after e.srb.gos.pk login is verified."
        : isFbrFlow()
          ? "Connection request received. Iris sign-in will open automatically, and this trusted device will be marked ready after the local ready screen is detected."
          : "Connection request received. Portal sign-in will open automatically, and this trusted device will be marked ready after login.",
    );
  } else {
    setStatus("idle", "Waiting for a connection request from the web app.");
  }
}

async function bootstrap() {
  const initial = await agent.getLaunchState();
  renderLaunchState(initial);

  agent.onLaunchState((payload) => {
    renderLaunchState(payload);
  });

  agent.onStatusUpdate((payload) => {
    setStatus(
      payload?.kind || "idle",
      payload?.message || "Waiting for a connection request from the web app.",
    );
  });
}

accountReferenceInput.addEventListener("input", async () => {
  try {
    await agent.setAccountReference(accountReferenceInput.value);
  } catch (error) {
    setStatus(
      "error",
      error instanceof Error
        ? error.message
        : "Could not update the local taxpayer target.",
    );
  }
});

openLoginButton.addEventListener("click", async () => {
  try {
    await agent.openPortalLogin();
    setStatus(
      "progress",
      isSrbFlow()
        ? "Official e-SRB login opened. Finish sign-in on e.srb.gos.pk and this trusted device will be marked ready automatically."
        : isFbrFlow()
          ? "Official Iris login opened. Finish the local sign-in there and this trusted device will be marked ready automatically."
          : "Official portal login opened. Finish sign-in there and this trusted device will be marked ready automatically.",
    );
    markPortalOpened();
  } catch (error) {
    setStatus(
      "error",
      error instanceof Error
        ? error.message
        : "The login window could not be opened.",
    );
  }
});

exportInspectionButton.addEventListener("click", async () => {
  exportInspectionButton.disabled = true;
  try {
    const result = await agent.exportIrisInspection();
    setStatus(
      "success",
      `Export saved: ${result.filePath}. Review it before sharing.`,
    );
  } catch (error) {
    setStatus(
      "error",
      error instanceof Error ? error.message : "Export failed.",
    );
  } finally {
    syncExportButton();
  }
});

syncExportButton();
bootstrap();
