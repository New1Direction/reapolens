// Photographs every page of upstream RepoLens and of the port, with the same saved data, and compares the pixels.
// usage: npm run test:visual [-- output library ...]
//   THEMES=all|monoink,nord  LANES browsers side by side  OUT folder for the pictures that differ
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { launch } from '../browser/chrome.mjs';
import { call } from '../../src/core/bridge.js';
import { tab } from './output-scenes.mjs';
import { PAGES } from './scenes.mjs';
import { settingsPage } from './settings-scenes.mjs';
import { NOW, play } from './stage.mjs';
import { UPSTREAM as V3 } from './upstream.mjs';

PAGES.settings = settingsPage;

const EXT = resolve(new URL('../..', import.meta.url).pathname);
const LANES = Number(process.env.LANES ?? 4);
const only = process.argv.slice(2);
const every = call('theme.THEMES').map(t => t.key);
const themes = !process.env.THEMES || process.env.THEMES === 'all' ? every : process.env.THEMES.split(',');

const scene = (page, name) => PAGES[page].scenes.find(x => x.name === name);

/** States to photograph: `all` in every theme and once at phone width, `some` in a light and a dark theme. */
const VIEWS = {
  output: {
    all: [{ view: 'opened', steps: [] }],
    some: [
      ...Array.from({ length: 28 }, (_, i) => ({ view: `tab ${i}`, steps: [[tab(i), 300]] })),
      { view: 'error', steps: [], change: scene('output', 'error').data },
      { view: 'palette', steps: [[`document.activeElement.blur(); key('k', document.body, { metaKey: true })`, 150]] },
    ],
  },
  library: {
    all: [{ view: 'cards', steps: [] }],
    some: [{ view: 'search', steps: [[`type('#search', 'a c')`, 300]] }],
  },
  settings: { all: [{ view: 'opened', steps: [] }], some: [] },
  batch: {
    all: [{ view: 'results', steps: scene('batch', 'scan').steps.slice(0, 4) }],
    some: [{ view: 'empty', steps: [] }],
  },
  stack: {
    all: [{ view: 'result', steps: [] }],
    some: [
      { view: 'canvas', steps: [[`$('#stack-view-canvas').click()`, 250]] },
      { view: 'failed', steps: [], change: scene('stack', 'failed').data },
    ],
  },
  share: {
    all: [{ view: 'card', steps: [] }],
    some: [{ view: 'no card', steps: [], change: scene('share', 'no card').data }],
  },
  news: { all: [{ view: 'opened', steps: [] }], some: [] },
};

// Still pictures: no motion, no caret, and without the parts that differ on purpose (docs/FULL-PARITY.md).
const STILL = `
  const s = document.createElement('style');
  s.textContent = '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important;scroll-behavior:auto!important}'
    + '#evidence-check,#decision-badge,.tab-badge{display:none!important}.reveal{opacity:1!important;transform:none!important}';
  document.head.append(s);
  document.activeElement?.blur();`;
/** What's New words its 3.1.1 entry differently on purpose; leave that entry out of both. */
const WITHOUT_311 = `
  for (const h of document.querySelectorAll('.sec-title')) {
    if (!h.textContent.startsWith('v3.1.1')) continue;
    h.parentElement.nextElementSibling.style.display = 'none';
    h.parentElement.style.display = 'none';
  }`;

const prepare = async (fixes) => {
  for (const f of fixes) new Function(f)();
  await document.fonts.ready;
  await new Promise(r => setTimeout(r, 150));
  return Math.min(5000, document.documentElement.scrollHeight);
};

async function photo(chrome, side, job) {
  const page = PAGES[job.name];
  const saved = page.data(0, NOW);
  job.change?.(saved);
  saved.local = { ...saved.local, theme: job.theme };
  let shot;
  await play(chrome, chrome.ids[side], page, saved, job.steps, async (view, src) => {
    if (src !== undefined) return;
    const fixes = [...((side ? page.port : page.v3) ?? []), ...(job.name === 'news' ? [WITHOUT_311] : []), STILL];
    await view.send('Emulation.setDeviceMetricsOverride', { width: job.width, height: 900, deviceScaleFactor: 1, mobile: false });
    const height = await view.run(prepare, fixes);
    // A window as tall as the page. A picture counts once two in a row are the same, so a half-drawn frame never does.
    await view.send('Emulation.setDeviceMetricsOverride', { width: job.width, height, deviceScaleFactor: 1, mobile: false });
    const take = async () => (await view.send('Page.captureScreenshot', { format: 'png' })).result.data;
    for (let last = await take(), i = 0; i < 8; i++, last = shot) {
      await new Promise(r => setTimeout(r, 60));
      shot = await take();
      if (shot === last) return;
    }
    throw new Error('the page never stood still');
  });
  return shot;
}

/** Says which pixels differ. Runs in a page, because a page can decode PNGs. */
const comparePixels = async (a, b) => {
  const pixels = async (png) => {
    const img = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
    const c = new OffscreenCanvas(img.width, img.height).getContext('2d');
    c.drawImage(img, 0, 0);
    return c.getImageData(0, 0, img.width, img.height);
  };
  const [x, y] = [await pixels(a), await pixels(b)];
  if (x.width !== y.width || x.height !== y.height) return `size ${x.width}×${x.height} and ${y.width}×${y.height}`;
  let n = 0, top = Infinity, bottom = 0;
  for (let i = 0; i < x.data.length; i += 4) {
    if (x.data[i] === y.data[i] && x.data[i + 1] === y.data[i + 1] && x.data[i + 2] === y.data[i + 2]) continue;
    n++;
    bottom = Math.floor(i / 4 / x.width);
    top = Math.min(top, bottom);
  }
  return n ? `${n} pixels, rows ${top} to ${bottom}` : null;
};

const jobs = Object.entries(VIEWS).filter(([n]) => !only.length || only.includes(n)).flatMap(([name, { all, some }]) => [
  ...all.flatMap(v => [...themes.map(theme => ({ theme, width: 1280 })), { theme: themes[0], width: 420 }].map(o => ({ name, ...v, ...o }))),
  ...some.flatMap(v => ['monoink', 'command'].filter(t => themes.includes(t)).map(theme => ({ name, ...v, theme, width: 1280 }))),
]);
const total = jobs.length;
const distinct = new Set();
let bad = 0;

async function check(chrome, job) {
  const title = `${job.name}/${job.view}, ${job.theme}, ${job.width}px`;
  const [a, b] = await Promise.all([0, 1].map(side => photo(chrome, side, job)));
  distinct.add(b);
  if (a === b) return;
  const page = await chrome.open(`chrome-extension://${chrome.ids[1]}/share.html`);
  const what = await page.run(comparePixels, a, b).finally(() => page.close());
  if (!what) return;
  bad++;
  console.log(`✗ ${title}: ${what}`);
  if (!process.env.OUT) return;
  mkdirSync(process.env.OUT, { recursive: true });
  for (const [who, png] of [['upstream', a], ['port', b]]) {
    writeFileSync(join(process.env.OUT, `${title.replace(/[^a-z0-9]+/gi, '-')}-${who}.png`), Buffer.from(png, 'base64'));
  }
}

await Promise.all(Array.from({ length: Math.min(LANES, total) }, async () => {
  const chrome = await launch([V3, EXT]);
  try {
    while (jobs.length) {
      const job = jobs.shift();
      await check(chrome, job).catch((err) => { bad++; console.log(`✗ ${job.name}/${job.view}, ${job.theme}: ${err.message}`); });
    }
  } finally {
    await chrome.close();
  }
}));
console.log(`visual: ${total} views photographed in both, ${distinct.size} distinct pictures, ${bad} different`);
process.exit(bad ? 1 : 0);
