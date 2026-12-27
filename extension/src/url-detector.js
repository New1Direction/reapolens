// Implemented in Blood: core/url_detector.blood.
import { call } from './core/bridge.js';

/**
 * Detects whether a URL is a supported repo page and extracts its identity.
 * @param {string} url
 * @returns {{ platform: 'github'|'gitlab'|'npm'|'pypi', repoId: string } | null}
 */
export function detectPlatform(url) {
  return call('url-detector.detectPlatform', url);
}
