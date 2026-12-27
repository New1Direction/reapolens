// Implemented in Blood: core/scan.blood.
import { call } from './core/bridge.js';

export function parseClaudeResponse(rawText) {
  return call('parser.parseClaudeResponse', rawText);
}
