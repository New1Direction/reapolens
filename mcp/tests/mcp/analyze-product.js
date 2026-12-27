import { call } from './core.js';
import { tool } from '../rig.mjs';
export const parseProductResponse = (raw) => call('parseProductResponse', raw);
export const buildProductPrompt = (page, goal = '') => call('buildProductPrompt', page, goal);
export const runAnalyzeProduct = (args) => tool('analyze_product', args);
export async function assertPublicUrl(raw) {
  call('productHost', raw);
  return new URL(String(raw).trim());
}
