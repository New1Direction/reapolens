// Pure ego-graph assembly — the in-JS replacement for VelesDB's graph node/edge reads.
// Given a center node, the edges that touch it, and the neighbors' payloads, produce the
// { center, edges, neighbors } shape the Connections tab already expects. No I/O.
// Implemented in Blood: core/graph.blood.
import { call } from '../core/bridge.js';

export function buildEgoGraph(centerId, repoId, edges, nodePayloads = {}) {
  return call('store.buildEgoGraph', centerId, repoId, edges, nodePayloads);
}
