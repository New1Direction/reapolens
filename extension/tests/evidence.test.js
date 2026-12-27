import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { gatherEvidence } from '../src/evidence.js';
import { call } from '../src/core/bridge.js';

const HOSTS = [
  'api.github.com',
  'raw.githubusercontent.com',
  'registry.npmjs.org',
  'pypi.org',
  'crates.io',
  'api.osv.dev',
];
let asked;
const serve = (web) => {
  globalThis.fetch = async (url, init) => {
    asked.push({ url, ...init });
    const hit = Object.entries(web).find(([k]) => `${url}${init.body ?? ''}`.includes(k));
    if (hit?.[1] === 'down') throw new TypeError('Failed to fetch');
    const body = hit ? (typeof hit[1] === 'string' ? hit[1] : JSON.stringify(hit[1])) : '';
    return new Response(body, { status: hit ? 200 : 404 });
  };
};
const REPO = {
  full_name: 'acme/tool',
  stargazers_count: 9000,
  forks_count: 400,
  license: { spdx_id: 'MIT' },
  pushed_at: '2026-12-10T00:00:00Z',
  created_at: '2019-01-01T00:00:00Z',
};
const NPM = { version: '2.0.0', license: 'MIT', repository: { url: 'git+https://github.com/acme/tool.git' } };

beforeEach(() => {
  asked = [];
  vi.useFakeTimers({ now: Date.parse('2026-12-23T12:00:00Z'), toFake: ['Date'] });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the evidence check', () => {
  it('judges a package together with the repository that names it', async () => {
    serve({
      'tool/latest': NPM,
      'HEAD/package.json': { name: 'tool' },
      '/readme': 'words '.repeat(300),
      '"version"': { vulns: [{ id: 'GHSA-1', summary: 'bug' }] },
      'osv.dev': {},
      'repos/acme/tool/': [],
      'repos/acme/tool': REPO,
    });
    const { production, prototype } = await gatherEvidence({ platform: 'npm', repoId: 'tool' });
    expect(production).toMatchObject({
      repo: 'npm:tool',
      package: 'npm:tool@2.0.0',
      profile: 'production',
      as_of: '2026-12-23',
    });
    expect(production.evidence.some((s) => /advisor/i.test(s.text) && s.tone === 'bad')).toBe(true);
    expect(prototype.profile).toBe('prototype');
    expect(prototype.risk_score).toBeLessThanOrEqual(production.risk_score);
  });

  it('talks only to public sources, without cookies or keys', async () => {
    serve({
      'tool/latest': { ...NPM, repository: { ...NPM.repository, directory: '../../../evil/x/HEAD' } },
      'repos/acme/tool': REPO,
    });
    await gatherEvidence({ platform: 'npm', repoId: 'tool' });
    expect(asked.length).toBeGreaterThan(4);
    for (const q of asked) {
      expect(HOSTS).toContain(new URL(q.url).host);
      expect(q.url).not.toContain('evil');
      expect(q.credentials).toBe('omit');
      expect(
        Object.keys(q.headers)
          .map((h) => h.toLowerCase())
          .filter((h) => !['accept', 'content-type'].includes(h))
      ).toEqual([]);
    }
  });

  it('ends with an honest answer when nothing can be read', async () => {
    serve({ http: 'down' });
    expect((await gatherEvidence({ platform: 'github', repoId: 'acme/tool' })).production).toMatchObject({
      call: 'unknown',
      why: 'GitHub could not be reached.',
    });
    expect((await gatherEvidence({ platform: 'npm', repoId: 'tool' })).production).toMatchObject({
      call: 'unknown',
    });
    serve({});
    expect((await gatherEvidence({ platform: 'github', repoId: 'acme/tool' })).production.why).toMatch(
      /^acme\/tool not found on GitHub/
    );
  });

  it('never asks the same thing twice', async () => {
    serve({ 'repos/acme/tool/': [], 'repos/acme/tool': REPO });
    await gatherEvidence({ platform: 'github', repoId: 'acme/tool' });
    const keys = asked.map((q) => q.url + (q.body ?? ''));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('escapes every text on the card', () => {
    const x = '<img src=x>';
    const html = call('evidence.card', {
      call: 'avoid',
      risk_score: 80,
      profile: x,
      reasons: [x],
      hazards: [{ hazard: x, risk_score: 5 }],
      evidence: [{ tone: x, text: x }],
      check_first: [x],
      package: x,
      as_of: x,
    });
    expect(html).not.toContain('<img');
    expect(call('evidence.card', { call: 'unknown', why: x })).not.toContain('<img');
    expect(call('evidence.offer', x)).not.toContain('<img');
  });
});
