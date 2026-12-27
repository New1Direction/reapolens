// Replays the same browser events into v3's and the port's service worker and compares what each
// one does: storage writes, requests, tabs, notifications, replies and the saved library.
// Chrome, the network and the clock are simulated, so minutes of scanning take a moment.
// usage: npm run test:replay [-- scenario ...]
//   ROUNDS seeds per scenario, starting at FROM; V3_DIR: see upstream.mjs
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { keyInHeader, unfenced } from './intended.mjs';
import { sources } from './layout.mjs';
import { UPSTREAM as V3 } from './upstream.mjs';

const EXT = resolve(new URL('../..', import.meta.url).pathname);
const FROM = Number(process.env.FROM ?? 0);
const ROUNDS = Number(process.env.ROUNDS ?? 40);

if (isMainThread) {
  const only = process.argv.slice(2);
  const run = (dir, from, to) => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { dir, only, from, to }, stdout: true, stderr: true });
    w.on('message', out => { w.terminate(); done(out); }); w.on('error', fail);
  });
  // A few seeds per worker: the fake IndexedDB slows down with every transaction it has seen.
  const SEEDS = 10;
  const starts = Array.from({ length: Math.ceil(ROUNDS / SEEDS) }, (_, i) => FROM + i * SEEDS);
  const jobs = [V3, EXT].flatMap(dir => starts.map(from => [dir, from, Math.min(from + SEEDS, FROM + ROUNDS)]));
  const done = [];
  let next = 0;
  await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) { const i = next++; done[i] = await run(...jobs[i]); } }));
  const want = done.slice(0, starts.length).flat();
  const got = done.slice(starts.length).flat();
  const tally = {};
  let bad = 0;
  want.forEach((w, i) => {
    const g = got[i];
    w.trace = w.trace.map(keyInHeader);
    const t = (tally[w.name] ??= { runs: 0, events: 0, bad: 0 });
    t.runs++; t.events += w.trace.length;
    if (isDeepStrictEqual(w.trace, g.trace)) return;
    t.bad++; bad++;
    if (t.bad > 2) return;
    const at = w.trace.findIndex((e, k) => !isDeepStrictEqual(e, g.trace[k]));
    const k = at < 0 ? w.trace.length : at;
    const [a, b] = [w.trace[k], g.trace[k]].map(e => JSON.stringify(e) ?? 'nothing');
    let c = 0;
    while (c < a.length && a[c] === b[c]) c++;
    const cut = s => `${s.slice(0, 70)} … ${s.slice(Math.max(0, c - 60), c + 160)}`;
    console.log(`✗ ${w.name} #${w.seed}, event ${k + 1} of ${w.trace.length}\n  v3   ${cut(a)}\n  port ${cut(b)}`);
  });
  console.log(Object.entries(tally).map(([n, t]) => `${t.bad ? '✗' : '✓'} ${n}: ${t.runs} runs, ${t.events} events`).join('\n'));
  console.log(`replay: ${want.length} runs, ${want.reduce((n, w) => n + w.trace.length, 0)} events, ${bad} different`);
  process.exit(bad ? 1 : 0);
}

const { rng, str, word, strs, iso, analysis, loose, opt } = await import('./gen.mjs');
const { waitingPage } = await import('./cases.mjs');

// ── a clock that jumps to the next timer once everything else has settled ──────
const realImmediate = setImmediate;
const RealDate = Date;
let now = 0, timers = [], nextId = 1, busy = 0;
globalThis.Date = class extends RealDate {
  constructor(...a) { super(...(a.length ? a : [now])); }
  static now() { return now; }
};
globalThis.setTimeout = (fn, ms = 0, ...a) => { const id = nextId++; timers.push({ id, at: now + Math.max(0, ms), fn: () => fn(...a) }); return id; };
globalThis.clearTimeout = id => { timers = timers.filter(t => t.id !== id); };
const tick = () => new Promise(r => realImmediate(r));
async function settle() {
  for (let quiet = 0, last = busy; ;) {
    await tick();
    quiet = busy === last ? quiet + 1 : 0;
    last = busy;
    if (quiet < 12) continue;
    if (!timers.length) return;
    timers.sort((a, b) => a.at - b.at || a.id - b.id);
    const t = timers.shift();
    now = Math.max(now, t.at);
    t.fn();
    quiet = 0;
  }
}

// v3 can cut an emoji in half; the port drops the half (see PORT.md).
const whole = v => (typeof v === 'string' ? v.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '') : v);

// ── Chrome ─────────────────────────────────────────────────────────────────────
let trace = [], r = rng(0), uuid = 0;
// The scan size shown on the page counts the fences too. Take them off it, if it is the size of a prompt that was sent.
const { estimateTokens } = await import(join(V3, 'src/estimate.js'));
const sizes = new Map();
const plain = (key, v) => {
  if (key === 'inputTokensEstimate') return sizes.get(v) ?? v;
  const bare = unfenced(whole(v));
  if (bare !== whole(v)) sizes.set(estimateTokens(v), estimateTokens(unfenced(v)));
  return bare;
};
const log = (...e) => { busy++; trace.push(JSON.parse(JSON.stringify(e), plain)); };
const listeners = {};
const event = name => ({ addListener: fn => { (listeners[name] ??= []).push(fn); } });
const fire = (name, ...a) => Promise.all((listeners[name] ?? []).map(fn => fn(...a)));
const area = (name, quietKeys) => {
  let data = {};
  const pick = k => (k == null ? data : Object.fromEntries([].concat(k).filter(x => x in data).map(x => [x, data[x]])));
  return {
    seed: d => { data = structuredClone(d); },
    get: async k => { busy++; return structuredClone(pick(k)); },
    set: async o => { const c = JSON.parse(JSON.stringify(o)); if (!quietKeys) log(`${name}.set`, c); Object.assign(data, c); },
    remove: async k => { log(`${name}.remove`, [].concat(k).sort()); for (const x of [].concat(k)) delete data[x]; },
  };
};
const session = area('session'), local = area('local');
globalThis.chrome = {
  storage: { session, local },
  runtime: {
    getURL: p => `chrome-extension://id/${p}`, openOptionsPage: () => log('openOptionsPage'),
    onInstalled: event('installed'), onMessage: event('message'), onConnect: event('connect'),
    sendMessage: async m => log('broadcast', m),
  },
  notifications: { create: (id, o) => log('notify', id, o), clear: id => log('notify.clear', id), onClicked: event('notification') },
  tabs: {
    query: async q => { log('tabs.query', q); return r.next() < 0.5 ? [{ id: 7, windowId: 3 }] : []; },
    update: async (...a) => log('tabs.update', ...a), create: async o => log('tabs.create', o), remove: async id => log('tabs.remove', id),
    onUpdated: event('tabUpdated'),
  },
  windows: { update: async (...a) => log('windows.update', ...a) },
  contextMenus: { removeAll: fn => fn(), create: o => log('menu', o), onClicked: event('menu') },
  alarms: { create: (...a) => log('alarm', ...a), onAlarm: event('alarm') },
  action: { setIcon: o => log('icon', o), onClicked: event('action') },
  webNavigation: { onBeforeNavigate: event('navigate') },
};
crypto.randomUUID = () => `uuid-${++uuid}`;
/** The toolbar animation's canvas: `getImageData` returns the drawing calls made so far. */
globalThis.OffscreenCanvas = class {
  getContext() {
    const calls = [];
    return new Proxy({}, { get: (_, k) => (k === 'getImageData' ? () => calls.length : (...a) => { calls.push([k, ...a]); }), set: (_, k, v) => { calls.push([k, v]); return true; } });
  }
};

// ── the network ────────────────────────────────────────────────────────────────
const lensReply = () => {
  const repo = () => `${word(r)}/${r.pick(['a', 'b', 'Core'])}`.replaceAll('É', 'E');
  const text = n => loose(r, () => str(r, n));
  const side = () => ({ name: word(r), score: loose(r, () => r.int(0, 100)), verdict: text(3), missing: opt(r, () => strs(r)) });
  return {
    ...analysis(r), repoId: undefined, readme: undefined,
    alternatives: opt(r, () => r.list(0, 4, () => ({ name: r.pick(['Vue', 'vue', 'a/b', '', word(r)]), when: text(3) }))),
    atoms: r.list(r.pick([0, 1, 1, 1]), 5, () => ({ id: word(r), name: str(r, 2), kind: 'module', purpose: text(4) })),
    links: opt(r, () => r.list(0, 5, () => ({ from: word(r), to: word(r), relation: 'uses', why: text(3) }))),
    roots: opt(r, () => strs(r)), leaves: opt(r, () => strs(r)), explanation: text(20), gaps: opt(r, () => strs(r)), questions: opt(r, () => strs(r)),
    verdict: text(4), summary: text(6), summary_a: text(5), summary_b: text(5), pick_a_when: text(3), pick_b_when: text(3),
    dimensions: opt(r, () => r.list(0, 4, () => ({ label: word(r), a: text(2), b: text(2), winner: r.pick(['a', 'b', 'tie', 'x']) }))),
    synergies: opt(r, () => r.list(0, 5, () => ({ repoId: repo(), category: text(1), synergy: text(4), in_library: r.pick([true, false, undefined]) }))),
    integrations: opt(r, () => r.list(0, 3, () => ({ from: repo(), to: repo(), glue: text(3) }))), risks: opt(r, () => strs(r)), recommendation: text(4),
    roles: opt(r, () => r.list(0, 3, () => ({ repoId: repo(), layer: r.pick(['frontend', 'data', 'nope']), role: text(3) }))), order: opt(r, () => strs(r)),
    title: text(3), pitch: text(6), novelty: loose(r, () => r.int(0, 100)), feasibility: loose(r, () => r.int(0, 100)), first_step: text(4),
    contributions: opt(r, () => r.list(0, 3, () => ({ repoId: repo(), role: text(3) }))), winner: r.pick(['a', 'b', 'tie', 'x/y']), reason: text(4), pickA: text(2), pickB: text(2),
    sections: opt(r, () => r.list(0, 5, side)), strengths: opt(r, () => strs(r)), grade: loose(r, () => r.pick(['A', 'C'])), score: loose(r, () => r.int(0, 100)), overall_verdict: text(5),
    band: loose(r, () => r.pick(['active', 'slowing', 'abandoned'])), bus_factor: text(3), watch_list: opt(r, () => strs(r)), thesis: text(5), actions: opt(r, () => r.list(0, 3, () => ({ action: text(3), timeframe: 'now', why_now: text(2) }))),
  };
};
const http = (status, body, headers = {}) => ({
  ok: status < 300, status, headers: { get: k => headers[k] ?? null },
  json: async () => { busy++; if (typeof body === 'string') throw new SyntaxError('not JSON'); return structuredClone(body); },
  text: async () => { busy++; return typeof body === 'string' ? body : JSON.stringify(body); },
});
let flaky = 0;
const AI = /chat\/completions|\/messages$|generateContent|\/api\/chat$/;
globalThis.fetch = async (url, o = {}) => {
  const sent = o.body instanceof URLSearchParams ? Object.fromEntries(o.body) : o.body && JSON.parse(o.body);
  if (AI.test(url) || o.method === 'POST') log('fetch', url, o.headers, sent);
  await tick();
  busy++;
  if (/\/oauth\/token|oauth2/.test(url)) {
    if (r.next() < flaky) return http(400, r.pick([{ error: 'invalid_grant', error_description: 'bad code' }, { error: 'nope' }, {}, 'plain text', '']));
    return http(200, { access_token: `at-${++uuid}`, refresh_token: r.pick(['rt', undefined]), id_token: r.pick(['idt', undefined]), expires_in: r.pick([3600, undefined, 60]) });
  }
  if (/repo\.ing\/waiting/.test(url)) {
    log('fetch', url, o.credentials, o.redirect, o.headers);
    return r.next() < flaky ? http(r.pick([404, 500]), 'down') : http(200, waitingPage(r) + '<a href="https://repo.ing/token/7xKXtg2CW87d97TXJSDpbD5jBkheTqA83TZRuJosgAsU">m</a><a href="https://github.com/core/api">x</a> $12.50 waiting');
  }
  if (/\/embeddings$|:embedContent|:batchEmbedContents/.test(url)) {
    if (r.next() < 0.3) return http(r.pick([401, 500]), {});
    const n = [].concat(sent.input ?? sent.requests ?? sent.content).length;
    return http(200, { data: Array.from({ length: n }, (_, i) => ({ embedding: [i, 1, 0.5] })), embeddings: Array.from({ length: n }, (_, i) => ({ values: [i, 1, 0.5] })) });
  }
  if (AI.test(url)) {
    const p = r.next();
    if (p < flaky * 0.2) throw new TypeError('Failed to fetch');
    if (p < flaky) {
      const status = r.pick([401, 402, 403, 404, 429, 429, 500, 503]);
      return http(status, r.pick([{ error: { message: r.pick(['invalid api key', 'rate limit', 'model not found', 'quota']) } }, { message: 'top-level' }, {}, 'oops', { x402Version: 1 }]), { 'retry-after': r.pick([undefined, '2', 'soon']) });
    }
    const j = JSON.stringify(lensReply());
    const asked = JSON.stringify(sent);
    const text = /exactly the word READY/.test(asked) ? r.pick(['READY', 'ready!', 'no', ''])
      : r.pick([j, j, j, j, '```json\n' + j + '\n```', 'Sure! ' + j, '["a/b","core/api"]', 'plain words', flaky ? '' : j]);
    if (/generateContent/.test(url)) return http(200, { candidates: [{ content: { parts: [{ text }] } }] });
    if (/api\/chat$/.test(url)) return http(200, r.pick([{ message: { content: text } }, { message: { content: text } }, { message: {} }, { error: 'no model' }]));
    // Claude thinks first; now and then it declines, or runs out of room.
    if (/messages$/.test(url)) return http(200, r.pick([
      { content: [{ type: 'text', text }] },
      ...Array(6).fill({ content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text }], stop_reason: 'end_turn' }),
      { content: [], stop_reason: 'refusal', stop_details: { category: r.pick(['cyber', null]) } },
      { content: [{ type: 'thinking', thinking: '' }], stop_reason: 'max_tokens' },
    ]));
    return http(200, { choices: [{ message: { content: text }, finish_reason: r.next() < 0.05 ? 'length' : 'stop' }] });
  }
  if (r.next() < flaky * 0.3) return http(404, {});
  if (/9191/.test(url)) throw new TypeError('Failed to fetch');
  if (/readme$|README\.md/.test(url)) return http(200, /gitlab/.test(url) ? '# Lab' : { encoding: 'base64', content: btoa('# Read me\nIt indexes vectors.\n') });
  if (/languages$/.test(url)) return http(200, { Rust: 900, C: 100 });
  if (/contributors/.test(url)) return http(200, [{ login: 'ann', contributions: 90 }, { login: 'bo', contributions: 10 }]);
  if (/git\/trees/.test(url)) return http(200, { tree: ['README.md', 'src/index.ts', 'package.json', '.github/workflows/ci.yml', 'docs/a.md'].map(path => ({ path, type: 'blob' })) });
  if (/\/contents\//.test(url)) return http(200, { encoding: 'base64', content: btoa(`// ${url.split('/').pop()}\nexport const x = 1;\n`) });
  if (/npmjs/.test(url)) return http(200, { description: 'pkg', readme: 'hi', 'dist-tags': { latest: '1.0.0' }, versions: { '1.0.0': { license: 'MIT', dependencies: { a: '^1' } } } });
  if (/pypi/.test(url)) return http(200, { info: { summary: 'py', license: 'BSD', description: 'hi', requires_dist: ['numpy (>=1.2)'] } });
  return http(200, { description: 'A repo', language: 'Rust', license: { spdx_id: 'MIT' }, stargazers_count: 1234, star_count: 9, default_branch: 'main', pushed_at: new Date(now - 4e9).toISOString(), archived: false, open_issues_count: 3, forks_count: 2, subscribers_count: 1 });
};

// ── load the worker under test ─────────────────────────────────────────────────
for (const k of ['log', 'warn', 'error']) console[k] = () => {};
await import(join(EXT, 'node_modules/fake-indexeddb/auto/index.mjs'));
await import(join(sources(workerData.dir), 'background.js'));
const idb = await import(join(sources(workerData.dir), 'store/idb.js'));
const store = await import(join(sources(workerData.dir), 'store.js'));

// ── scenarios ──────────────────────────────────────────────────────────────────
const KEY = 'repolens_t';
const PLATFORMS = ['github', 'github', 'github', 'gitlab', 'npm', 'pypi'];
const target = () => ({ platform: r.pick(PLATFORMS), repoId: r.pick(['core/api', 'zed/zed', 'a/b']) });
const send = (msg, sender = { tab: { id: 5 } }) => new Promise(done => {
  let replied = false;
  const reply = x => { replied = true; log('reply', x); done(); };
  const kept = (listeners.message ?? []).map(fn => fn(msg, sender, reply));
  if (!kept.includes(true) && !replied) { log('ignored', msg.type); done(); }
});
const lens = (type, more = () => ({})) => () => send({ type, sessionKey: KEY, ...target(), ...more() });
const idea = () => ({ title: loose(r, () => str(r, 3)), pitch: loose(r, () => 'p'), novelty: loose(r, () => r.int(0, 100)), feasibility: r.pick(['7', 5, 'x']), sources: r.list(0, 3, () => r.pick(['a/b', 'core/api', 'Vue', 'vue'])) });
const docs = () => r.list(0, 5, () => ({ ...analysis(r), repoId: 'a/b' }));
const SCENARIOS = {
  installed: () => fire('installed', { reason: r.pick(['install', 'update']) }),
  drift: () => fire('alarm', { name: r.pick(['repolens-drift', 'other']) }),
  notification: () => fire('notification', r.pick(['rl_scan_chrome-extension://id/output-tab.html?key=k', 'rl_batch_x', 'other'])),
  icon: () => send({ type: 'REPO_PAGE' }),
  action: () => fire('action', { url: r.pick(['https://github.com/core/api', 'https://github.com/a/b/tree/main', 'https://www.npmjs.com/package/zed', 'https://pypi.org/project/zed/', 'https://example.com', 'chrome://newtab', undefined]) }),
  menu: () => fire('menu', { menuItemId: r.pick(['repolens-scan-link', 'repolens-scan-link', 'x']), linkUrl: r.pick(['https://github.com/core/api', 'https://gitlab.com/a/b', 'https://example.com', undefined]) }),
  rerun: lens('RERUN'),
  deepdive: lens('DEEP_DIVE'),
  systems: lens('SYSTEMS', () => ({ frameworks: r.pick([['iceberg'], ['leverage', 'iceberg', 'loops'], ['nope'], [], undefined]) })),
  ideate: lens('IDEATE', () => ({ frameworks: r.pick([['scamper', 'lateral'], ['triz'], ['nope']]) })),
  prioritize: lens('PRIORITIZE', () => ({ frameworks: r.pick([['pareto', 'rice'], ['eisenhower'], ['nope']]) })),
  sktpg: lens('SKTPG'),
  versus: lens('VERSUS', () => ({ competitor: r.pick(['vuejs/vue', ' https://github.com/vuejs/vue.git ', 'HTTPS://www.GitHub.com/x/', 'https://gitlab.com/a/b', '///', 'Vue', undefined]) })),
  docs: lens('DOCS_QUALITY'),
  synergies: lens('SYNERGIES'),
  combinator: lens('COMBINATOR', () => ({ mode: r.pick(['repo', 'library', undefined]), wildness: r.pick([0, '0.5', 1, 'x']) })),
  pin: () => send({ type: 'PIN_IDEA', sessionKey: KEY, idea: r.pick([idea(), idea(), undefined]) }),
  retag: () => send({ type: 'TAG_LIBRARY', sessionKey: KEY }),
  maintenance: lens('MAINTENANCE'),
  fits: lens('FITS_STACK'),
  batch: () => send({ type: 'BATCH_SCAN', sessionKey: KEY, urls: r.pick([['https://github.com/core/api', 'nope', 'https://www.npmjs.com/package/zed'], ['https://github.com/a/b'], []]) }),
  stack: () => send({ type: 'STACK_BUILD', sessionKey: KEY, repoIds: r.pick([['a/b', 'core/api'], ['a/b', 'gone/x', 'zed/zed'], ['a/b']]) }),
  ask: () => send({ type: 'ASK_REPO', sessionKey: KEY, question: r.pick(['Why?', 'Is it “fast”?', '']) }),
  askCached: () => send({ type: 'ASK_CACHED', question: 'Why?', analysis: r.pick([{ ...analysis(r), repoId: 'a/b' }, {}, undefined]) }),
  compare: () => send({ type: 'COMPARE_REPOS', a: { ...analysis(r), repoId: 'a/b' }, b: { ...analysis(r), repoId: r.pick(['core/api', '']) } }),
  filter: () => send({ type: 'FILTER_LIBRARY', question: 'agents', docs: r.pick([docs(), [], undefined]) }),
  askLibrary: () => send({ type: 'ASK_LIBRARY', question: r.pick(['agents', '']), docs: docs() }),
  selftest: () => send({ type: 'TEST_PROVIDER', provider: r.pick(['openai', 'azure', 'custom', 'ollama', 'minimax', 'groq', 'nope']) }),
  signin: async () => {
    // A sign-in that succeeds is in tests/openai-signin.test.js; see settings().
    // Replies to somebody else's sign-in are in there too: RepoLen ignores those, the original doesn't.
    const url = r.pick(['http://127.0.0.1:1455/auth/callback?error=denied&error_description=No+thanks%21&state=st', 'http://localhost:1455/auth/callback?error=x&state=st', 'http://localhost:1455/auth/callback', 'http://localhost:1455/auth/callback?state=st', 'https://github.com/auth/callback?code=1&state=st']);
    await Promise.all([fire('navigate', { frameId: r.pick([0, 0, 1]), url, tabId: r.pick([4, undefined]) }), fire('tabUpdated', 4, { url })]);
  },
  fees: async () => {
    const ask = () => send({ type: 'REPOING_FEES', repo: r.pick(['core/api', 'Core/API', 'honojs/hono', 'a/b', '../x', 'a', undefined]) }, r.pick([{ url: 'https://github.com/core/api' }, { tab: { id: 5, url: 'https://github.com/core/api' } }, { url: 'https://github.com/x' }, { url: 'https://github.com.evil.example/' }, { url: 'nope' }, {}]));
    await Promise.all([ask(), ask()]); // one fetch between them
    now += r.pick([0, 5 * 6e4, 11 * 6e4]);
    await ask();
  },
  keepalive: () => fire('connect', { name: r.pick(['repolens-scan-keepalive', 'x']), onMessage: { addListener: () => log('port kept') } }),
  unknown: () => send({ type: r.pick(['NOPE', 'VERSUS', 'BATCH_SCAN', 'toString']) }),
};
const settings = () => r.pick([
  {}, { nousKey: 'n', repoingStrip: false }, { nousKey: 'n', repoingLaunchLink: true, animateIcon: false }, { nousKey: 'n', reduceMotion: true }, { nousKey: 'n', nousModel: 'Step-3.7-Flash' }, { anthropicKey: 'a' }, { googleKey: 'g' }, { deepseekKey: 'd', deepseekModel: 'deepseek-chat' }, { openaiKey: 'k', openaiModel: 'gpt-4o', openaiBaseUrl: 'https://h.example/v1' }, { nousKey: 'n' }, { googleKey: 'g&1', googleModel: 'gemini-2.5-pro' }, { openrouterKey: 'o' }, { anthropicKey: 'a', anthropicModel: 'claude-opus-4-8' },
  { xaiKey: 'x' }, { xaiKey: 'x', xaiRefresh: 'xr', xaiExpiry: 5 }, { xaiCredentials: { access_token: 'x', refresh_token: 'xr', expires_at: 9e15 }, xaiKey: 'x', xaiRefresh: 'xr' },
  // Saved ChatGPT sign-ins take a different route on purpose (docs/FULL-PARITY.md, "Intentional
  // differences"); tests/openai-signin.test.js covers ours.
  { openaiKey: 'k' }, { azureKey: 'z', azureBaseUrl: 'https://r.openai.azure.com', azureModel: 'dep' }, { azureKey: 'z', azureBaseUrl: 'https://r.openai.azure.com' },
  { customBaseUrl: 'http://h/v1', customModel: 'm', customProto: r.pick(['openai', 'anthropic']), customKey: r.pick(['ck', undefined]) }, { ollamaEnabled: true }, { minimaxKey: 'm' },
  { nousKey: 'n', googleKey: 'g', anthropicKey: 'a', partRouting: { core: 'anthropic:claude-haiku-4-5-20251001', lens: 'google:gemini-2.0-flash', ask: 'default' } },
]);
const STORES = ['repos', 'nodes', 'edges', 'snapshots', 'scenes', 'mastery', 'concepts', 'decisions', 'collections'];
let seedNow = 0;
async function play(name, seed) {
  r = rng(seed * 7919 + name.length * 104729);
  seedNow = seed; uuid = 0; now = 1.7e12 + r.int(0, 1e9); timers = []; flaky = r.pick([0, 0, 0, 0.35, 0.8]);
  for (const s of STORES) await idb.idbClear(s);
  const known = ['a/b', 'core/api', 'zed/zed', 'x/Core'].slice(0, r.int(0, 4));
  for (const repoId of known) {
    const a = { ...analysis(r), repoId };
    await store.saveRepo(a).catch(() => {});
  }
  // Ages the saved copies, which are stamped with the current time.
  for (const row of await idb.idbGetAll('repos')) {
    row.payload.saved_at = new RealDate(now - r.int(0, 40) * 864e5).toISOString();
    // v3's stale check reads a field the library never had, so it always counted 0. Give it that field.
    if (name === 'drift') row.payload.savedAt = row.payload.saved_at;
    await idb.idbPut('repos', row);
  }
  const cur = r.pick([undefined, {}, { ...analysis(r), repoId: 'core/api', askRepo: opt(r, () => ({ history: r.list(0, 6, () => ({ question: 'q', answer: 'a' })) })) }]);
  session.seed(cur ? { [KEY]: cur } : {});
  local.seed({
    ...settings(), aiGapMs: r.pick([0, undefined, 300]), tone: r.pick([undefined, 'pirate', 'plain', 'nope']), autoSave: r.pick([undefined, true, false]),
    repolens_openai_oauth_verifier: r.pick(['ver', 'ver', name === 'signin' ? 'ver' : undefined]), repolens_openai_oauth_state: 'st', 'repolens_ask_core/api': r.pick([undefined, [{ question: 'old', answer: 'yes' }]]),
    ...(r.next() < 0.4 ? { 'rlcache:github:core/api': { ...analysis(r), repoId: 'core/api', platform: 'github' }, 'rlcache:npm:zed': { repoId: 'zed', platform: 'npm', cachedAt: 5 } } : {}),
  });
  trace = [];
  const played = SCENARIOS[name]();
  await settle();
  await played;
  // What ended up in the library, and the settings that remain.
  for (const s of STORES) log(s, (await idb.idbGetAll(s).catch(() => [])).sort((a, b) => (a.id > b.id ? 1 : -1)));
  log('local', await local.get(null));
  return { name, seed, trace };
}

const { only, from, to } = workerData;
const out = [];
for (let seed = from; seed < to; seed++) {
  for (const name of Object.keys(SCENARIOS)) if (!only.length || only.includes(name)) out.push(await play(name, seed));
}
parentPort.postMessage(out);
