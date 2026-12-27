// Fuzzes every ported function against RepoLens v3's original JavaScript and compares results.
// usage: npm run test:parity [-- module ...]     (V3_DIR: see upstream.mjs)
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { Worker, isMainThread, parentPort } from 'node:worker_threads';
import { cases } from './cases.mjs';
import { rng } from './gen.mjs';
import { flatScaffold, unfenced } from './intended.mjs';
import { sources } from './layout.mjs';
import { UPSTREAM as V3 } from './upstream.mjs';

const EXT = resolve(new URL('../..', import.meta.url).pathname);
const ROUNDS = Number(process.env.ROUNDS ?? 400);
const WORKERS = Number(process.env.WORKERS ?? 4);
const only = process.argv.slice(2);

// Both versions stamp what they build, so time stands still.
const NOW = Date.now();
globalThis.Date = class extends Date {
  constructor(...args) { super(...(args.length ? args : [NOW])); }
  static now() { return NOW; }
};

// Compare what can leave the extension: JSON has no undefined, and UTF-8 has no lone surrogates
// (v3's .slice() can cut an emoji in half; the port drops the half instead).
const whole = v => (typeof v === 'string' ? v.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '') : v);
// V8's pow() can differ from the C library's in the last bit; the icon has 48 pixels.
const icon = v => JSON.parse(JSON.stringify(v), (_, x) => (typeof x === 'number' ? Number(x.toPrecision(14)) : x));
const plain = v => (v instanceof Set ? { set: [...v] } : v === undefined ? undefined : JSON.parse(JSON.stringify(v), (_, x) => whole(x)));
const run = async (fn, args) => {
  try {
    return { value: plain(await fn(...structuredClone(args))) };
  } catch (err) {
    return { threw: err };
  }
};

// Prints both results from just before the first character that differs.
function report(name, args, want, got) {
  const [w, g] = [String(want), String(got)];
  let i = 0;
  while (i < w.length && w[i] === g[i]) i++;
  const cut = s => (i > 60 ? '…' : '') + s.slice(Math.max(0, i - 60), i + 120);
  console.log(`✗ ${name}\n  args ${JSON.stringify(args)?.slice(0, 260)}\n  v3   ${cut(w)}\n  port ${cut(g)}`);
}

/** Runs a list of [export, ...args] steps in order; a failing step is recorded, not fatal. */
async function play(module, steps) {
  const out = [];
  for (const [name, ...args] of steps) {
    const { value, threw } = await run(module[name], args);
    out.push([name, threw ? { threw: threw instanceof TypeError ? 'TypeError' : threw.message } : (value ?? null)]);
  }
  return out;
}

/** Compares every case of one module; returns its tallies. */
async function check(mod) {
  let bad = 0, compared = 0, skipped = 0, fns = 0;
  const [a, b] = await Promise.all([import(join(sources(V3), `${mod}.js`)), import(join(sources(EXT), `${mod}.js`))]);
  for (const name of Object.keys(a)) if (!(name in b)) { console.log(`✗ ${mod}.${name} is missing`); bad++; }
  for (const [name, make] of Object.entries(cases[mod])) {
    fns++;
    let shown = 0;
    // "stories" are step lists over saved data. Each version keeps its own database: the store
    // opens it once, on its first step.
    if (name === 'stories') {
      const [mine, theirs] = [new IDBFactory(), new IDBFactory()];
      for (let i = 0; i < Math.min(ROUNDS, 150); i++) {
        const steps = make(rng(i * 7919 + 7));
        globalThis.indexedDB = theirs;
        const want = await play(a, steps);
        globalThis.indexedDB = mine;
        const got = await play(b, steps);
        compared += steps.length;
        const at = want.findIndex((w, n) => !isDeepStrictEqual(w, got[n]));
        if (at < 0) continue;
        bad++;
        if (shown++ < 2) report(`${mod} story ${i}, step ${at} ${steps[at][0]}`, steps[at].slice(1), JSON.stringify(want[at]), JSON.stringify(got[at]));
      }
      continue;
    }
    for (let i = 0; i < ROUNDS; i++) {
      const args = typeof make === 'function' ? make(rng(i * 7919 + name.length)) : null;
      const [want, got] = args ? await Promise.all([run(a[name], args), run(b[name], args)]) : [{ value: plain(a[name]) }, { value: plain(b[name]) }];
      // A TypeError is v3 crashing on malformed input, not behavior to preserve.
      if (want.threw instanceof TypeError) { skipped++; continue; }
      compared++;
      if (name === 'toScaffold') { want.value = flatScaffold(want.value); got.value = flatScaffold(got.value); }
      if (name === 'scanFrameParams') { want.value = icon(want.value); got.value = icon(got.value); }
      const same = want.threw
        ? got.threw && (want.threw instanceof SyntaxError || /JSON|token/i.test(want.threw.message) || want.threw.message === got.threw.message)
        : !got.threw && isDeepStrictEqual(want.value, /^build\w*Prompt$/.test(name) ? unfenced(got.value) : got.value);
      if (!same) {
        bad++;
        if (shown++ < 2) report(`${mod}.${name}`, args, want.threw ?? JSON.stringify(want.value), got.threw ?? JSON.stringify(got.value));
      }
      if (!args) break;
    }
  }
  return { bad, compared, skipped, fns };
}

if (isMainThread) {
  // Slowest modules first, handed out one at a time, so the workers finish together.
  const slow = ['combinator', 'library-filters', 'library-data', 'prompt', 'exporter', 'store/search'];
  const queue = Object.keys(cases).filter(m => !only.length || only.includes(m)).sort((x, y) => (slow.indexOf(y) >= 0) - (slow.indexOf(x) >= 0));
  const total = { bad: 0, compared: 0, skipped: 0, fns: 0 };
  await Promise.all(Array.from({ length: Math.min(WORKERS, queue.length) }, () => new Promise((done, fail) => {
    const w = new Worker(new URL(import.meta.url));
    const next = () => (queue.length ? w.postMessage(queue.shift()) : w.terminate().then(done));
    w.on('message', tally => { for (const k in total) total[k] += tally[k]; next(); });
    w.on('error', fail);
    next();
  })));
  console.log(`parity: ${total.fns} exports, ${total.compared} comparisons, ${total.bad} differences (${total.skipped} skipped: v3 crashes on them)`);
  process.exit(total.bad ? 1 : 0);
} else {
  parentPort.on('message', async mod => parentPort.postMessage(await check(mod)));
}
