// Moves a library from the original extension to the port in both ways a user can:
//   swap    put the port's files in the folder the original was loaded from; Chrome keeps all data
//   backup  Export in the original, Import in the port; the original importing the same file is the measure
// usage: npm run test:migrate    (V3_DIR, OLD_DIR: checkouts of 3.3.0 and 3.0.0)
import { isDeepStrictEqual } from 'node:util';
import { cpSync, existsSync, mkdtempSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { launch } from '../browser/chrome.mjs';
import { PAGES } from './scenes.mjs';
import { NOW, play, readBack } from './stage.mjs';

const EXT = resolve(new URL('../..', import.meta.url).pathname);
const LATEST = process.env.V3_DIR ?? join(homedir(), 'code/RepoLens-upstream');
const SOURCES = [['3.3.0', LATEST], ['3.0.0', process.env.OLD_DIR ?? join(homedir(), 'RepoLens')]].filter(([, dir]) => existsSync(join(dir, 'manifest.json')));
const STORES = ['repos', 'nodes', 'edges', 'collections', 'decisions', 'snapshots', 'scenes', 'concepts', 'mastery'];

const { library } = PAGES;
const read = tab => tab.run(readBack);
let bad = 0;
const say = (problems, text) => {
  if (problems.length) bad++;
  console.log(`${problems.length ? '✗' : '✓'} ${text}${problems.map(p => `\n    ${p.slice(0, 400)}`).join('')}`);
};
const same = (a, b) => isDeepStrictEqual(a, b); // in any order of fields
/** What `b` lacks or changed of `a`. */
const lost = (a, b) => [
  ...STORES.filter(s => !same(a.stores[s], b.stores[s])).map(s => `${s}: ${a.stores[s].length} records became ${b.stores[s].length}`),
  ...Object.keys(a.local).filter(k => !same(a.local[k], b.local[k])).map(k => `${k}: ${JSON.stringify(a.local[k])} became ${JSON.stringify(b.local[k])}`),
];

async function swap(version, dir) {
  const work = mkdtempSync(join(tmpdir(), 'rl-swap-'));
  const [folder, profile] = [join(work, 'extension'), join(work, 'profile')];
  const skip = src => !['node_modules', '.git', 'dist', 'tests', 'website'].includes(basename(src));
  try {
    cpSync(dir, folder, { recursive: true, filter: skip });
    let chrome = await launch([folder], profile);
    const id = chrome.ids[0];
    const secrets = { openaiKey: 'sk-old', geminiKey: 'g-old', theme: 'nord' };
    const data = library.data(0, NOW);
    Object.assign(data.local, secrets);
    const before = await play(chrome, id, library, data, [], read);
    await new Promise(r => setTimeout(r, 1500)); // Chrome writes storage to disk a little later
    await chrome.close();

    rmSync(folder, { recursive: true });
    cpSync(EXT, folder, { recursive: true, filter: skip });
    chrome = await launch([folder], profile);
    try {
      const tab = await chrome.open(`chrome-extension://${chrome.ids[0]}/library.html`);
      await new Promise(r => setTimeout(r, 900));
      const after = await tab.run(readBack);
      const cards = await tab.run(`document.querySelectorAll('#grid .lib-card').length`);
      const name = await tab.run(`fetch(chrome.runtime.getURL('src/core/wasm-bytes.js')).then(r => r.ok)`);
      say([...(name ? [] : ['the port is not running']), ...(cards ? [] : ['the Library shows no cards']), ...lost(before, after)], `RepoLens ${version}, files swapped in place: ${before.stores.repos.length} repos, notes, pins, keys and settings kept, ${cards} cards shown`);
    } finally {
      await chrome.close();
    }
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
}

const importIt = (file, button) => [
  [`const t = new DataTransfer(); t.items.add(new File([${JSON.stringify(file)}], 'backup.json', { type: 'application/json' }));
    const input = $('#file-input'); input.files = t.files; input.dispatchEvent(new Event('change', { bubbles: true }));`, 400],
  [`$$('#import-confirm button').find(b => /${button}/i.test(b.textContent)).click()`, 1700], // the page reloads itself after an import
];
const EMPTY = { stores: {}, local: { onboardingSeen: true, milestoneTourSeen: true } };

async function backup(version, dir) {
  const [from, to] = [await launch([dir]), await launch([LATEST, EXT])];
  try {
    for (const seed of [0, 1, 2]) {
      const old = await play(from, from.ids[0], library, library.data(seed, NOW), [[`$('#export').click()`, 500]], read);
      const file = old.files.at(-1);
      const problems = [];
      for (const [button, start] of [['replace', library.data(seed + 5, NOW)], ['merge', library.data(seed + 5, NOW)], ['merge', EMPTY]]) {
        const [theirs, ours] = await Promise.all(to.ids.map(id => play(to, id, library, start, importIt(file, button), read)));
        // The made-up entries carry a README, which no version saves in its cache. The port drops it on import too.
        for (const [k, v] of Object.entries(theirs.local)) if (k.startsWith('rlcache:')) delete v.readme;
        problems.push(...lost(theirs, ours).map(p => `${button}: ${p}`));
        const saved = JSON.parse(file);
        for (const s of ['repos', 'nodes', 'edges', 'collections', 'decisions', 'snapshots']) {
          // 3.0.0 writes an empty list of decisions into its own backup, so nothing can bring those back.
          if (version === '3.0.0' && s === 'decisions' && !saved.decisions?.length) continue;
          if (old.stores[s].some(x => !ours.stores[s].includes(x))) problems.push(`${button}: ${s} did not all arrive`);
        }
      }
      say(problems, `RepoLens ${version}, library ${seed}: ${old.stores.repos.length} repos exported there and imported here, as the original imports them`);
    }
  } finally {
    await Promise.all([from.close(), to.close()]);
  }
}

await Promise.all(SOURCES.map(async ([version, dir]) => { await swap(version, dir); await backup(version, dir); }));
console.log(`migrate: ${SOURCES.length} versions, ${bad} problems`);
process.exit(bad ? 1 : 0);
