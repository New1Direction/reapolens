// Runs Blood-backed modules inside a real Chrome extension page: opens options.html and calls
// ported functions there. Exits 1 if anything is off.
// usage: npm run test:chrome
import { resolve } from 'node:path';
import { launch } from './chrome.mjs';

let failed = true;
let chrome;
try {
  chrome = await launch([resolve(new URL('../..', import.meta.url).pathname)]);
  const tab = await chrome.open(`chrome-extension://${chrome.ids[0]}/options.html`);
  const got = await tab.run(`(async () => {
    const v = await import('./src/verdict.js');
    const f = await import('./src/format.js');
    const u = await import('./src/url-detector.js');
    const t = await import('./src/tone.js');
    return {
      fit: v.deriveFit({ health: { score: 92 }, red_flags: [{ severity: 'ok' }], pros: [1, 2, 3], cons: [1] }),
      esc: f.esc('<b>"hi"</b>'),
      stars: f.formatStars(15234),
      url: u.detectPlatform('https://github.com/anomalyco/blood/tree/main'),
      tones: t.TONES.length,
    };
  })()`);
  const want = {
    fit: { level: 'strong', label: 'Strong fit', why: 'Health 92 · 0 flags · 3 pros / 1 cons' },
    esc: '&lt;b&gt;&quot;hi&quot;&lt;/b&gt;',
    stars: '15k',
    url: { platform: 'github', repoId: 'anomalyco/blood' },
    tones: 6,
  };
  failed = JSON.stringify(got) !== JSON.stringify(want);
  console.log(failed ? `chrome: mismatch\n got  ${JSON.stringify(got)}\n want ${JSON.stringify(want)}` : 'chrome: Blood core runs in the extension page ✓');
} catch (err) {
  console.log(`chrome: ${err.message}`);
} finally {
  await chrome?.close();
}
process.exit(failed ? 1 : 0);
