const statusCard = document.getElementById("statusCard");
const apiBaseUrl = document.getElementById("apiBaseUrl");
const tokenState = document.getElementById("tokenState");
const accountReferenceInput = document.getElementById("accountReference");
const openLoginButton = document.getElementById("openLoginButton");

const agent = window.taxRocketAgent;
const exportInspectionButton = document.getElementById(
  "exportInspectionButton",
);
const agentBuild = document.getElementById("agentBuild");
const statusHistory = document.getElementById("statusHistory");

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

function setStatus(kind, message) {
  statusCard.className = `status status-${kind}`;
  statusCard.textContent = message;
  if (statusHistory.lastElementChild?.textContent !== message) {
    const entry = document.createElement("li");
    entry.textContent = message;
    statusHistory.appendChild(entry);
    while (statusHistory.children.length > 12)
      statusHistory.firstElementChild.remove();
  }
}

function renderLaunchState(nextState) {
  agentBuild.textContent = `Build: ${nextState?.agentBuild || "unknown — restart the updated agent"}`;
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

  openLoginButton.textContent = isSrbFlow()
    ? "Show e-SRB window"
    : isFbrFlow()
      ? "Show IRIS window"
      : "Show portal window";
  exportInspectionButton.textContent = isSrbFlow()
    ? "Export e-SRB structure"
    : "Export IRIS structure";

  apiBaseUrl.textContent = launchState.apiBaseUrl || "Not connected";
  tokenState.textContent = launchState.token ? "Ready" : "Not received";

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
    exportInspectionButton.disabled = false;
  }
});

bootstrap();
