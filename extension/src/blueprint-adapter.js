// Deep Dive atoms/lineage → a laid-out Blueprint scene.
// Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

/**
 * @param {object} args
 * @param {{atoms:any[], lineage:{links:any[], roots?:string[], leaves?:string[]}}} args.deepDive
 * @param {string} args.repoId
 * @param {string} args.title
 * @param {string|null} [args.scanAt]
 * @param {(atom:object)=>string} [args.layerOf]  defaults to atom.kind
 * @param {boolean} [args.withIssues]  when true, returns { scene, issues }
 * @returns {object|{scene:object, issues:object[]}}
 */
export function buildBlueprintScene({ deepDive, repoId, title, scanAt = null, layerOf, withIssues = false }) {
  const { atoms, lineage } = deepDive || {};
  const layers = layerOf ? (atoms || []).map((atom) => layerOf(atom) ?? null) : null;
  const args = { deepDive: { atoms, lineage }, repoId, title, scanAt, layers };
  const result = call('blueprint-adapter.buildBlueprintScene', args, new Date().toISOString());
  return withIssues ? result : result.scene;
}
