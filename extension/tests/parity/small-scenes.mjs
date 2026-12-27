// The batch, stack, share and What's New pages: their saved data, clicks and keys for pages.mjs.
import { encodeShareCard } from '../../src/share-card.js';
import { rng, str, strs } from './gen.mjs';
import { hostileSmall } from './hostile-scenes.mjs';

const click = s => `$('${s}').click()`;
const typeUrls = text => `type('#batch-urls', ${JSON.stringify(text)})`;
const URLS = [
  'https://github.com/a/b', 'https://github.com/a/b?tab=readme', 'zed/zed', 'https://www.npmjs.com/package/@x/y',
  'https://pypi.org/project/numpy/', 'https://gitlab.com/g/s/p', 'nonsense', 'https://evil.test/<img src=x>', '',
];
const MANY = Array.from({ length: 30 }, (_, i) => `https://github.com/o/r${i}`).join('\n');

/** What the background worker writes while it scans. */
const progress = (done, items) => `
  const keys = Object.keys(await chrome.storage.session.get(null)).filter(x => x.startsWith('repolens_batch_uuid'));
  await chrome.storage.session.set({ [keys[0]]: ${JSON.stringify({ type: 'batch', total: items.length, done, items })} });`;

const batchPage = {
  url: () => 'batch.html',
  data: (s) => {
    const r = rng(31 * (s + 1));
    const session = s % 2 ? { repolens_batch_prefill: r.list(1, 6, () => r.pick(URLS)) } : {};
    return { session, local: { theme: r.pick(['monoink', 'command', 'nope']) } };
  },
  scenes: [
    { name: 'type', steps: [...[URLS.join('\n'), 'a/b, c/d  e/f', '   ', URLS[0], MANY].map(typeUrls), click('#clear-btn')] },
    { name: 'scan', shows: ['BATCH_SCAN', 'Done', 'Rate limited'], steps: [
      typeUrls(URLS.join('\n')),
      [click('#scan-btn'), 100],
      [progress(false, [
        { url: URLS[0], repoId: 'a/b', platform: 'github', status: 'scanning' },
        { url: 'x', status: 'error', error: 'Not a <repo>' },
        { url: URLS[3], repoId: '@x/y', platform: 'npm', status: 'queued' },
      ]), 650],
      [progress(true, [
        { url: URLS[0], repoId: 'a/b', platform: 'github', status: 'done', fit: 'strong' },
        { url: 'x', status: 'error', error: 'Rate limited & <b>' },
        { url: URLS[3], repoId: '@x/y', platform: 'npm', status: 'done', fit: 'risky' },
        { url: 'q', repoId: 'c/d', status: 'done', fit: null },
      ]), 650],
      click('#clear-btn'),
    ] },
  ],
};

const REPOS = ['o/a', 'o/b', 'c', 'left-pad'];
const stackPage = {
  url: d => (d.nokey ? 'stack-tab.html' : 'stack-tab.html?key=s'),
  data: (s) => {
    const r = rng(47 * (s + 1));
    const t = (n = 5) => str(r, n).trim() || 'plain';
    const result = {
      title: t(3),
      summary: r.pick(['', t(12)]),
      roles: REPOS.map(repoId => ({ repoId, role: t(), layer: r.pick(['data', 'infra', 'frontend', 'backend', 'odd']) })),
      integrations: r.list(0, 5, () => ({ from: r.pick(REPOS), to: r.pick(REPOS), glue: t() })),
      gaps: strs(r),
      order: r.pick([[], REPOS, REPOS.slice(1)]),
    };
    return { session: { s: { loading: false, repoIds: REPOS, result } } };
  },
  settle: 300,
  scenes: [
    { name: 'canvas', shows: ['Hide canvas'], steps: [
      [click('#stack-view-canvas'), 120],
      `key('ArrowRight', $('#stack-canvas [tabindex]') ?? document.body)`,
      `key('+', $('#stack-canvas [tabindex]') ?? document.body)`,
      click('#stack-view-canvas'),
      [click('#stack-view-canvas'), 120],
    ] },
    { name: 'waiting', data: (d) => { d.session.later = d.session.s; d.session.s = { loading: true, repoIds: REPOS, status: 'Reading <x>' }; }, steps: [
      [`const { later } = await chrome.storage.session.get('later'); await chrome.storage.session.set({ s: later })`, 500],
    ] },
    { name: 'failed', shows: ['Model <said> no'], data: (d) => { d.session.s = { loading: false, error: 'Model <said> no & left' }; }, steps: [] },
    { name: 'gone', data: (d) => { d.session = {}; }, steps: [['', 450]] },
    { name: 'no key', shows: ['Missing session'], data: (d) => { d.nokey = true; }, steps: [] },
  ],
};

const cardLink = payload => `#${btoa(JSON.stringify(payload))}`;
const sharePage = {
  url: d => `share.html${d.hash}`,
  data: (s) => {
    const r = rng(59 * (s + 1));
    const card = {
      repoId: r.pick(['o/r', 'left-pad', 'x/<b>']), description: 'About <it> & "more"', health: { score: r.int(0, 100) },
      fitLevel: r.pick(['strong', 'solid', 'care', 'risky', 'odd']), eli5: r.pick(['', 'Pads "text" <left>.']),
      license: r.pick(['MIT', '']), stars: r.pick([0, 999, 15234]), language: r.pick(['Rust', '']),
    };
    return { hash: `#${encodeShareCard(card)}` };
  },
  scenes: [
    { name: 'card', shows: ['RepoLens'], steps: [] },
    { name: 'no card', data: (d) => { d.hash = ''; }, steps: [] },
    { name: 'not base64', data: (d) => { d.hash = '#%%%'; }, steps: [] },
    { name: 'other version', data: (d) => { d.hash = cardLink({ v: 9, r: 'a/b' }); }, steps: [] },
    { name: 'odd types', data: (d) => { d.hash = cardLink({ v: 1, r: 7, d: null, h: 'x', f: '<b>', s: '1e9' }); }, steps: [] },
  ],
};

// The port leaves out the subscription sign-ins that 3.1.1 added, and says so (docs/FULL-PARITY.md).
const SIGN_IN = `for (const h of document.querySelectorAll('.sec-title')) {
  if (!h.textContent.startsWith('v3.1.1')) continue;
  h.parentElement.nextElementSibling.textContent = 'The 3.1.1 card';
  h.parentElement.textContent = 'The 3.1.1 heading';
}`;

const whatsNewPage = {
  url: () => 'whats-new.html',
  v3: [SIGN_IN],
  port: [SIGN_IN],
  data: s => ({ local: { theme: ['monoink', 'aubergine', 'command'][s % 3] } }),
  settle: 300,
  scenes: [
    { name: 'tour of Vee', shows: ['v3.2.0 — Store ready.', 'v3.1.0 — Actionable scans.', 'The 3.1.1 card'], steps: [
      ...[0, 1, 2, 3, 4].map(i => `$$('#veeBtns .vbtn')[${i}]?.click()`),
      [`scrollTo(0, 99999)`, 200],
      click('#veeBtns'),
      [`scrollTo(0, 0)`, 60],
    ] },
  ],
};

export const smallPages = {
  batch: { ...batchPage, fixed: hostileSmall.batch },
  stack: { ...stackPage, fixed: hostileSmall.stack },
  share: { ...sharePage, fixed: hostileSmall.share },
  news: whatsNewPage,
};
