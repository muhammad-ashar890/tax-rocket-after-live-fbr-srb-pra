"use strict";
// Standalone developer-only entry point. Deliberately does not load main.js,
// the local bridge, portal agents, preload scripts, workers or job handlers.
const { app } = require("electron");
const { launchManualObservation } = require("./pra-manual-observation-core");
if (!launchManualObservation(require("electron"), process.env).started) app.quit();
