// providers.js — data-driven registry of OpenAI- and Anthropic-compatible model
// providers, plus pure request/response helpers. No DOM, no chrome, no network:
// background.js performs the fetch; options.js renders the UI from this registry;
// routing.js consults it for connectivity + model resolution. Unit-tested.
//
// These sit alongside the five "first-class" providers that have bespoke OAuth /
// quirks (anthropic, google, openrouter, xai, nous). Everything here speaks one of
// two wire protocols:
//   • 'openai'    → POST {endpoint}, `Authorization: Bearer <key>`,
//                   { model, messages, max_tokens } → choices[0].message.content
//   • 'anthropic' → POST {endpoint}, `x-api-key: <key>` + anthropic-version,
//                   { model, messages, max_tokens } → content[0].text
//
// Each provider's `endpoint` is the full URL we POST to. A user can override it
// per-provider (stored at `<id>BaseUrl`) — handy when an endpoint moves or for a
// regional gateway — and every provider also exposes a free-form Custom… model.
// Implemented in Blood: core/providers.blood.
import { call } from './core/bridge.js';

export const COMPAT_PROVIDERS = call('providers.COMPAT_PROVIDERS');

export const COMPAT_IDS = call('providers.COMPAT_IDS');

export function compatProviderById(id) {
  return call('providers.compatProviderById', id);
}

// ── storage-key naming (one independent slot per provider) ─────────────────────
export const provKeyName = (id) => call('providers.provKeyName', id);

export const provModelName = (id) => call('providers.provModelName', id);

export const provBaseName = (id) => call('providers.provBaseName', id);

export const provEnabledName = (id) => call('providers.provEnabledName', id);

export const provProtoName = (id) => call('providers.provProtoName', id);

export const provVerName = (id) => call('providers.provVerName', id);

export const provEmbedModelName = (id) => call('providers.provEmbedModelName', id); // optional embeddings-model override

/** True when a user-entered endpoint targets localhost/private/internal networks. */
export function isDangerousEndpointUrl(input) {
  return call('providers.isDangerousEndpointUrl', String(input || ''));
}

/** Credentials and prompts must use HTTPS. Ollama local has a dedicated provider. */
export function isAllowedCustomEndpointUrl(input) {
  return call('providers.isAllowedCustomEndpointUrl', String(input || ''));
}

export const CUSTOM_ENDPOINT_POLICY_MESSAGE = call('providers.CUSTOM_ENDPOINT_POLICY_MESSAGE');

// Every storage key this registry can touch — for allowlisted reads / cleanup.
export function compatStorageKeys() {
  return call('providers.compatStorageKeys');
}

/** Is a registry provider usable right now? Keyless ⇒ explicitly enabled; custom ⇒ endpoint set; else ⇒ key present. */
export function isCompatConnected(id, keys = {}) {
  return call('providers.isCompatConnected', id, keys);
}

/** The provider's chosen model, falling back to its recommended/first catalog model. */
export function compatModelFor(id, keys = {}) {
  return call('providers.compatModelFor', id, keys);
}

/** The wire protocol for a provider (custom resolves from its stored setting). */
export function compatProtocol(id, keys = {}) {
  return call('providers.compatProtocol', id, keys);
}

/** Accept a full chat-completions URL or a base; return a POST-able OpenAI URL. Only http(s). */
export function normalizeOpenAiUrl(input) {
  return call('providers.normalizeOpenAiUrl', input);
}

/** Accept a full messages URL or a base; return a POST-able Anthropic URL. Only http(s). */
export function normalizeAnthropicUrl(input) {
  return call('providers.normalizeAnthropicUrl', input);
}

/** The endpoint URL to POST to: per-provider override (normalized) or the registry default. */
export function compatEndpoint(id, keys = {}) {
  return call('providers.compatEndpoint', id, keys);
}

// ── pure request bodies + response parsers (shared by call + test paths) ───────
export function openaiBody(model, prompt, maxTokens = 4096) {
  return call('providers.openaiBody', model, prompt, maxTokens);
}

export function anthropicBody(model, prompt, maxTokens = 4096) {
  return call('providers.anthropicBody', model, prompt, maxTokens);
}

export function parseOpenAiText(json) {
  return call('providers.parseOpenAiText', json);
}

export function parseAnthropicText(json) {
  return call('providers.parseAnthropicText', json);
}

// ── embeddings capability (OpenAI-protocol providers only) ─────────────────────
/** The embeddings model for a provider (override → registry default → ''). */
export function embeddingsModelFor(id, keys = {}) {
  return call('providers.embeddingsModelFor', id, keys);
}

/** Derive the POST-able /embeddings URL from the provider's chat endpoint. '' when unknown. */
export function compatEmbeddingsEndpoint(id, keys = {}) {
  return call('providers.compatEmbeddingsEndpoint', id, keys);
}

/** True when an OpenAI-protocol provider is connected AND has an embeddings model. */
export function providerSupportsEmbeddings(id, keys = {}) {
  return call('providers.providerSupportsEmbeddings', id, keys);
}

/** First connected provider that supports embeddings → { id, endpoint, key, model }, or null. */
export function pickEmbeddingsProvider(keys = {}) {
  return call('providers.pickEmbeddingsProvider', keys);
}

/** Request body for an OpenAI-compatible /embeddings POST. */
export function embeddingsBody(model, input) {
  return call('providers.embeddingsBody', model, input);
}

/** Parse embedding vectors from an OpenAI-compatible /embeddings response, ordered by index. */
export function parseEmbeddings(json) {
  return call('providers.parseEmbeddings', json);
}

// ── Ollama's native chat API ───────────────────────────────────────────────────
/** Native Ollama chat body: its JSON mode avoids model-specific markdown wrappers. */
export function ollamaBody(model, prompt, maxTokens = 1600) {
  return call('providers.ollamaBody', model, prompt, maxTokens);
}

export function parseOllamaText(json) {
  return call('providers.parseOllamaText', json);
}

export function isTruncatedOllamaResponse(json) {
  return call('providers.isTruncatedOllamaResponse', { done_reason: json?.done_reason });
}
