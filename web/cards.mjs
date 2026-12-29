// Pictures for links: opens every fight in Chrome without a window, skips to its end and keeps the winner's card.
// Usage: node web/cards.mjs [port]. Needs site/battle from web/build.sh, Chrome, and extension/node_modules.
import { createServer } from 'node:http';
import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { extname, join, normalize } from 'node:path';
const here = new URL('..', import.meta.url).pathname, site = join(here, 'site');
const { chromium } = createRequire(join(here, 'extension/package.json'))('playwright-core');
const kind = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.jpg': 'image/jpeg' };
const server = createServer(async (q, a) => {
  let p = join(site, normalize(decodeURIComponent(q.url.split('?')[0]).replace(/^\/reapolens/, '')));
  if (p.endsWith('/')) p += 'index.html';
  try { const b = await readFile(p); a.writeHead(200, { 'content-type': kind[extname(p)] ?? 'application/octet-stream' }).end(b); } catch { a.writeHead(404).end(); }
}).listen(Number(process.argv[2] ?? 0), '127.0.0.1');
await new Promise((y) => server.once('listening', y));
const base = 'http://127.0.0.1:' + server.address().port + '/reapolens/battle/';
const browser = await chromium.launch({ channel: 'chrome' });
const all = (await readdir(join(site, 'battle'), { withFileTypes: true })).filter((d) => d.isDirectory() && d.name.includes('-vs-')).map((d) => d.name);
await mkdir(join(site, 'battle/cards'), { recursive: true });
let bad = 0;
const one = async (name) => {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  page.on('pageerror', (e) => { bad++; console.error(name, e.message); });
  page.on('console', (m) => { if (m.type() === 'error') { bad++; console.error(name, m.text()); } });
  await page.goto(base + name + '/');
  await page.evaluate(() => document.fonts.load('700 40px "Barlow Condensed"'));
  await page.evaluate(() => { skip = true; });
  await page.waitForFunction(() => over, null, { timeout: 15000 });
  const jpg = await page.evaluate(() => { let got = ''; reapo.picture = (c) => { got = c.toDataURL('image/jpeg', 0.86); }; card(); return got; });
  await writeFile(join(site, 'battle/cards', name + '.jpg'), Buffer.from(jpg.split(',')[1], 'base64'));
  await page.close();
};
while (all.length) await Promise.all(all.splice(0, 5).map(one));
await browser.close(); server.close();
console.log(bad ? bad + ' troubles' : 'all cards made');
