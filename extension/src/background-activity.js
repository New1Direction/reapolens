// Detect whether a session entry has any on-demand lens flow running in the MV3 background
// service worker, so the output tab can keep the worker warm for its full duration. Every
// post-scan lens (Deep Dive, Systems/Ideate/Prioritize, Synergies, Combinator, Versus,
// SKTPG, Docs Quality, Maintenance, Fits-Stack, Ask) fires AI work AFTER the scan keepalive
// is released — without this they share Deep Dive's "worker suspended mid-run → frozen
// forever" bug. The top-level scan is intentionally excluded: it is covered by the keepalive
// acquired in init() on page load, and every RERUN reloads the page.
//
// Pure + testable; the output tab wires the side effects (port connect/disconnect, timers).
// Implemented in Blood: core/session.blood.
import { call } from './core/bridge.js';

const [STATUS_SLOTS, LENS_RUN_SLOTS] = call('background-activity.SLOTS');
const status = (slot) => ({ status: slot?.status });

/** Only the statuses cross to the core: a session entry also holds whole analyses. */
function statuses(entry) {
  const out = { deepDive: status(entry.deepDive), askRepo: { pending: status(entry.askRepo?.pending) } };
  for (const slot of STATUS_SLOTS) out[slot] = status(entry[slot]);
  for (const slot of LENS_RUN_SLOTS) {
    const runs = Object.entries(entry[slot]?.runs || {});
    out[slot] = { runs: Object.fromEntries(runs.map(([name, run]) => [name, status(run)])) };
  }
  return out;
}

/**
 * A compact, order-independent string of every in-flight slot's status. The output tab
 * compares successive signatures: a change means work PROGRESSED (reset the stall bound),
 * an unchanged non-empty signature means it may be STALLED.
 * @returns {string}
 */
export function lensActivitySignature(entry) {
  return entry && typeof entry === 'object'
    ? call('background-activity.lensActivitySignature', statuses(entry))
    : '';
}

/** True when any on-demand lens flow is running. */
export function anyLensInFlight(entry) {
  return lensActivitySignature(entry) !== '';
}
