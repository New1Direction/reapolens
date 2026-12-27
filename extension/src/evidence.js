// The evidence check: public facts about a repo or package, judged by fixed rules. No AI.
//
// Implemented in Blood: core/decision (what to read, what it means), core/evidence_card.blood.
// This file does the reading and keeps the card on the analysis page up to date.
import { call } from './core/bridge.js';

const TIMEOUT_MS = 20_000;
const MAX_CHARS = 8_000_000;
/** Below this many GitHub requests, scans come first and the check waits for a click. */
const RESERVE = 20;
const PLATFORMS = ['github', 'npm', 'pypi'];

/** One address the core asked for. Whatever goes wrong becomes status 0. */
async function read({ url, post = '', accept = '' }) {
  try {
    const r = await fetch(url, {
      credentials: 'omit',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { ...(accept && { Accept: accept }), ...(post && { 'Content-Type': 'application/json' }) },
      ...(post && { method: 'POST', body: post }),
    });
    const body = r.ok ? await r.text() : '';
    return body.length > MAX_CHARS
      ? { url, post, status: 0, body: '' }
      : { url, post, status: r.status, body };
  } catch {
    return { url, post, status: 0, body: '' };
  }
}

/** Reads until the core has enough; resolves to its verdicts, { production, prototype }. */
export async function gatherEvidence({ platform, repoId }) {
  const now = Date.now();
  const replies = [];
  while (true) {
    const step = call('evidence.step', platform, repoId, now, replies);
    if (!step.ask) return step;
    replies.push(...(await Promise.all(step.ask.map(read))));
  }
}

/** GitHub requests left this hour. Asking is free. */
async function requestsLeft() {
  try {
    return JSON.parse((await read({ url: 'https://api.github.com/rate_limit' })).body).resources.core
      .remaining;
  } catch {
    return null;
  }
}

/** The card. The page moves `box` from the loading screen to the verdict. */
export function evidenceCheck() {
  const box = document.createElement('section');
  box.id = 'evidence-check';
  let repo = null;
  let verdicts = null;
  let mode = 'production';

  const draw = (state, fn, arg) => {
    box.dataset.state = state;
    box.innerHTML = call(`evidence.${fn}`, arg);
  };
  const show = () => draw('done', 'card', verdicts[mode]);

  async function check() {
    const key = `evidence_${repo.platform}:${repo.repoId}`;
    draw('busy', 'waiting');
    verdicts = await gatherEvidence(repo);
    show();
    await chrome.storage.session.set({ [key]: verdicts }).catch(() => {}); // no room: it is only a cache
  }

  /** Runs once per page. Without `auto` it only offers the button. */
  async function start({ platform, repoId }, auto = true) {
    if (repo || !repoId || !PLATFORMS.includes(platform)) return;
    repo = { platform, repoId };
    const key = `evidence_${platform}:${repoId}`;
    verdicts = (await chrome.storage.session.get(key).catch(() => ({})))[key];
    if (verdicts) return show();
    if (!auto) return draw('idle', 'offer');
    const left = await requestsLeft();
    if (left >= RESERVE) return check();
    draw('idle', 'offer', left);
  }

  box.addEventListener('click', async ({ target }) => {
    if (target.closest('[data-check]')) return check();
    const picked = target.closest('[data-mode]')?.dataset.mode;
    if (!picked || picked === mode) return;
    mode = picked;
    const open = box.querySelector('details').open;
    show();
    box.querySelector('details').open = open;
    box.querySelector(`[data-mode="${mode}"]`).focus();
  });
  return { box, start };
}
