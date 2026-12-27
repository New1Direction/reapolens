#!/usr/bin/env node
// Times the same work in upstream RepoLens (JavaScript) and in this port (Blood compiled to
// WebAssembly), in one process, taking turns so both see the same machine.
//
//   node tools/bench.mjs [name ...]        UPSTREAM_DIR, PORT_DIR as checkouts; JSON=1 for data
import { execFileSync } from 'node:child_process';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const PORT = process.env.PORT_DIR ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const UPSTREAM = process.env.UPSTREAM_DIR ?? join(homedir(), 'code/RepoLens-upstream');
const only = process.argv.slice(2);
const load = (dir, m) => import(join(dir, 'src', `${m}.js`));

// ── the same made-up library for both ──────────────────────────────────────────
let seed = 7;
const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (list) => list[Math.floor(next() * list.length)];
const WORDS = 'fast vector index agent sql queue cache stream parser router auth graph worker editor'.split(' ');
const words = (n) => Array.from({ length: n }, () => pick(WORDS)).join(' ');
const repo = (i) => ({
  repoId: `${pick(WORDS)}${i}/${pick(WORDS)}`, platform: 'github', language: pick(['Rust', 'TypeScript', 'Go']), license: 'MIT',
  stars: Math.floor(next() * 90000), category: pick(['CLI Tool', 'Library']), tags: [pick(WORDS), pick(WORDS)], description: words(12), eli5: words(30),
  capabilities: [pick(['database', 'agent', 'search', 'auth']), pick(['ui', 'queue', 'cache'])], health: { score: Math.floor(next() * 100), summary: words(8) },
  red_flags: [], pros: [words(6), words(6), words(6)], cons: [words(6), words(6)], languages: [{ name: 'Rust', pct: 80 }], saved_at: '2026-01-01T00:00:00Z',
});
const repos = Array.from({ length: 2000 }, (_, i) => repo(i));
const points = repos.slice(0, 500).map((payload, id) => ({ id, payload }));
const nodes = (n) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, label: words(2), kind: pick(['module', 'subsystem']), x: i * 3, y: i }));
const scene = (n) => ({ nodes: nodes(n), edges: Array.from({ length: n * 2 }, (_, i) => ({ id: `e${i}`, from: `n${Math.floor(next() * n)}`, to: `n${Math.floor(next() * n)}`, rel: 'uses' })), annotations: [] });
const atoms = (n) => Array.from({ length: n }, (_, i) => ({ id: `n${i}`, name: words(2), kind: 'module', purpose: words(8) }));
const links = (n) => Array.from({ length: n * 2 }, () => ({ from: `n${Math.floor(next() * n)}`, to: `n${Math.floor(next() * n)}`, relation: 'uses', why: words(4) }));
const [small, large, dive] = [scene(60), scene(5000), { atoms: atoms(40), links: links(40) }];
const scan = '```json\n' + JSON.stringify({ ...repos[0], bottom_line: words(20), technical: words(200) }) + '\n```';

/** name: [modules, make] — make(modules) returns the work of one round. */
const WORK = {
  'escape one label': [['format'], (f) => () => f.esc('a <b> & "c"')],
  'fit of one repo': [['verdict'], (v) => () => v.deriveFit(repos[0])],
  'read a scan reply': [['parser'], (p) => () => p.parseClaudeResponse(scan)],
  'library rows, 500 repos': [['library-data'], (d) => () => points.map((p) => d.libraryRow(p))],
  'sort 500 rows': [['library-data'], (d) => { const rows = points.map((p) => d.libraryRow(p)); return () => d.sortRows(rows, 'stars'); }],
  'filter 500 rows': [['library-data'], (d) => { const rows = points.map((p) => d.libraryRow(p)); return () => d.filterRows(rows, { query: 'fast agent' }); }],
  'search 2,000 repos': [['store/search'], (s) => () => s.rankRepos(repos, 'fast vector agent', { topK: 12 })],
  'combinations of 40 repos': [['combinator'], (c) => { const lib = repos.slice(0, 40).map((r) => ({ repoId: r.repoId, name: r.repoId.split('/')[1], capabilities: r.capabilities })); return () => c.combineCandidates(lib, { wildness: 0.5 }); }],
  'blueprint scene, 40 atoms': [['blueprint-adapter'], (b) => () => b.buildBlueprintScene(dive, 'a/b')],
  'layout, 60 nodes': [['canvas-layout'], (l) => () => l.layoutBlueprint(small.nodes, small.edges)],
  'canvas SVG, 60 nodes': [['canvas-export'], (c) => () => c.toCanvasSvg(small)],
  'canvas SVG, 5,000 nodes': [['canvas-export'], (c) => () => c.toCanvasSvg(large)],
  'Markdown report': [['exporter'], (e) => () => e.toMarkdown(repos[0])],
  'HTML report': [['exporter'], (e) => () => e.toHtml(repos[0])],
  'check a backup, 2,000 repos': [['backup'], (b) => { const file = b.buildBackup({ repos: repos.map((payload, id) => ({ id, payload })), exportedAt: 't' }); return () => b.validateBackup(file); }],
};

const median = (list) => list.sort((a, b) => a - b)[list.length >> 1];
/** Milliseconds per round: batches of at least 5 ms, alternating, median of 15. */
function race(works) {
  const sizes = works.map((work) => {
    for (let n = 1; ; n *= 2) {
      const t = performance.now();
      for (let i = 0; i < n; i++) work();
      if (performance.now() - t > 5) return n;
    }
  });
  const times = works.map(() => []);
  for (let k = 0; k < 15; k++) works.forEach((work, w) => {
    const t = performance.now();
    for (let i = 0; i < sizes[w]; i++) work();
    times[w].push((performance.now() - t) / sizes[w]);
  });
  return times.map(median);
}
/** Import plus the first call, in a fresh process. */
const cold = (dir) => median(Array.from({ length: 7 }, () => Number(execFileSync(process.execPath, ['--input-type=module', '-e',
  `const t = performance.now(); const f = await import(${JSON.stringify(join(dir, 'src/format.js'))}); f.esc('x'); console.log(performance.now() - t)`], { encoding: 'utf8' }))));

const out = [];
if (!only.length || only.includes('start')) out.push(['start: import and first call', cold(UPSTREAM), cold(PORT)]);
for (const [name, [mods, make]] of Object.entries(WORK)) {
  if (only.length && !only.some((o) => name.includes(o))) continue;
  const works = [];
  for (const dir of [UPSTREAM, PORT]) works.push(make(...(await Promise.all(mods.map((m) => load(dir, m))))));
  out.push([name, ...race(works)]);
}
if (process.env.JSON) console.log(JSON.stringify(out));
else {
  const ms = (x) => (x < 0.1 ? `${(x * 1000).toFixed(1)} µs` : `${x.toFixed(x < 10 ? 2 : 0)} ms`);
  console.log(`| Work | JavaScript | Blood | Blood ÷ JS |\n| --- | ---: | ---: | ---: |`);
  for (const [name, a, b] of out) console.log(`| ${name} | ${ms(a)} | ${ms(b)} | ${(b / a).toFixed(1)}× |`);
}
