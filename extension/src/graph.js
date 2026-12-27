// Pure, dependency-free graph helpers for the Connections tab: node/edge ids,
// a deterministic radial ego-layout, and an SVG renderer. Mirrors diagram.js —
// string functions, all values escaped, empty input → ''. No DOM, no network.
// Implemented in Blood: core/graph.blood.
import { call } from './core/bridge.js';

/**
 * Numeric node id for a name or canonical repoId. A canonical "owner/repo"
 * (contains "/") hashes unchanged so a Synergies/Versus reference collapses onto
 * that repo's analyzed node; a bare name is trimmed + lowercased first so "Vue"
 * and "vue" merge into a single stub.
 */
export function nodeIdFor(nameOrRepoId) {
  return call('graph.nodeIdFor', nameOrRepoId);
}

/** Deterministic edge id from the (source,label,target) triple — idempotent re-saves. */
export function edgeIdFor(source, label, target) {
  return call('graph.edgeIdFor', source, label, target);
}

/** Deterministic id for an IDEA node from its source repoIds — order-independent + idempotent. */
export function ideaIdFor(sources) {
  return call('graph.ideaIdFor', sources);
}

/**
 * Radial layout: center at (CX,CY) ring 0; neighbors evenly spaced on a circle
 * (start at top, clockwise) ring 1. Deterministic — same input, same coords.
 * Returns [{ id, x, y, ring }] with ids as strings.
 */
export function egoLayout(centerId, neighbors) {
  return call('graph.egoLayout', centerId, neighbors);
}

/**
 * Ego-graph SVG. center: { id, name }; neighbors: [{ id, name, analyzed }];
 * edges: [{ source, target, label }]. Edges with an unknown endpoint are dropped.
 * Empty neighbors → ''.
 */
export function egoGraphSvg(center, neighbors, edges) {
  return call('graph.egoGraphSvg', center, neighbors, edges);
}
