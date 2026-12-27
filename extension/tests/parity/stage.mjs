// Opens a page of one extension with saved data, a fixed clock and recorded Chrome APIs, and plays steps on it.
// pages.mjs compares what the pages say and do; visual.mjs compares how they look.

export const NOW = 1.75e12;

/** Runs before the page's own scripts: a fixed clock and recorded, side-effect-free Chrome APIs. */
const prelude = web => `globalThis.__web = ${web ?? null};(${(NOW) => {
  if (!globalThis.chrome?.storage) return;
  const log = (globalThis.__log = []);
  const own = v => (typeof v === 'string' ? v.replaceAll(chrome.runtime.id, 'ext-id') : v === undefined ? null : v);
  const rec = (...e) => { log.push(JSON.parse(JSON.stringify(e, (_, v) => own(v)))); };
  const RealDate = Date;
  globalThis.Date = class extends RealDate {
    constructor(...a) { super(...(a.length ? a : [NOW])); }
    static now() { return NOW; }
  };
  let ids = 0;
  crypto.randomUUID = () => `uuid-${++ids}`;
  let bytes = 0;
  crypto.getRandomValues = a => { for (let i = 0; i < a.length; i++) a[i] = ++bytes * 7; return a; };
  chrome.permissions.request = async o => { rec('permission', o); return !/denied/.test(o.origins[0]); };
  chrome.identity.launchWebAuthFlow = (o, done) => { rec('sign-in', o); done(`${chrome.identity.getRedirectURL('openrouter')}?${globalThis.__signIn ?? 'code=abc'}`); };
  const reply = m => {
    const kind = m.type;
    if (kind === 'TEST_PROVIDER') return { openai: { ok: true, connection: true, function: true, detail: 'Fine' }, groq: { ok: false, connection: true, function: false, detail: 'Said <no>' } }[m.provider] ?? { ok: false, connection: false, function: false };
    if (/fail/.test(m.question ?? '')) return { ok: false, error: 'Model <said> no' };
    if (kind === 'COMPARE_REPOS') return { ok: true, result: { winner: 'a', reason: 'Fits <better>', verdict: 'Pick the first', pickA: 'speed', pickB: '', tradeoffs: ['cost & time', 'docs'] } };
    if (kind === 'FILTER_LIBRARY') return { ok: true, ids: m.docs.slice(1, 4).map(d => d.repoId).reverse() };
    return { ok: true, answer: 'Use <b>it</b> & enjoy' };
  };
  chrome.runtime.sendMessage = async m => { rec('message', m); return reply(m); };
  chrome.runtime.openOptionsPage = () => rec('options');
  chrome.tabs.create = async o => { rec('tab', { ...o, url: o.url.replace(/chrome-extension:\/\/[a-z]+/, 'ext:') }); return { id: 1 }; };
  chrome.tabs.query = async () => [];
  globalThis.open = (...a) => { rec('open', ...a); return null; };
  globalThis.prompt = (...a) => { rec('prompt'); return globalThis.__typed ?? null; };
  globalThis.confirm = () => true;
  // A cross-fade changes the page a frame later; here it changes at once.
  document.startViewTransition = change => change();
  navigator.clipboard.writeText = async t => rec('copy', t);
  navigator.clipboard.readText = async () => '';
  const blobs = new Map();
  URL.createObjectURL = b => { const u = `blob:${blobs.size}`; blobs.set(u, b); return u; };
  URL.revokeObjectURL = () => {};
  HTMLAnchorElement.prototype.click = function () { const b = blobs.get(this.href); rec('download', this.download, b?.type); globalThis.__files = [...(globalThis.__files ?? []), b]; };
  const realFetch = fetch;
  globalThis.fetch = async (u, o) => {
    if (!/^https?:/.test(String(u))) return realFetch(u, o);
    rec('fetch', String(u), o?.headers, o?.body && String(o.body));
    if (globalThis.__web) await new Promise(r => setTimeout(r, 40)); // slower than storage, as a server is
    if (globalThis.__web?.(String(u))) return new Response(JSON.stringify(globalThis.__web(String(u))));
    const items = [['new/one', 'Rust', 15234], ['acme/api', 'Go', 5], ['new/two', null, 0]].map(([full_name, language, stargazers_count]) =>
      ({ full_name, name: full_name.split('/')[1], language, stargazers_count, description: 'About <it> & more', html_url: `https://github.com/${full_name}` }));
    return new Response(JSON.stringify(/search/.test(u) ? { items } : {}), { status: /broken/.test(u) ? 500 : 200 });
  };
}})(${NOW});`;

/** The page as text, one line per node: tag, sorted attributes, live form values, trimmed text. */
export const dump = (fixes, skip) => {
  for (const f of fixes) new Function(f)();
  const out = [];
  const walk = (el, depth) => {
    const pad = ' '.repeat(depth);
    const attrs = [...el.attributes].filter(a => a.value !== '' || !['class', 'title', 'style'].includes(a.name))
      .map(a => `${a.name}=${JSON.stringify((a.name === 'class' ? a.value.split(/\s+/).filter(Boolean).sort().join(' ') : a.value).replace(/chrome-extension:\/\/[a-z]+/g, 'ext:'))}`).sort();
    if ('value' in el && el.value !== '' && el.tagName !== 'BUTTON' && el.tagName !== 'LI') attrs.push(`value:${JSON.stringify(el.value)}`);
    if (el.checked) attrs.push('checked!');
    if (el.disabled) attrs.push('disabled!');
    out.push(`${pad}<${el.tagName.toLowerCase()} ${attrs.join(' ')}`);
    let text = '';
    const flush = () => { const t = text.replace(/\s+/g, ' ').trim(); if (t) out.push(`${pad} "${t}`); text = ''; };
    for (const n of el.childNodes) {
      if (n.nodeType === 3) text += n.data;
      else if (n.nodeType === 1 && !['SCRIPT', 'STYLE'].includes(n.tagName) && !skip.some(s => n.matches(s))) { flush(); walk(n, depth + 1); }
    }
    flush();
  };
  walk(document.body, 0);
  return out;
};

export const readBack = async () => {
  const idb = await import(chrome.runtime.getURL('src/store/idb.js')).catch(() => import(chrome.runtime.getURL('store/idb.js')));
  const files = [];
  for (const b of globalThis.__files ?? []) files.push(await b.text());
  const stores = {};
  for (const s of ['repos', 'nodes', 'edges', 'collections', 'decisions', 'snapshots', 'concepts', 'mastery', 'scenes']) stores[s] = (await idb.idbGetAll(s).catch(() => [])).map(x => JSON.stringify(x)).sort();
  return { log: globalThis.__log, files, local: await chrome.storage.local.get(null), session: await chrome.storage.session.get(null), stores };
};

const seed = async (data) => {
  const idb = await import(chrome.runtime.getURL('src/store/idb.js')).catch(() => import(chrome.runtime.getURL('store/idb.js')));
  for (const s of ['repos', 'nodes', 'edges', 'collections', 'decisions', 'snapshots', 'concepts', 'mastery', 'scenes']) {
    const there = await idb.idbClear(s).then(() => true, (err) => { if (err.name !== 'NotFoundError') throw err; });
    if (!there) continue; // a store that this version doesn't have yet
    for (const row of data.stores?.[s] ?? []) await idb.idbPut(s, row);
  }
  await chrome.storage.local.clear();
  await chrome.storage.session.clear();
  await chrome.storage.local.set(data.local ?? {});
  await chrome.storage.session.set(data.session ?? {});
};

const act = async src => {
  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];
  const key = (k, el = document.activeElement ?? document.body, more = {}) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true, ...more }));
  const type = (s, v) => { const el = $(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); };
  const pick = (s, v) => { const el = $(s); el.value = v; el.dispatchEvent(new Event('change', { bubbles: true })); };
  const card = i => $$('#grid .lib-card')[i];
  await new Function('$', '$$', 'key', 'type', 'pick', 'card', `return (async () => { ${src} })()`)($, $$, key, type, pick, card);
};

/** Plays steps on a freshly seeded page of one extension; `look` runs after each. */
export async function play(chrome, id, page, data, steps, look, settle = page.settle ?? 150) {
  const tab = await chrome.open(`chrome-extension://${id}/whats-new.html`, prelude(page.web));
  // The page may reload itself meanwhile, so the waiting happens out here.
  const step = async (src, wait) => {
    if (src) await tab.run(act, src).catch(err => { if (!/navigated/.test(err.message)) throw err; });
    await new Promise(r => setTimeout(r, wait));
  };
  try {
    await tab.run(seed, data);
    await tab.goto(`chrome-extension://${id}/${page.url(data)}`);
    await step('', settle);
    await look(tab, 'open');
    for (const s of steps) {
      const [src, wait] = [].concat(s);
      await step(src, wait ?? 60);
      await look(tab, src);
    }
    return await look(tab);
  } finally {
    await tab.close();
  }
}

