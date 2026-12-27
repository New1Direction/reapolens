// Normalize messy LLM-produced graph data into a valid {nodes, edges} set.
// Never throws unless { strict:true }. Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

/**
 * @param {{nodes?:any[], edges?:any[]}} raw
 * @param {{strict?:boolean}} [opts]
 * @returns {{nodes:object[], edges:object[], issues:object[]}}
 */
export function repairGraph(raw, opts = {}) {
  return call('repair-graph.repairGraph', raw, opts);
}
