// repo.ing builder fees for the repo you're looking at.
//
// repo.ing pays a share of every trade on a repo's market to that repo's builders,
// and holds it until a GitHub admin claims it. https://repo.ing/waiting is the public,
// server-rendered list of every repo with fees waiting. RepoLens fetches that one page
// (no repo name, cookies, or user data are sent), matches the current repo locally,
// and the content script draws a strip on the GitHub page.
//
// Pure helpers only: no chrome.* or fetch here, so the parser is unit-testable.
// Implemented in Blood: core/repoing.blood.
import { call } from './core/bridge.js';

export const REPOING_ORIGIN = 'https://repo.ing';

export const WAITING_URL = `${REPOING_ORIGIN}/waiting`;

export const LAUNCH_URL = `${REPOING_ORIGIN}/launch`;

export const WAITING_TTL_MS = 10 * 60 * 1000;

/** `owner/repo` from a github.com pathname, or null for non-repo pages. */
export function repoFromGitHubPath(pathname) {
  return call('repoing.repoFromGitHubPath', pathname);
}

/** Validates an `owner/repo` string passed in a message. */
export function isRepoName(value) {
  return call('repoing.isRepoName', value);
}

/**
 * Parse https://repo.ing/waiting into a map keyed by lowercase `owner/repo`.
 * Each row on that page links the market (/token/<mint>), the GitHub repo, shows
 * "$X waiting" and "≈ N SOL", and links the claim page (/claim/<GitHub repo id>).
 * Links are rebuilt from the extracted ids, never copied, so only repo.ing URLs come out.
 * @returns {Record<string, {repo:string, usd:number, sol:number|null, tokenUrl:string|null, claimUrl:string|null}>}
 */
export function parseWaitingPage(html) {
  return call('repoing.parseWaitingPage', html);
}

/** The entry for `owner/repo`, case-insensitive, or null. */
export function feesFor(table, repo) {
  if (!table || !isRepoName(repo)) return null;
  return table[call('repoing.key', repo)] ?? null;
}

/** True when a cached `{ fetchedAt }` reading is still fresh. */
export function isFresh(cached, now = Date.now(), ttl = WAITING_TTL_MS) {
  return Boolean(
    cached &&
    typeof cached.fetchedAt === 'number' &&
    now - cached.fetchedAt >= 0 &&
    now - cached.fetchedAt < ttl
  );
}

/** "$1,985.01" */
export function formatUsd(usd) {
  return call('repoing.formatUsd', usd);
}

/** "≈ 18.07 SOL", or '' when unknown. */
export function formatSol(sol) {
  return call('repoing.formatSol', sol);
}
