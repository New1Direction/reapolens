#!/usr/bin/env node
// Times whole programs instead of functions: pages in Chrome, both MCP servers, the command line, and sizes.
// Upstream and the port take turns, so both see the same machine. Nothing here uses the internet.
//
//   node tools/bench-system.mjs [pages] [mcp] [cli] [sizes]
//   UPSTREAM_DIR  upstream checkout; MCP_ORACLE  its mcp/ folder with npm packages installed
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WASM_BASE64 } from '../src/core/wasm-bytes.js';
import { launch } from '../tests/browser/chrome.mjs';

const EXT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ROOT = join(EXT, '..');
const UPSTREAM = process.env.UPSTREAM_DIR ?? join(homedir(), 'code/RepoLens-upstream');
const ORACLE = process.env.MCP_ORACLE ?? join(UPSTREAM, 'mcp');
const only = process.argv.slice(2);
const wanted = (part) => !only.length || only.includes(part);

const median = (list) => list.toSorted((a, b) => a - b)[list.length >> 1];
const ms = (x) => (x == null ? '–' : `${x.toFixed(x < 10 ? 1 : 0)} ms`);
const mb = (x) => (x == null ? '–' : `${(x / 1e6).toFixed(1)} MB`);
const rows = [];
const row = (what, theirs, ours, unit = ms) => rows.push(`| ${what} | ${unit(theirs)} | ${unit(ours)} |`);

// ── pages ───────────────────────────────────────────────────────────────────────
const NAMES = 'fast vector index agent sql queue cache stream parser router auth graph worker editor'.split(
  ' '
);
const repo = (i) => ({
  repoId: `org${i % 90}/${NAMES[i % NAMES.length]}-${i}`,
  platform: 'github',
  description: `A ${NAMES[(i * 7) % NAMES.length]} for ${NAMES[(i * 5) % NAMES.length]} work`,
  eli5: 'It does one thing. Well.',
  capabilities: [NAMES[(i * 3) % NAMES.length], NAMES[(i * 11) % NAMES.length]],
  language: ['Rust', 'Go', 'TypeScript'][i % 3],
  license: 'MIT',
  stars: i * 37,
  health: { score: 30 + (i % 70) },
  pros: ['Small', 'Quick'],
  cons: ['Young'],
  saved_at: '2026-12-01T00:00:00Z',
});

const seed = async (repos) => {
  const idb = await import(chrome.runtime.getURL('src/store/idb.js'));
  await idb.idbClear('repos');
  for (const payload of repos) await idb.idbPut('repos', { id: payload.repoId, payload });
  await chrome.storage.local.set({ onboardingSeen: true, milestoneTourSeen: true, mascotEnabled: false });
  await chrome.storage.session.set({ k: { ...repos[0], loading: false } });
};
/** Notes when something matching `selector` first appears, counted from the start of the navigation. */
const watch = (selector) => `new MutationObserver((_, o) => {
  if (!document.querySelector(${JSON.stringify(selector)})) return;
  globalThis.__shown = performance.now(); o.disconnect();
}).observe(document, { childList: true, subtree: true });`;

async function pages() {
  const chrome = await launch([UPSTREAM, EXT]);
  const open = async (id, path, selector) => {
    const tab = await chrome.open('about:blank', watch(selector));
    try {
      await tab.goto(`chrome-extension://${id}/${path}`);
      for (let i = 0; i < 100 && !(await tab.run('globalThis.__shown')); i++)
        await new Promise((r) => setTimeout(r, 30));
      await tab.send('HeapProfiler.enable');
      await tab.send('HeapProfiler.collectGarbage');
      const { result } = await tab.send('Runtime.getHeapUsage');
      return {
        shown: await tab.run('globalThis.__shown'),
        memory: result.usedSize + (result.backingStorageSize ?? 0),
      };
    } finally {
      await tab.close();
    }
  };
  try {
    for (const count of [100, 1000]) {
      const repos = Array.from({ length: count }, (_, i) => repo(i));
      for (const id of chrome.ids) {
        const tab = await chrome.open(`chrome-extension://${id}/whats-new.html`);
        await tab.run(seed, repos);
        await tab.close();
      }
      const views = [[`Library with ${count} repos`, 'library.html', '.lib-card']];
      if (count === 100)
        views.push(
          ['Analysis page', 'output-tab.html?key=k', '#t9 .v-hero, #t9 .v-sec'],
          ['Settings', 'options.html', '#cc-card-groq']
        );
      for (const [name, path, selector] of views) {
        const got = [[], []];
        for (let i = 0; i < 7; i++)
          for (const k of [0, 1]) got[k].push(await open(chrome.ids[k], path, selector));
        row(`${name}: open until its content shows`, ...got.map((g) => median(g.map((x) => x.shown))));
        row(
          `${name}: memory (JavaScript and WebAssembly)`,
          ...got.map((g) => median(g.map((x) => x.memory))),
          mb
        );
      }
    }
  } finally {
    await chrome.close();
  }
}

// ── the MCP server ──────────────────────────────────────────────────────────────
const rss = (pid) =>
  Number(execFileSync('ps', ['-o', 'rss=', '-p', String(pid)], { encoding: 'utf8' })) * 1024;

async function mcp() {
  const { SERVER, client, relay } = await import('../../mcp/tests/rig.mjs');
  if (!existsSync(join(ORACLE, 'node_modules')))
    throw new Error(`${ORACLE} has no node_modules; see mcp/README.md`);
  const json = (v) => ({ status: 200, text: async () => JSON.stringify(v) });
  const scan = JSON.stringify({
    eli5: 'Pads text.',
    pros: ['Small'],
    cons: ['Old'],
    capabilities: ['pad'],
    health: { score: 50 },
  });
  const net = await relay((url, init) => {
    if (init.method === 'POST' && !url.includes('osv'))
      return json({ content: [{ type: 'text', text: scan }] });
    if (/repos\/[^/]+\/[^/]+$/.test(url))
      return json({
        full_name: 'o/r',
        stargazers_count: 5,
        license: { spdx_id: 'MIT' },
        pushed_at: '2026-12-01T00:00:00Z',
      });
    if (url.endsWith('/readme'))
      return json({ encoding: 'base64', content: Buffer.from('word '.repeat(2000)).toString('base64') });
    return json([]);
  });
  const env = { ...process.env, ANTHROPIC_API_KEY: 'k', RELAY_URL: net.url, REPOLENS_MCP_OPEN_REPORT: '0' };
  const start = [
    () =>
      client(
        process.execPath,
        ['--import', join(ROOT, 'mcp/tests/original.mjs'), join(ORACLE, 'server.js')],
        env
      ),
    () => client(SERVER, ['mcp'], env),
  ];
  const got = [0, 1].map(() => ({ start: [], list: [], refuse: [], scan: [], idle: [], after: [] }));
  const timed = async (list, work) => {
    const t = performance.now();
    await work();
    list.push(performance.now() - t);
  };
  try {
    for (let i = 0; i < 9; i++) {
      for (const k of [0, 1]) {
        let c;
        await timed(got[k].start, async () => {
          c = start[k]();
          await c.hello();
        });
        got[k].idle.push(rss(c.process.pid));
        for (let n = 0; n < 10; n++) {
          await timed(got[k].list, () => c.ask('tools/list', {}));
          await timed(got[k].refuse, () => c.call('scan_repo', { repo: 'nonsense' }));
          await timed(got[k].scan, () => c.call('scan_repo', { repo: 'o/r', report: false }));
        }
        got[k].after.push(rss(c.process.pid));
        await c.end();
      }
    }
  } finally {
    net.close();
  }
  const pair = (what, key, unit) => row(what, median(got[0][key]), median(got[1][key]), unit);
  pair('MCP server: start and shake hands', 'start');
  pair('MCP server: list the tools', 'list');
  pair('MCP server: refuse a bad request', 'refuse');
  pair('MCP server: `scan_repo`, instant network and model', 'scan');
  pair('MCP server: memory when idle', 'idle', mb);
  pair('MCP server: memory after 10 scans', 'after', mb);
}

// ── the command line, and sizes ─────────────────────────────────────────────────
function cli() {
  const tool = join(ROOT, 'repolen');
  const time = (args) => {
    const t = performance.now();
    spawnSync(tool, args, { cwd: ROOT });
    return performance.now() - t;
  };
  const runs = (args) => median(Array.from({ length: 9 }, () => time(args)));
  row('Command line: start and print help', null, runs(['--help']));
  row('Command line: judge the 31 saved evaluation repos', null, runs(['eval']));
}

function sizes() {
  const zip = (dir) => {
    const out = JSON.parse(
      execFileSync(
        'node',
        [
          '-e',
          `
      const { execSync } = require('node:child_process');
      const names = ['manifest.json', 'src', 'icons', 'vendor', ...require('node:fs').readdirSync('.').filter((f) => /\\.(html|css)$/.test(f))];
      const bytes = execSync('zip -qr9 - ' + names.join(' '), { maxBuffer: 1e9 }).length;
      console.log(JSON.stringify(bytes));`,
        ],
        { cwd: dir, encoding: 'utf8' }
      )
    );
    return out;
  };
  row('Extension, zipped the same way', zip(UPSTREAM), zip(EXT), mb);
  row('Blood core (WebAssembly)', null, Buffer.from(WASM_BASE64, 'base64').length, mb);
  row('`repolen`: command line and MCP server in one file', null, statSync(join(ROOT, 'repolen')).size, mb);
  if (existsSync(join(ORACLE, 'node_modules'))) {
    const kb = Number(
      execFileSync('du', ['-sk', join(ORACLE, 'node_modules')], { encoding: 'utf8' }).split('\t')[0]
    );
    row('npm packages the MCP server needs, besides Node', kb * 1024, 0, mb);
  }
}

if (wanted('pages')) await pages();
if (wanted('mcp')) await mcp();
if (wanted('cli')) cli();
if (wanted('sizes')) sizes();
console.log(`| What | JavaScript | Blood |\n| --- | ---: | ---: |\n${rows.join('\n')}`);
