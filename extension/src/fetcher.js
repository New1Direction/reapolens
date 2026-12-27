// Implemented in Blood: core/store.blood.
import { call } from './core/bridge.js';
import { decodeBase64 } from './base64.js';

const REPO_FETCH_TIMEOUT_MS = 20_000;

async function fetchWithTimeout(url, init, label = 'Repository request') {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), REPO_FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, { ...(init || {}), signal: ctrl.signal });
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error(`${label} timed out after 20s`);
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchJson(url, headers) {
  const r = await fetchWithTimeout(url, headers ? { headers } : undefined, 'Repository metadata');
  if (!r.ok) throw new Error(`HTTP ${r.status} for ${url}`);
  return r.json();
}

/** The body of a response the scan can do without; null when it failed. */
const optionalJson = async (res) => (res?.ok ? res.json().catch(() => null) : null);

// Authorization header for GitHub when a caller supplies a token; the extension passes none.
const ghHeaders = (opts) => (opts?.githubToken ? { Authorization: `Bearer ${opts.githubToken}` } : null);

export async function fetchRepoData(platform, repoId, opts = {}) {
  if (platform === 'github') return fetchGitHub(repoId, opts);
  if (platform === 'gitlab') return fetchGitLab(repoId);
  if (platform === 'npm') return fetchNpm(repoId);
  if (platform === 'pypi') return fetchPyPI(repoId);
  throw new Error(`Unsupported platform: ${platform}`);
}

async function fetchGitHub(repoId, opts = {}) {
  const headers = ghHeaders(opts);
  const init = headers ? { headers } : undefined;
  const [meta, readmeRes, langRes] = await Promise.all([
    fetchJson(`https://api.github.com/repos/${repoId}`, headers),
    fetchWithTimeout(`https://api.github.com/repos/${repoId}/readme`, init, 'GitHub README').catch(() => ({
      ok: false,
    })),
    fetchWithTimeout(`https://api.github.com/repos/${repoId}/languages`, init, 'GitHub languages').catch(
      () => ({ ok: false })
    ),
  ]);
  const file = readmeRes.ok ? await readmeRes.json().catch(() => null) : null;
  const readme = file?.encoding === 'base64' ? decodeBase64(file.content) : '';
  return call('fetcher.github', repoId, meta, readme, await optionalJson(langRes));
}

async function fetchGitLab(repoId) {
  const encoded = encodeURIComponent(repoId);
  const [meta, readmeRes, langRes] = await Promise.all([
    fetchJson(`https://gitlab.com/api/v4/projects/${encoded}`),
    fetchWithTimeout(
      `https://gitlab.com/api/v4/projects/${encoded}/repository/files/README.md/raw?ref=HEAD`,
      undefined,
      'GitLab README'
    ).catch(() => null),
    fetchWithTimeout(
      `https://gitlab.com/api/v4/projects/${encoded}/languages`,
      undefined,
      'GitLab languages'
    ).catch(() => ({ ok: false })),
  ]);
  const readme = readmeRes?.ok ? await readmeRes.text() : '';
  return call('fetcher.gitlab', repoId, meta, readme, await optionalJson(langRes));
}

async function fetchNpm(repoId) {
  const {
    description,
    readme,
    versions,
    'dist-tags': tags,
  } = await fetchJson(`https://registry.npmjs.org/${repoId}`);
  // A registry entry lists every version ever published; only the latest one matters.
  return call('fetcher.npm', repoId, { description, readme }, versions?.[tags?.latest]);
}

/**
 * Fetch GitHub-specific maintenance signals: last push, archived flag,
 * issue/fork counts, and top-5 contributor login + commit share.
 * Returns null for non-GitHub repos or on failure.
 */
export async function fetchMaintenanceSignals(platform, repoId) {
  if (platform !== 'github') return null;
  try {
    const [meta, contribRes] = await Promise.all([
      fetchJson(`https://api.github.com/repos/${repoId}`),
      fetchWithTimeout(
        `https://api.github.com/repos/${repoId}/contributors?per_page=5&anon=0`,
        undefined,
        'GitHub contributors'
      ).catch(() => ({ ok: false })),
    ]);
    return call('fetcher.signals', meta, await optionalJson(contribRes));
  } catch {
    return null;
  }
}

async function fetchPyPI(repoId) {
  const { info } = await fetchJson(`https://pypi.org/pypi/${repoId}/json`);
  return call('fetcher.pypi', repoId, info);
}
