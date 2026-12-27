// Lightweight, dependency-free SVG diagrams for the structural lenses. Renders
// offline (no Mermaid/CDN), themes via CSS classes, and is built for our small
// graphs (≤ ~10 nodes). Pure string functions — unit-testable without a DOM.
// Implemented in Blood: core/lens_views.blood.
import { call } from './core/bridge.js';

/** Layered left→right DAG of atoms connected by lineage links. */
export function lineageSvg(atoms, links) {
  return call('diagram.lineageSvg', atoms, links);
}

/** Circular diagram of one feedback loop's cycle (reinforcing or balancing). */
export function loopSvg(cycle, type) {
  return call('diagram.loopSvg', cycle, type);
}
