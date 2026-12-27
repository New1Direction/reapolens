// Compute a guided tour (up to 15 steps) from a scene's topology. Pure, deterministic.
// Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

/**
 * @param {{nodes:object[], edges:object[]}} scene
 * @param {{roots?:string[]}} [hints]
 * @returns {Array<{order:number,nodeIds:string[],title:string,blurb:string,lesson?:string}>}
 */
export function buildTour(scene, hints = {}) {
  const { nodes, edges } = scene;
  return call('tour.buildTour', { nodes, edges }, hints);
}
