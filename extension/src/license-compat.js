// License Compatibility — deterministic SPDX-bucket comparison. No AI, no network,
// runs instantly from library data. Tells you whether a new dependency's license
// conflicts with what you already have.
// Implemented in Blood: core/repo_health.blood.
import { call } from './core/bridge.js';

/** Canonical SPDX id → compatibility bucket. */
export const SPDX_BUCKETS = call('license-compat.SPDX_BUCKETS');

/**
 * Normalize a license string to a canonical SPDX id, then map to a bucket.
 * @param {string} license
 * @returns {'permissive'|'weak-copyleft'|'strong-copyleft'|'unknown'}
 */
export function bucketFor(license) {
  return call('license-compat.bucketFor', license);
}

export function bucketLabel(bucket) {
  return call('license-compat.bucketLabel', bucket);
}

/**
 * One-to-one compatibility check between two licenses.
 * @returns {{ status: 'ok'|'warn'|'conflict', note: string }}
 */
export function checkPairCompat(licenseA, licenseB) {
  return call('license-compat.checkPairCompat', licenseA, licenseB);
}

/**
 * Check the current repo's license against all repos in the library.
 * @param {string} currentLicense - SPDX id of the repo being scanned
 * @param {{ repoId: string, license: string }[]} libraryRepos
 * @returns {{ currentBucket, bucketCounts, concerns, summary, totalChecked }}
 */
export function checkLibraryCompat(currentLicense, libraryRepos) {
  return call('license-compat.checkLibraryCompat', currentLicense, libraryRepos);
}
