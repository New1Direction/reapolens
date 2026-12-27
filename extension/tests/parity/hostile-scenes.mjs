// Every saved text on every page turned into an attack. Nothing may become an element, an attribute or a script link.
const TEXT = `"'></script><img class=pwn src=x onerror=alert(1)><b class=pwn data-x="`;
const LINK = 'javascript:alert(1)//pwn';

/** Words the page chooses between, which a scan can't invent: poisoning them only hides the rest. */
const KEEP = new Set(['status', 'platform', 'theme', 'loading', 'active', 'heartbeatAt', 'savedAt', 'saved_at', 'timestamp', 'cachedAt', 'createdAt', 'updatedAt', 'ts', 'at']);
const SCOPES = new Set(['blueprint', 'corkboard', 'stack']);

/** A copy of `value` with every text poisoned; ids too when `ids` is set, as in a forged backup. */
export function poison(value, ids = false, key = '') {
  if (Array.isArray(value)) return value.map(v => poison(v, ids, key));
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, poison(v, ids, k)]));
  }
  if (typeof value !== 'string' || KEEP.has(key) || SCOPES.has(value)) return value;
  if (!ids && /^(id|repoIds?|key|from|to|a|b|roots|leaves|tab|files)$/i.test(key)) return value;
  if (/url|href|homepage|link/i.test(key)) return LINK;
  return value + TEXT;
}

/** A copy of `value` with a style declaration in place of every number, as a model's reply or a forged backup can have. */
const STYLE = '50%;position:fixed;inset:0;background:url(https://pwn.example/x)';
export function restyle(value, key = '') {
  if (Array.isArray(value)) return value.map(v => restyle(v, key));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, restyle(v, k)]));
  return typeof value === 'number' && !KEEP.has(key) ? STYLE : value;
}

const LOOK = `
  globalThis.__bad ??= [];
  for (const el of document.querySelectorAll('*')) {
    if (el.classList.contains('pwn')) __bad.push('element in ' + (el.parentElement.id || el.parentElement.className));
    for (const { name, value } of el.attributes) {
      if (name === 'style' && /pwn/.test(value)) __bad.push('style in ' + (el.className?.baseVal ?? el.className));
      if (/^on/i.test(name)) __bad.push(name + ' on ' + el.tagName);
      if (/^(href|src|action|formaction|xlink:href)$/i.test(name) && /^\\s*(javascript|data:text|vbscript)/i.test(value)) __bad.push(value.slice(0, 40) + ' in ' + el.tagName + ' ' + el.className);
    }
  }
  globalThis.__texts = (globalThis.__texts ?? 0) + (/class=pwn|pwn\\.example/.test(document.body.textContent) ? 1 : 0);`;
const looking = steps => [LOOK, ...steps.flatMap(([src, wait = 60]) => [[src, wait], LOOK])];
/** Passes when nothing got through and the attack text really was on the page. */
const SEE = `return [[...new Set(globalThis.__bad)], globalThis.__texts > 0];`;

const saved = ids => (d) => {
  for (const [name, rows] of Object.entries(d.stores ?? {})) d.stores[name] = rows.map(row => ({ ...row, payload: poison(row.payload, ids) }));
  for (const [k, v] of Object.entries(d.session ?? {})) d.session[k] = poison(v, ids);
  for (const [k, v] of Object.entries(d.local ?? {})) if (k !== 'theme') d.local[k] = poison(v, ids, k);
};
const attack = (name, steps, change) => ({ name: `Hostile text: ${name}`, data: change ?? saved(false), steps: looking(steps), see: SEE, want: [[], true] });

const restyled = (d) => {
  for (const [name, rows] of Object.entries(d.stores ?? {})) d.stores[name] = rows.map(row => ({ ...row, payload: restyle(row.payload) }));
  for (const [k, v] of Object.entries(d.session ?? {})) d.session[k] = restyle(v);
};

/** For the analysis page; `tab(n)` opens a tab. */
export const hostileOutput = tab => [
  attack('every tab', Array.from({ length: 28 }, (_, i) => [tab(i), i === 19 || i === 27 ? 200 : 40])),
  attack('every tab, forged ids too', Array.from({ length: 28 }, (_, i) => [tab(i), i === 19 || i === 27 ? 200 : 40]), saved(true)),
  attack('styles where numbers belong', Array.from({ length: 28 }, (_, i) => [tab(i), i === 19 || i === 27 ? 200 : 40]), restyled),
  attack('header, share and palette', [[`$('#copy-md')?.click()`], [`$('#add-to-board')?.click()`, 100], [`document.activeElement.blur(); key('k', document.body, { metaKey: true })`, 100]]),
  attack('error screen', [], (d) => { d.session = { k: poison({ error: 'Bad', errorKind: 'auth', platform: 'github', repoId: 'a/b' }, true) }; }),
  attack('loading screen', [['', 300]], (d) => {
    d.session = { k: { loading: true, heartbeatAt: 9e15, platform: 'github', status: 'thinking', ...poison({ repoId: 'a/b', provider: 'X', statusMsg: 'Reading', quickData: { repoId: 'a/b', description: 'x', language: 'Rust', license: 'MIT' } }, true) } };
  }),
];

export const hostileLibrary = [
  ...[false, true].map(ids => attack(ids ? 'cards, views and dialogs, forged ids too' : 'cards, views and dialogs', [
    [`type('#search', 'img')`, 300], [`type('#search', '')`, 300], [`$('#grid .lib-card')?.click()`, 100],
    [`document.activeElement.blur(); key('k', document.body, { metaKey: true })`, 100], [`key('Escape')`],
    ...['#lib-btn-radar', '#lib-btn-corkboard', '#lib-btn-canvas', '#lib-btn-graph', '#lib-btn-grid'].map(b => [`$('${b}')?.click()`, 250]),
  ], saved(ids))),
  attack('styles where numbers belong', ['#lib-btn-radar', '#lib-btn-corkboard', '#lib-btn-canvas', '#lib-btn-graph', '#lib-btn-grid'].map(b => [`$('${b}')?.click()`, 250]), restyled),
];

export const hostileSmall = {
  batch: [attack('failed rows', [
    [`type('#batch-urls', 'https://github.com/a/b')`], [`$('#scan-btn').click()`, 100],
    [`const keys = Object.keys(await chrome.storage.session.get(null)).filter(x => x.startsWith('repolens_batch_uuid'));
      await chrome.storage.session.set({ [keys[0]]: { type: 'batch', total: 2, done: true, items: ${JSON.stringify([
        { url: `x${TEXT}`, status: 'error', error: `No ${TEXT}` },
        { url: LINK, repoId: `a/b${TEXT}`, platform: `github${TEXT}`, status: 'done', fit: `strong${TEXT}` },
      ])} } });`, 650],
  ], () => {})],
  stack: [
    attack('result and canvas', [[`$('#stack-view-canvas').click()`, 250]], saved(true)),
    attack('error', [], (d) => { d.session.s = { loading: false, error: `No ${TEXT}` }; }),
  ],
  share: [attack('card', [], (d) => {
    const card = Object.fromEntries(['r', 'd', 'h', 'f', 'e', 'l', 's', 'la'].map(k => [k, `${k}${TEXT}`]));
    d.hash = `#${btoa(JSON.stringify({ v: 1, ...card }))}`;
  })],
};
