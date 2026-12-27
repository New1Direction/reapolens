// Seed layouts for the canvas. Pinned nodes keep their place. Pure.
// Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

/**
 * Blueprint: a left→right layered DAG, safe with cycles.
 * @param {object[]} nodes  scene nodes (mutated copies returned, inputs untouched)
 * @param {object[]} edges  scene edges
 * @returns {object[]} new node array with x/y assigned
 */
export function layoutBlueprint(nodes, edges) {
  return call('canvas-layout.layoutBlueprint', nodes, edges);
}

/** Corkboard: a grid ordered by connected group, so related repos start adjacent. */
export function layoutCorkboard(nodes, edges) {
  return call('canvas-layout.layoutCorkboard', nodes, edges);
}

/** Stack: repos left→right by adoption `order`, gap cards in a row below. */
export function layoutStack(nodes, order = []) {
  return call('canvas-layout.layoutStack', nodes, order);
}
