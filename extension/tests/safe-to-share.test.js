import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import { make } from '../../web/safe/build.mjs';

const at = (name) => new URL(`../../${name}`, import.meta.url);
const made = make();
const { code } = JSON.parse(made['plugins/safe_to_share.json']).bricks[0];
const safe = new Function(code.replace('export default', 'return'))();
// The secrets are made up. The dots keep GitHub from taking them for real ones.
const cases = JSON.parse(fs.readFileSync(at('web/safe/cases.json'), 'utf8').replaceAll('·', ''));

describe('Safe to share', () => {
  it('is in the app the way it is in web/safe (if not: node web/safe/build.mjs)', () => {
    for (const [name, text] of Object.entries(made)) expect(fs.readFileSync(at(name), 'utf8') === text, name).toBe(true);
  });

  it.each(cases)('%s', (name, text, secrets) => {
    const out = safe(text, []);
    if (!secrets.length) expect(out).toBe(text);
    for (const s of secrets) expect(out).not.toContain(s);
    // Once is enough, and JSON stays JSON.
    expect(safe(out, [])).toBe(out);
    let json = true; try { JSON.parse(text); } catch { json = false; }
    if (json) JSON.parse(out);
  });

  it('hides the words somebody adds', () => {
    expect(safe('Acme pays acme, not Acmeland', ['Acme'])).toBe('[hidden name] pays [hidden name], not Acmeland');
  });

  it('stays quick on long and odd texts', () => {
    const t = performance.now();
    for (const x of ['a'.repeat(300000), 'a:'.repeat(50000), '"token":"'.repeat(8000), '-Users-'.repeat(10000), 'https://a:'.repeat(6000)]) safe(x, []);
    expect(performance.now() - t).toBeLessThan(8000);
  }, 20000);
});
