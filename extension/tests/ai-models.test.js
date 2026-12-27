import { describe, it, expect } from 'vitest';
import { call } from '../src/core/bridge.js';
import { COMPAT_PROVIDERS } from '../src/providers.js';
import { DEFAULT_MODELS } from '../src/routing.js';

const ask = (provider, model, keys) => call('ai.request', provider, model, 'hi', keys, false).body;

describe('what a model is asked', () => {
  it('leaves room for the thinking of current models', () => {
    expect(ask('anthropic', undefined, { anthropicKey: 'k' })).toMatchObject({
      model: DEFAULT_MODELS.anthropic,
      max_tokens: 16000,
      output_config: { effort: 'medium' },
    });
    expect(ask('google', undefined, { googleKey: 'k' }).generationConfig.maxOutputTokens).toBe(16000);
  });

  it('sends an older Claude model no setting it refuses', () => {
    const body = ask('anthropic', 'claude-haiku-4-5-20251001', { anthropicKey: 'k' });
    expect(Object.keys(body).sort()).toEqual(['max_tokens', 'messages', 'model']);
  });

  it('names the limit the way OpenAI does, and only for OpenAI itself', () => {
    expect(ask('openai', undefined, { openaiKey: 'k' })).toMatchObject({ max_completion_tokens: 16000 });
    const own = { openaiKey: 'k', openaiBaseUrl: 'https://proxy.example.com/v1' };
    expect(ask('openai', undefined, own)).toMatchObject({ max_tokens: 4096 });
  });

  it('recommends one model for every provider that lists any', () => {
    for (const p of COMPAT_PROVIDERS.filter((x) => x.models.length))
      expect(
        p.models.filter((m) => m.recommended),
        p.id
      ).toHaveLength(1);
  });
});

describe('what Claude answers', () => {
  const read = (reply) => call('ai.reply', 'anthropic', reply, {});

  it('reads the text after the thinking', () => {
    const content = [
      { type: 'thinking', thinking: '', signature: 's' },
      { type: 'text', text: '{"a":1}' },
    ];
    expect(read({ content, stop_reason: 'end_turn' })).toBe('{"a":1}');
  });

  it('says so when Claude declines or runs out of room', () => {
    expect(() => read({ content: [], stop_reason: 'refusal', stop_details: { category: 'cyber' } })).toThrow(
      'Anthropic declined to answer this request (cyber)'
    );
    expect(() => read({ content: [{ type: 'thinking', thinking: '' }], stop_reason: 'max_tokens' })).toThrow(
      'ran out of room'
    );
  });
});
