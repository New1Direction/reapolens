// demo-repo.js
// A pre-baked, clearly-marked DEMO scan (honojs/hono) so the first-run tour can
// show real surfaces. Tagged __demo__ so it's excluded from stats/export and torn down.
// Implemented in Blood: core/session.blood.
import { call } from './core/bridge.js';

export const DEMO_REPO = call('demo-repo.DEMO_REPO');

/** The blueprint scene for the demo (so the Canvas tab renders real content).
 *  Tagged __demo__ so exportStores can drop it without coupling the store to this
 *  fixture (saveScene persists the scene verbatim, so the tag survives). */
export function demoScene() {
  return call('demo-repo.demoScene', new Date().toISOString());
}

/** True only for the seeded demo row. */
export function isDemo(repo) {
  return call('demo-repo.isDemo', { repoId: repo?.repoId, __demo__: repo?.__demo__ });
}

/** The rows without the seeded demo; asks the core once for all of them. */
export function withoutDemo(rows) {
  const demo = call(
    'demo-repo.areDemo',
    rows.map((r) => ({ repoId: r?.repoId, __demo__: r?.__demo__ }))
  );
  return rows.filter((_, i) => !demo[i]);
}

/**
 * Tear down the seeded demo (repo row + blueprint scene). Best-effort.
 * Uses a dynamic import so this fixture module never pulls the IndexedDB/store
 * layer into its static import graph (it's also imported by pure unit tests).
 */
export async function clearDemoEverywhere() {
  try {
    const { deleteRepo, deleteScene, deleteSnapshots, scrollPoints } = await import('./store.js');
    // Only tear down when the stored honojs/hono row is actually the demo —
    // never delete a real scan that happens to share the demo's id.
    const points = await scrollPoints();
    const row = points.find((p) => p?.payload?.repoId === DEMO_REPO.repoId);
    if (row?.payload?.__demo__ === true) {
      await deleteRepo(DEMO_REPO.repoId);
      await deleteScene(demoScene().id);
      // Defense-in-depth: clear any snapshot orphan left by an already-seeded user.
      await deleteSnapshots(DEMO_REPO.repoId);
    }
  } catch {
    /* best-effort teardown */
  }
}
