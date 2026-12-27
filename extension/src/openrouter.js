// OpenRouter scan request contract. Kept pure so request-shape regressions do not
// require a browser service-worker test harness.
// Implemented in Blood: core/providers.blood.
import { call } from './core/bridge.js';

export const OPENROUTER_STRUCTURED_FREE_MODEL = call('openrouter.OPENROUTER_STRUCTURED_FREE_MODEL');

export const OPENROUTER_SCAN_MAX_TOKENS = call('openrouter.OPENROUTER_SCAN_MAX_TOKENS');

export function openRouterScanBody(model, prompt) {
  return call('openrouter.openRouterScanBody', model, prompt);
}

export function isTruncatedOpenRouterResponse(data) {
  return call('openrouter.isTruncatedOpenRouterResponse', {
    choices: [{ finish_reason: data?.choices?.[0]?.finish_reason }],
  });
}
