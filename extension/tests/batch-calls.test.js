import { describe, expect, it } from 'vitest';
import { DEMO_REPO, isDemo, withoutDemo } from '../src/demo-repo.js';
import { libraryRow, libraryRows } from '../src/library-data.js';

const payloads = [
  {
    repoId: 'a/b',
    platform: 'github',
    health: { score: 81 },
    pros: ['Quick'],
    saved_at: '2026-12-01T00:00:00Z',
  },
  { repoId: 'left-pad', platform: 'npm', cachedAt: 1.75e12, prevFitLevel: 'strong', cons: ['Old <b>'] },
  DEMO_REPO,
  {},
  null,
];

describe('one call for many rows gives what many calls give', () => {
  it('for library rows', () => {
    expect(libraryRows(payloads)).toEqual(payloads.map(libraryRow));
    expect(libraryRows([])).toEqual([]);
  });

  it('for telling the demo from real repos', () => {
    const rows = [...payloads, { repoId: 'honojs/hono' }, { repoId: 'x/y', __demo__: 1 }];
    const real = withoutDemo(rows);
    expect(real).toEqual(rows.filter((r) => !isDemo(r)));
    expect(real).not.toContain(DEMO_REPO);
    expect(real[0]).toBe(payloads[0]);
    expect(withoutDemo([])).toEqual([]);
  });
});
