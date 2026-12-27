// Library graph (nodes/edges stores) + repo metadata → a 'corkboard' scene.
// Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

/**
 * @param {object} args
 * @param {{nodes:any[], edges:any[]}} args.graph  from store.getLibraryGraph()
 * @param {Array<{repoId:string, fit?:string, health?:{score:number}, decision?:string}>} [args.repos]
 * @param {string[]} [args.only]  when set, keep only these repoIds (Collection filter)
 * @returns {object} corkboard scene (id 'library')
 */
export function buildLibraryScene({ graph, repos = [], only = null }) {
  const meta = repos.map(({ repoId, fit, health, decision }) => ({ repoId, fit, health, decision }));
  return call('library-scene.buildLibraryScene', { graph, repos: meta, only }, new Date().toISOString());
}
