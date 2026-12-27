// Shared layout primitives for lens results. Each returns an HTML string with all
// dynamic values escaped; empty/invalid input returns '' (renders nothing), matching
// the diagram.js convention. CSS for every `lk-*` class lives in output-tab.html.
// Implemented in Blood: core/layouts.blood.
import { call } from './core/bridge.js';

// spine(items): items = [{ marker, label, body, kind? }] — a connected vertical sequence.
export function spine(items) {
  return call('layouts.spine', items);
}

// flow(nodes): nodes = [{ label, body, kind?, note? }] — node → node → node with arrows.
export function flow(nodes) {
  return call('layouts.flow', nodes);
}

// ranked(rows): rows = [{ label, weight (0..100), body }] — scored rows with bars.
export function ranked(rows) {
  return call('layouts.ranked', rows);
}

// matrix2x2(spec): spec = { axes?: {x,y}, cells: [{label,sub?,items?}]×4 } — a true 2×2 grid.
export function matrix2x2(spec) {
  return call('layouts.matrix2x2', spec);
}

// optionMatrix(axes, combos): axes = [{axis, options[]}], combos = [{picks[], concept}].
export function optionMatrix(axes, combos) {
  return call('layouts.optionMatrix', axes, combos);
}
