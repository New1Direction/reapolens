// Analysis cache + history — persists each completed scan in chrome.storage.local
// keyed by repo, so revisiting a repo loads instantly (no AI call) and Options can
// list everything analyzed. Lens results (session-only) and the raw README are
// not cached.
// Implemented in Blood: core/backup.blood.
import { call } from './core/bridge.js';

const PREFIX = 'rlcache:';
const ASK_PREFIX = 'repolens_ask_';

export function cacheKey(platform, repoId) {
  return call('cache.cacheKey', platform, repoId);
}

/** Store a completed analysis (trimmed of README + transient lens results). */
export async function cacheAnalysis(platform, repoId, data) {
  await chrome.storage.local.set({
    [cacheKey(platform, repoId)]: call('cache.trim', platform, repoId, data, Date.now()),
  });
}

export async function getCached(platform, repoId) {
  const k = cacheKey(platform, repoId);
  return (await chrome.storage.local.get(k))[k] || null;
}

/** All cached analyses, newest first. */
export async function listCached() {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([k]) => k.startsWith(PREFIX))
    .map(([, v]) => v)
    .sort((a, b) => (b.cachedAt || 0) - (a.cachedAt || 0));
}

export async function removeCached(platform, repoId) {
  await chrome.storage.local.remove(cacheKey(platform, repoId));
}

/** Open a cached/saved analysis in a fresh output tab — instant, no AI call.
 * Shared by Options' History list and the Library's cards. */
export async function openCachedAnalysis(analysis) {
  const key = 'repolens_' + crypto.randomUUID();
  await chrome.storage.session.set({ [key]: { ...analysis, cached: true, loading: false } });
  chrome.tabs.create({ url: chrome.runtime.getURL(`output-tab.html?key=${key}`) });
}

/** Restore cached analyses from a backup. 'replace' clears the cache first;
 * 'merge' (default) upserts by repo. Only entries for known platforms are
 * accepted, so a crafted backup can't inject odd cache keys. Returns how many
 * entries were written. */
export async function importCache(entries = [], { mode = 'merge' } = {}) {
  if (mode === 'replace') await clearCache();
  const list = entries || [];
  const keys = call('cache.importable', list);
  const obj = {};
  keys.forEach((k, i) => {
    // Trimmed like an entry RepoLens saved itself: a file can't bring in more than a scan would.
    if (k) obj[k] = call('cache.trim', list[i].platform, list[i].repoId, list[i], list[i].cachedAt);
  });
  if (Object.keys(obj).length) await chrome.storage.local.set(obj);
  return keys.filter(Boolean).length;
}

/** Remove every cached analysis (the rlcache:* keys), leaving settings intact.
 * Returns the number of entries cleared. */
export async function clearCache() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith(PREFIX));
  if (keys.length) await chrome.storage.local.remove(keys);
  return keys.length;
}

export async function removeAskHistory(repoId) {
  const id = String(repoId || '');
  if (!id) return;
  await chrome.storage.local.remove(`${ASK_PREFIX}${id}`);
}

export async function clearAskHistory() {
  const all = await chrome.storage.local.get(null);
  const keys = Object.keys(all).filter((k) => k.startsWith(ASK_PREFIX));
  if (keys.length) await chrome.storage.local.remove(keys);
  return keys.length;
}
