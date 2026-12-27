// Maintenance & Abandonment lens — classifies a repo's maintenance health into
// Active / Slowing / Stale / Abandoned using GitHub metadata + contributor signals
// + CI file presence. Pure functions; fetch calls live in fetcher.js.
// Implemented in Blood: core/repo_health.blood.
import { call } from './core/bridge.js';

export const MAINT_BANDS = call('maintenance.MAINT_BANDS');

export const BUS_FACTORS = call('maintenance.BUS_FACTORS');

/** Deterministic band fallback when AI response is missing or malformed. */
export function bandFromSignals(signals) {
  return call('maintenance.bandFromSignals', signals, Date.now());
}

/** Days since pushedAt ISO string, or null if unavailable. */
export function daysSincePush(pushedAt) {
  return call('maintenance.daysSincePush', pushedAt, Date.now());
}

/** Detect CI and project-health signals from the file tree. */
export function ciSignals(tree) {
  return call('maintenance.ciSignals', tree);
}

/**
 * Build the maintenance analysis prompt.
 * @param {object} repoData - { repoId, description, stars, language, license }
 * @param {object|null} signals - output of fetchMaintenanceSignals, or null
 * @param {string[]} tree - file tree from fetchSource
 * @param {number} [today] - injectable Date.now() for tests
 */
export function buildMaintenancePrompt(repoData, signals, tree, today = Date.now()) {
  return call('maintenance.buildMaintenancePrompt', repoData, signals, tree, today);
}

/**
 * Parse the AI maintenance response, falling back to deterministic signals.
 * @param {string} rawText
 * @param {object|null} signals - used for fallback band derivation
 */
export function parseMaintenance(rawText, signals) {
  return call('maintenance.parseMaintenance', rawText, signals, Date.now());
}
