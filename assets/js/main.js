/** Entry point: start each part of the page on its own, so one failure cannot break the rest. */
import * as ui from "./ui.js";
import { initBacktester } from "./demos/backtester.js";
import { initPricer } from "./demos/pricer.js";
import { initCollisionDemo } from "./demos/collision-demo.js";
import { initResults } from "./demos/results.js";

const parts = [
  ui.initBackdrop, ui.initHeader, ui.initReveal, ui.initCounters, ui.initCardGlow, ui.initFilters,
  ui.initTabs, ui.initTooltip, ui.initCopyEmail, ui.initYear,
  initBacktester, initPricer, initCollisionDemo, initResults,
];

for (const start of parts) {
  try {
    start();
  } catch (error) {
    console.error(`Could not start ${start.name}:`, error);
  }
}

window.siteReady = true;
