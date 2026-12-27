// errors.js — turn raw provider failures into one actionable message and decide
// what's worth retrying. Pure + heuristic: works off an Error/string or a
// structured { status, message }, so the provider call functions don't have to
// change how they throw. The fallback chain used to dump every provider's raw
// error joined by " · "; this surfaces the single most fixable one instead.
// Implemented in Blood: core/providers.blood.
import { call } from './core/bridge.js';

/** An Error's message and status aren't enumerable, so JSON would drop them. */
const wire = (e) => (e instanceof Error ? { message: e.message, status: e.status } : e);

/**
 * Classify a provider error and produce a human, actionable message.
 * @param {unknown} err Error, string, or { status, message }
 * @param {string} [provider] Display name for the provider (e.g. "Anthropic")
 * @returns {{ kind: string, retryable: boolean, fixable: boolean, priority: number, userMessage: string }}
 */
export function categorizeError(err, provider = '') {
  return call('errors.categorizeError', wire(err), provider);
}

/**
 * Decide which call-to-action buttons an error screen should offer.
 * Fixable errors get an "Open Settings" button; everything transient (and
 * anything with a known repo to re-run) gets "Retry". A purely-fixable error
 * with no repo context shows only Settings, so we never dead-end the user.
 * @param {string} kind one of the categorizeError kinds
 * @param {boolean} canRetry whether we know the repo well enough to re-run
 * @returns {{ settings: boolean, retry: boolean }}
 */
export function errorActions(kind, canRetry) {
  return call('errors.errorActions', kind, canRetry);
}

/**
 * From a list of attempt failures, surface the single most actionable message.
 * Fixable issues (bad key, wrong model) outrank transient ones, since those are
 * what the user can act on. Each item: { provider?, error?|message? } or a raw error.
 * @param {Array<{provider?: string, error?: unknown, message?: string}>} items
 * @returns {{ kind: string, userMessage: string }}
 */
export function rankErrors(items) {
  return call(
    'errors.rankErrors',
    (items || []).map((it) =>
      it && typeof it === 'object'
        ? { provider: it.provider, error: wire(it.error), message: it.message, status: it.status }
        : it
    )
  );
}
