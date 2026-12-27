// Headless Chrome for Testing with unpacked extensions, driven over the DevTools protocol.
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, realpathSync, rmSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join } from 'node:path';

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Chrome for Testing: branded Chrome ignores --load-extension. Install it with
//   npx @puppeteer/browsers install chrome@stable --path ~/.cache/repolen-chrome
function findChrome() {
  if (process.env.CHROME) return process.env.CHROME;
  const root = join(homedir(), '.cache/repolen-chrome/chrome');
  const builds = existsSync(root) ? readdirSync(root).filter(d => d.startsWith('mac')).sort() : [];
  if (!builds.length) throw new Error('Chrome for Testing not found; see the install note in tests/browser/chrome.mjs');
  const dir = join(root, builds.at(-1));
  return join(dir, readdirSync(dir)[0], 'Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing');
}

/** Chrome's id for an unpacked extension: the start of its path's SHA-256, written in a-p. */
const extensionId = dir => createHash('sha256').update(realpathSync(dir)).digest('hex').slice(0, 32).replace(/./g, c => 'abcdefghijklmnop'[parseInt(c, 16)]);

async function connect(url) {
  const ws = new WebSocket(url);
  const pending = new Map();
  let next = 1;
  ws.addEventListener('message', ev => {
    const m = JSON.parse(ev.data);
    pending.get(m.id)?.(m);
    pending.delete(m.id);
  });
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = fail; });
  const send = (method, params = {}) => new Promise((ok, fail) => {
    const id = next++;
    const late = setTimeout(() => { pending.delete(id); fail(new Error(`Chrome did not answer ${method}: ${(params.expression ?? '').slice(-160)}`)); }, 8000);
    pending.set(id, m => { clearTimeout(late); ok(m); });
    ws.send(JSON.stringify({ id, method, params }));
  });
  /** Runs a function (or source text) in the page and returns its JSON result. */
  const run = async (fn, ...args) => {
    const expression = typeof fn === 'string' ? fn : `(${fn})(...${JSON.stringify(args)})`;
    const { result, error } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (error) throw new Error(error.message);
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
    return result.result.value;
  };
  return { send, run, close: () => ws.close() };
}

/** Starts Chrome with the given extension folders; `ids[i]` is the id of the i-th one. A `keep` folder holds the profile between runs. */
export async function launch(folders, keep) {
  const port = 9333 + Math.floor(Math.random() * 5000);
  const profile = keep ?? mkdtempSync(join(tmpdir(), 'rl-ext-'));
  const chrome = spawn(findChrome(), [
    '--headless=new', '--no-first-run', `--user-data-dir=${profile}`,
    '--use-mock-keychain', '--password-store=basic', // never ask for the user's macOS keychain
    '--disable-features=DisableLoadExtensionCommandLineSwitch',
    '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1 , EXCLUDE localhost', // no real servers
    `--load-extension=${folders.join(',')}`, `--remote-debugging-port=${port}`, 'about:blank',
  ], { stdio: 'ignore' });
  const stop = () => chrome.kill();
  process.once('exit', stop);
  const targets = async () => (await fetch(`http://127.0.0.1:${port}/json/list`)).json();
  const close = async () => {
    process.off('exit', stop);
    stop();
    await sleep(300);
    if (!keep) rmSync(profile, { recursive: true, force: true });
  };
  try {
    const ids = folders.map(extensionId);
    for (let i = 0; !(await targets().catch(() => null)); i++) {
      if (i === 60) throw new Error('Chrome did not start');
      await sleep(100);
    }
    const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json();
    const browser = await connect(webSocketDebuggerUrl);
    /** Opens a tab. `before` is source text that runs ahead of the page's own scripts. */
    const open = async (url, before) => {
      const { result } = await browser.send('Target.createTarget', { url: 'about:blank' });
      const t = (await targets()).find(x => x.id === result.targetId);
      const tab = await connect(t.webSocketDebuggerUrl);
      await tab.send('Page.enable');
      await tab.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 900, deviceScaleFactor: 1, mobile: false });
      await tab.send('Emulation.setFocusEmulationEnabled', { enabled: true });
      if (before) await tab.send('Page.addScriptToEvaluateOnNewDocument', { source: before });
      const goto = async to => {
        await tab.send('Page.navigate', { url: to });
        for (let i = 0; i < 100; i++) {
          await sleep(30);
          if (await tab.run(`location.href.split('#')[0] === ${JSON.stringify(to.split('#')[0])} && document.readyState === 'complete'`).catch(() => false)) return;
        }
        throw new Error(`${to} did not load`);
      };
      await goto(url);
      return { ...tab, goto, close: async () => { await browser.send('Target.closeTarget', { targetId: result.targetId }); tab.close(); } };
    };
    // Both extensions open their settings on install, and that page saves a setting. Let it finish, then close it.
    const welcome = async () => (await targets()).filter(t => t.type === 'page' && t.url.startsWith('chrome-extension://'));
    for (let i = 0; i < (keep ? 12 : 50) && (await welcome()).length < folders.length; i++) await sleep(40);
    await sleep(250);
    for (const t of await welcome()) await browser.send('Target.closeTarget', { targetId: t.id });
    return { ids, open, close };
  } catch (err) {
    await close();
    throw err;
  }
}
