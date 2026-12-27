// Opens v3 and the port side by side in Chrome with the same saved data, runs the same clicks
// and keys in both and compares the page after every step, plus everything it sent, opened,
// copied, downloaded or stored.
// usage: npm run test:pages [-- library | library/cards ...]
//   SEEDS data sets, LANES browsers side by side; V3_DIR: see upstream.mjs
import { keyInHeader } from './intended.mjs';
import { resolve } from 'node:path';
import { launch } from '../browser/chrome.mjs';
import { PAGES } from './scenes.mjs';
import { NOW, dump, play, readBack } from './stage.mjs';
import { settingsPage } from './settings-scenes.mjs';
import { UPSTREAM as V3 } from './upstream.mjs';

PAGES.settings = settingsPage;

const EXT = resolve(new URL('../..', import.meta.url).pathname);
const SEEDS = Number(process.env.SEEDS ?? 3);
const LANES = Number(process.env.LANES ?? 3); // browsers side by side
const [only, scenes] = [process.argv.slice(2).filter(a => !a.includes('/')).concat(process.argv.slice(2).filter(a => a.includes('/')).map(a => a.split('/')[0])), process.argv.slice(2).filter(a => a.includes('/'))];

const diff = (a, b) => {
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  return i === a.length && i === b.length ? null : i;
};
const show = (lines, i) => (lines.slice(Math.max(0, i - 1), i + 3).map(l => l.slice(0, 260)).join('\n         ') || '(nothing)');

let bad = 0, states = 0;
const seen = new Set(); // the same difference turns up in many scenes; show it once
const report = ([title, ...lines]) => {
  bad++;
  const what = lines.join('\n  ');
  console.log(seen.has(what) ? `${title} (as above)` : `${title}\n  ${what}`);
  seen.add(what);
};

async function compare(chrome, name, page, scene, s) {
  const [v3, port] = await Promise.all(chrome.ids.map(async (id, k) => {
    const shots = [];
    const data = page.data(s, NOW);
    scene.data?.(data);
    await play(chrome, id, page, data, scene.steps, async (tab, src) => {
      if (src !== undefined) return shots.push([src, await tab.run(dump, k ? [...page.port ?? [], ...scene.port ?? []] : [...page.v3 ?? [], ...scene.v3 ?? []], [...page.skip ?? [], ...scene.skip ?? []])]);
      const { files, ...end } = await tab.run(readBack);
      // v3 pings the runner again on every redraw; only the port asks GitHub how many requests are left
      end.log = end.log.filter(e => !/localhost:9191|api\.github\.com\/rate_limit/.test(e[1]));
      if (!k) end.log = end.log.map(keyInHeader);
      shots.push(['the end: what it did', JSON.stringify(end, null, 1).split('\n')], ['the end: files', (scene.files ?? (t => t))(files.join('\n———\n')).split('\n')]);
    }, scene.settle).catch(err => shots.push([`error: ${err.message}`, [k ? 'port' : 'v3']]));
    return shots;
  }));
  for (let i = 0; i < Math.max(v3.length, port.length); i++) {
    states++;
    const [a, b] = [v3[i] ?? ['', []], port[i] ?? ['', []]];
    const at = a[0] === b[0] ? diff(a[1], b[1]) : 0;
    if (at === null) continue;
    return report([`✗ ${name}/${scene.name} #${s}, after: ${a[0]}${a[0] === b[0] ? '' : ` | ${b[0]}`}`, `v3     ${show(a[1], at)}`, `port   ${show(b[1], at)}`]);
  }  // Steps that miss their target would make both pages agree on nothing.
  const all = port.flatMap(shot => shot[1]).join('\n');
  const missing = (scene.shows ?? []).filter(text => !all.includes(text));
  if (missing.length) report([`✗ ${name}/${scene.name} #${s} never showed: ${missing.join(' | ')}`]);
}

/** What v3 got wrong and the port must get right. */
async function check(chrome, name, page, fix) {
  const data = page.data(0, NOW);
  fix.data?.(data);
  states++;
  const got = await play(chrome, chrome.ids[1], { ...page, web: fix.web ?? page.web }, data, fix.steps, (tab, src) => (src === undefined ? tab.run(`(async () => { ${fix.see} })()`) : null))
    .catch(err => err.message);
  if (JSON.stringify(got) !== JSON.stringify(fix.want)) report([`✗ ${name} fix: ${fix.name}`, `got   ${JSON.stringify(got)}`, `want  ${JSON.stringify(fix.want)}`]);
}

const jobs = Object.entries(PAGES).filter(([n]) => !only.length || only.includes(n)).flatMap(([name, page]) => [
  ...page.scenes.filter(x => !scenes.length || scenes.includes(`${name}/${x.name}`)).flatMap(scene => Array.from({ length: SEEDS }, (_, s) => c => compare(c, name, page, scene, s))),
  ...(scenes.length ? [] : page.fixed ?? []).map(fix => c => check(c, name, page, fix)),
]);
// Pages of one extension share its storage, so each browser plays one scene at a time.
await Promise.all(Array.from({ length: Math.min(LANES, jobs.length) }, async () => {
  const chrome = await launch([V3, EXT]);
  try {
    while (jobs.length) await jobs.shift()(chrome);
  } finally {
    await chrome.close();
  }
}));
console.log(`pages: ${states} page states compared, ${bad} different`);
process.exit(bad ? 1 : 0);
