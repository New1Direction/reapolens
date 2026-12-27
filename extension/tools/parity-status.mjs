#!/usr/bin/env node
// Where every upstream RepoLens module stands in the Blood port, read from the code itself.
//
//   node tools/parity-status.mjs            print the table
//   node tools/parity-status.mjs --write    update the generated part of docs/FULL-PARITY.md
//   node tools/parity-status.mjs --check    fail if that part is out of date
//
// UPSTREAM_DIR is a checkout of the pinned upstream commit (default ~/code/RepoLens-upstream).
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ext = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(ext, '..');
const doc = join(repo, 'docs/FULL-PARITY.md');
const upstream = process.env.UPSTREAM_DIR ?? join(homedir(), 'code/RepoLens-upstream');

// Modules that only wrap browser APIs or events: nothing in them to move to Blood.
const HOST = {
  retry: 'waits between attempts and calls back into the caller',
  runner: 'calls the optional local runner over fetch',
  content_script: 'runs inside GitHub pages, without extension modules',
  'store/idb': 'IndexedDB connection and transactions',
  'icon-draw': 'draws the toolbar icon with Canvas2D calls',
  'tour-runner': 'builds and steps the tour card in the page',
  'whats-new': 'page events and scroll reveals',
};
// Upstream modules left out on purpose, with the reason.
const EXCLUDED = {
  'oauth-anthropic': 'signs in as Claude Code; see "Intentional differences"',
};

const read = (path) => readFileSync(path, 'utf8');
const walk = (dir) =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory() ? walk(join(dir, e.name)) : [join(dir, e.name)]
  );
const lines = (text) => text.split('\n').filter((l) => l.trim() && !/^\s*(\/\/|\*|\/\*)/.test(l)).length;

const pin = /Pinned upstream commit:\*\* `([0-9a-f]{40})`/.exec(read(doc))?.[1];
const head = execFileSync('git', ['-C', upstream, 'rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
if (pin !== head) {
  console.error(`${upstream} is at ${head}, but docs/FULL-PARITY.md pins ${pin}`);
  process.exit(1);
}

const rows = walk(join(upstream, 'src'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => relative(join(upstream, 'src'), f).slice(0, -3))
  .sort()
  .map((name) => {
    const theirs = read(join(upstream, 'src', `${name}.js`));
    const path = join(ext, 'src', `${name}.js`);
    const row = { name, upstream: lines(theirs), js: 0, note: '' };
    if (!existsSync(path)) return { ...row, status: 'excluded', note: EXCLUDED[name] ?? 'MISSING' };
    const ours = read(path);
    row.js = lines(ours);
    if (/from '(\.\.?\/)+core\/bridge\.js'/.test(ours)) return { ...row, status: 'Blood' };
    if (HOST[name]) return { ...row, status: 'host', note: HOST[name] };
    return { ...row, status: 'JavaScript', note: ours === theirs ? 'as upstream' : 'as upstream, edited' };
  });

const blood = readdirSync(join(repo, 'core')).filter((f) => /^[^.].*\.blood$/.test(f));
const bloodLines = blood.reduce((n, f) => n + lines(read(join(repo, 'core', f))), 0);
const of = (status) => rows.filter((r) => r.status === status);
const sum = (list, key) => list.reduce((n, r) => n + r[key], 0);
const missing = rows.filter((r) => r.note === 'MISSING');

const text = [
  `| Part | Modules | Lines of code |`,
  `| --- | ---: | ---: |`,
  `| Portable logic in Blood (\`core/\`) | ${of('Blood').length} | ${bloodLines} |`,
  `| JavaScript around those modules (host glue) | – | ${sum(of('Blood'), 'js')} |`,
  `| Host-only modules | ${of('host').length} | ${sum(of('host'), 'js')} |`,
  `| Still upstream JavaScript, to be ported | ${of('JavaScript').length} | ${sum(of('JavaScript'), 'js')} |`,
  `| Left out on purpose | ${of('excluded').length} | – |`,
  '',
  `| Module | Upstream lines | JavaScript lines here | Status |`,
  `| --- | ---: | ---: | --- |`,
  ...rows.map((r) => `| \`${r.name}\` | ${r.upstream} | ${r.js || '–'} | ${r.status}${r.note ? ` (${r.note})` : ''} |`),
].join('\n');

const START = '<!-- parity-status:start -->';
const END = '<!-- parity-status:end -->';
const before = read(doc);
const [top, rest] = before.split(START);
const after = `${top}${START}\n${text}\n${END}${rest.split(END)[1]}`;
if (process.argv.includes('--write')) writeFileSync(doc, after);
else if (process.argv.includes('--check') && after !== before) {
  console.error('docs/FULL-PARITY.md is out of date: run node tools/parity-status.mjs --write');
  process.exit(1);
} else if (!process.argv.includes('--check')) console.log(text);
if (missing.length) {
  console.error(`Upstream modules with no counterpart: ${missing.map((r) => r.name).join(', ')}`);
  process.exit(1);
}
