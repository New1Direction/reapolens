// Tech-Stack Builder result → a 'stack'-scope canvas scene.
// Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

/**
 * @param {{title?:string, roles?:any[], integrations?:any[], gaps?:any[], order?:string[]}} result
 * @param {string} [title]
 * @returns {object} stack scene
 */
export function buildStackScene(result, title) {
  return call('stack-scene.buildStackScene', result, title, new Date().toISOString());
}
