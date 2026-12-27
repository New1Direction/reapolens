// settings-backup.js — pure transforms for exporting / importing RepoLens
// settings (theme, tone, model picks, routing, etc.) as a portable JSON file.
//
// Security by construction: an ALLOWLIST drives both directions, so API keys,
// OAuth tokens, and credentials are never written to an export and never applied
// from an import — a settings file is always safe to share or sync. No chrome,
// no DOM; the IO glue lives in options.js.
// Implemented in Blood: core/backup.blood.
import { call } from './core/bridge.js';

export const SETTINGS_BACKUP_FORMAT = call('settings-backup.SETTINGS_BACKUP_FORMAT');

export const SETTINGS_BACKUP_VERSION = call('settings-backup.SETTINGS_BACKUP_VERSION');

/** The only keys that ever cross the export/import boundary. Anything not here
 *  — every *Key, *Refresh, *Credentials, *Expiry secret — is excluded. */
export const SAFE_SETTING_KEYS = call('settings-backup.SAFE_SETTING_KEYS');

/**
 * Build a versioned settings envelope from a chrome.storage.local snapshot.
 * Only allowlisted (non-secret) keys are included. `exportedAt` is injectable
 * for deterministic tests.
 * @param {object} settings
 * @param {{ exportedAt?: string }} [opts]
 * @returns {object}
 */
export function buildSettingsBackup(settings, { exportedAt } = {}) {
  return call('settings-backup.buildSettingsBackup', settings, exportedAt || new Date().toISOString());
}

/**
 * Validate a parsed settings file and return the allowlisted settings to apply.
 * Never throws; `value` is always a safe object containing only known keys, so a
 * tampered file (with injected `anthropicKey`, `__proto__`, etc.) can't apply a
 * secret or an unknown key.
 * @param {unknown} obj
 * @returns {{ ok: boolean, errors: string[], value: object }}
 */
export function validateSettingsBackup(obj) {
  return call('settings-backup.validateSettingsBackup', obj);
}
