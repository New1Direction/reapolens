import { describe, it, expect } from 'vitest';
import { PARTS, CATALOG, MODEL_ALIASES, canonicalModel } from '../src/models.js';
import { COMPAT_PROVIDERS } from '../src/providers.js';
import { CHAIN } from '../src/routing.js';

describe('PARTS', () => {
  it('has unique non-empty ids and labels', () => {
    const ids = PARTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of PARTS) {
      expect(p.id).toBeTruthy();
      expect(p.label).toBeTruthy();
    }
  });
});

describe('CATALOG', () => {
  it('covers exactly the providers in the routing chain', () => {
    expect(Object.keys(CATALOG).sort()).toEqual([...CHAIN].sort());
  });

  it('each provider has exactly one recommended model', () => {
    for (const [provider, { models }] of Object.entries(CATALOG)) {
      const rec = models.filter((m) => m.recommended);
      expect(rec, `${provider} should have one recommended model`).toHaveLength(1);
    }
  });

  it('makes a structured free OpenRouter model the explicit default', () => {
    const openrouter = CATALOG.openrouter.models;
    expect(openrouter.find((model) => model.recommended)).toMatchObject({
      value: 'z-ai/glm-5.3:free',
      label: expect.stringContaining('structured output'),
    });
  });

  it('keeps static OpenRouter fallbacks free while the live catalog loads', () => {
    expect(CATALOG.openrouter.models).toHaveLength(1);
    expect(CATALOG.openrouter.models[0].value).toMatch(/:free$/);
  });

  it('every model has a non-empty value and label', () => {
    for (const { models } of Object.values(CATALOG)) {
      for (const m of models) {
        expect(typeof m.value).toBe('string');
        expect(m.value.length).toBeGreaterThan(0);
        expect(m.label).toBeTruthy();
      }
    }
  });

  it('canonicalizes legacy/provider-prefixed model ids', () => {
    expect(canonicalModel('google', 'models/gemini-3.1-pro-preview')).toBe('gemini-3.1-pro-preview');
    expect(canonicalModel('nous', 'Hermes-4-405B')).toBe('stepfun/step-3.7-flash');
    expect(canonicalModel('openrouter', 'openrouter/free')).toBe('z-ai/glm-5.3:free');
    expect(canonicalModel('openrouter', 'anthropic/claude-opus-4-8')).toBe('anthropic/claude-opus-4.8');
  });

  it('replaces retired models with ones on offer', () => {
    expect(canonicalModel('google', 'gemini-2.5-flash')).toBe('gemini-3.5-flash-lite');
    expect(canonicalModel('openrouter', 'z-ai/glm-5.2:free')).toBe('z-ai/glm-5.3:free');
    const offered = Object.fromEntries([
      ...Object.entries(CATALOG),
      ...COMPAT_PROVIDERS.map((p) => [p.id, p]),
    ]);
    for (const [provider, renamed] of Object.entries(MODEL_ALIASES))
      for (const [old, now] of Object.entries(renamed)) {
        expect(canonicalModel(provider, now), `${provider} ${old}`).toBe(now);
        expect(offered[provider].models.map((m) => m.value)).not.toContain(old);
      }
  });

  it('leaves an older Claude model that is still served alone', () => {
    expect(canonicalModel('anthropic', 'claude-opus-4-8')).toBe('claude-opus-4-8');
  });
});
