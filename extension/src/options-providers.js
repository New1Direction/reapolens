// options-providers.js — renders the "More model providers" section from the
// providers.js registry: one card per OpenAI-/Anthropic-compatible vendor, each
// with an independent key, model picker, endpoint override, and self-tests.
// The cards' markup and wording are in Blood (core/pages.blood); this file wires up
// their events. All persistence is chrome.storage.local keyed by the provider id.
import { call } from './core/bridge.js';
import {
  COMPAT_PROVIDERS,
  provKeyName,
  provModelName,
  provBaseName,
  provEnabledName,
  provProtoName,
  provVerName,
  compatStorageKeys,
  isCompatConnected,
  isAllowedCustomEndpointUrl,
  CUSTOM_ENDPOINT_POLICY_MESSAGE,
} from './providers.js';
import { canonicalModel } from './models.js';
import { createPkcePair } from './oauth-pkce.js';
import {
  OPENAI_CREDENTIALS_KEY,
  OPENAI_OAUTH_ERROR_KEY,
  OPENAI_OAUTH_STATE_KEY,
  OPENAI_OAUTH_VERIFIER_KEY,
  buildOpenAIAuthorizeUrl,
  waitForOpenAIOAuthResult,
} from './oauth-openai.js';

const CUSTOM = '__custom__';

const get = (keys) => chrome.storage.local.get(keys);
const set = (obj) => chrome.storage.local.set(obj);
const remove = (keys) => chrome.storage.local.remove(keys);

// A user-supplied endpoint may target any host; request that origin so MV3 lets us
// fetch it. Built-in vendor hosts are already declared, so this is a no-op for them.
// Must run from a user gesture (the Save click qualifies).
async function requestOrigin(url) {
  if (!isAllowedCustomEndpointUrl(url)) throw new Error(CUSTOM_ENDPOINT_POLICY_MESSAGE);
  const origin = new URL(url).origin + '/*';
  const granted = await chrome.permissions.request({ origins: [origin] });
  if (!granted) throw new Error('Permission was not granted for this endpoint origin.');
}

/** Provider-routing groups for the per-part picker (only providers with a model catalog). */
export function compatPartGroups() {
  return call('options-providers.compatPartGroups');
}

export async function renderCompatProviders(host) {
  if (!host) return;
  const snapshot = await get([...compatStorageKeys(), OPENAI_CREDENTIALS_KEY]); // creds → "Connected (ChatGPT)" badge
  host.replaceChildren(...COMPAT_PROVIDERS.map((p) => buildCard(p, snapshot)));
}

/** True if any registry provider is currently connected (used to dismiss first-run nudges). */
export async function anyCompatConnected() {
  const snapshot = await get(compatStorageKeys());
  return COMPAT_PROVIDERS.some((p) => isCompatConnected(p.id, snapshot));
}

function buildCard(p, snapshot) {
  const card = document.createElement('div');
  card.className = 'svc-card';
  card.id = `cc-card-${p.id}`;
  card.innerHTML = call('options-providers.card', p.id);

  const part = (name) => card.querySelector(`#cc-${name}-${p.id}`);
  const field = (name) => card.querySelector(`[data-in="${name}"]`);
  const on = (action, fn) => card.querySelector(`[data-act="${action}"]`)?.addEventListener('click', fn);
  const [dot, status, btn, panel, modelRow] = ['dot', 'status', 'btn', 'panel', 'model-row'].map(part);
  const result = card.querySelector('.cc-test-result');
  const isAzure = p.protocol === 'azure';

  // ── connect / key panel ──────────────────────────────────────────────────
  const baseInput = field('base');
  const keyInput = field('key');
  const verInput = field('version');
  const protoSel = field('proto');
  if (baseInput) baseInput.value = snapshot[provBaseName(p.id)] || '';
  if (verInput) verInput.value = snapshot[provVerName(p.id)] || p.defaultApiVersion || '';
  if (protoSel) protoSel.value = snapshot[provProtoName(p.id)] === 'anthropic' ? 'anthropic' : 'openai';
  on('save', p.custom || isAzure ? saveEndpoint : saveKey);
  on('docs', () => chrome.tabs.create({ url: p.docsUrl }));

  // OpenAI only: "Sign in with ChatGPT" (Codex CLI OAuth), above the key field.
  const oauthBtn = card.querySelector('#cc-openai-oauth');
  oauthBtn?.addEventListener('click', connectOpenAiOAuth);

  // ── model row ────────────────────────────────────────────────────────────
  const modelSel = field('model');
  const modelCustom = field('modelCustom');
  const saved = snapshot[provModelName(p.id)] || '';
  // Behind the user's own address, a retired id may still be a real model.
  const storedModel = snapshot[provBaseName(p.id)] ? saved : canonicalModel(p.id, saved);
  if (storedModel && !p.models.some((m) => m.value === storedModel)) {
    modelSel.value = CUSTOM;
    modelCustom.value = storedModel;
    modelCustom.style.display = '';
  } else if (storedModel) {
    modelSel.value = storedModel;
  }
  modelSel.addEventListener('change', () => {
    if (modelSel.value === CUSTOM) {
      modelCustom.style.display = '';
      modelCustom.focus();
      return;
    }
    modelCustom.style.display = 'none';
    set({ [provModelName(p.id)]: modelSel.value });
  });
  modelCustom.addEventListener('change', () => {
    const v = modelCustom.value.trim();
    if (v) set({ [provModelName(p.id)]: v });
  });

  // ── advanced: endpoint override (built-ins only; custom + azure set base in their panel) ──
  const endpoint = field('endpoint');
  if (endpoint) endpoint.value = snapshot[provBaseName(p.id)] || '';
  on('endpoint', async () => {
    const v = endpoint.value.trim();
    try {
      if (v) {
        await requestOrigin(v);
        await set({ [provBaseName(p.id)]: v });
      } else await remove(provBaseName(p.id));
      showResult(true, v ? '✓ Endpoint saved' : 'Endpoint override cleared');
    } catch (e) {
      showResult(false, `✗ ${e?.message || e}`);
    }
  });

  // ── self-tests ───────────────────────────────────────────────────────────
  on('connection', () => runTest('connection'));
  on('function', () => runTest('function'));

  // ── behaviour ──────────────────────────────────────────────────────────────
  function setState(connected, via) {
    const text = call('options-providers.state', p.id, connected, via);
    dot.classList.toggle('on', connected);
    status.classList.toggle('on', connected);
    status.textContent = text.status;
    card.classList.toggle('connected', connected);
    btn.textContent = text.button;
    btn.classList.toggle('disconnect', connected);
    modelRow.classList.toggle('visible', connected);
    if (connected) panel?.classList.remove('open');
  }

  function showResult(pass, text) {
    result.className = `cc-test-result ${pass ? 'ok' : 'err'}`;
    result.textContent = text;
  }

  // "Sign in with ChatGPT" — PKCE authorize in a new tab; background.js intercepts the
  // loopback redirect, exchanges the code, and mints an OpenAI API key into openaiKey.
  async function connectOpenAiOAuth() {
    const restore = () => {
      oauthBtn.disabled = false;
      oauthBtn.textContent = 'Sign in with ChatGPT';
    };
    try {
      oauthBtn.disabled = true;
      oauthBtn.textContent = 'Signing in…';
      const { verifier, challenge, state } = await createPkcePair();
      await set({ [OPENAI_OAUTH_VERIFIER_KEY]: verifier, [OPENAI_OAUTH_STATE_KEY]: state });
      await remove([OPENAI_OAUTH_ERROR_KEY]);
      chrome.tabs.create({ url: buildOpenAIAuthorizeUrl({ challenge, state }) });
      const { error } = await waitForOpenAIOAuthResult();
      await remove([OPENAI_OAUTH_VERIFIER_KEY, OPENAI_OAUTH_STATE_KEY, OPENAI_OAUTH_ERROR_KEY]);
      restore();
      if (error) throw new Error(error);
      showResult(true, '✓ Signed in with ChatGPT');
      setState(true, 'chatgpt');
    } catch (e) {
      restore();
      showResult(false, `✗ ${e?.message || e}`);
    }
  }

  // OpenAI can be connected via ChatGPT OAuth alone (creds set) before any call has
  // minted the shared key slot — treat that as connected so Disconnect always works.
  async function isOn() {
    const s = await get([...compatStorageKeys(), OPENAI_CREDENTIALS_KEY]);
    return isCompatConnected(p.id, s) || (p.id === 'openai' && !!s[OPENAI_CREDENTIALS_KEY]?.refresh_token);
  }

  btn.addEventListener('click', async () => {
    if (await isOn()) {
      await remove(call('options-providers.slotsToClear', p.id));
      setState(false);
    } else if (p.keyless) {
      await set({ [provEnabledName(p.id)]: true });
      setState(true);
    } else {
      panel.classList.toggle('open');
    }
  });

  async function saveKey() {
    const key = keyInput.value.trim();
    if (!key) return;
    await set({ [provKeyName(p.id)]: key });
    if (p.id === 'openai') await remove([OPENAI_CREDENTIALS_KEY]); // a pasted key ⇒ leave ChatGPT mode
    keyInput.value = '';
    setState(true);
  }

  async function saveEndpoint() {
    const base = baseInput.value.trim();
    if (!base) {
      baseInput.focus();
      return;
    }
    try {
      await requestOrigin(base); // custom and Azure hosts aren't pre-declared — ask for the origin
      const patch = { [provBaseName(p.id)]: base };
      if (isAzure) patch[provVerName(p.id)] = verInput.value.trim() || p.defaultApiVersion;
      else patch[provProtoName(p.id)] = protoSel.value;
      const key = keyInput.value.trim();
      if (key) patch[provKeyName(p.id)] = key;
      await set(patch);
      keyInput.value = '';
      showResult(true, '✓ Endpoint saved');
      setState(isCompatConnected(p.id, await get(compatStorageKeys())));
    } catch (e) {
      showResult(false, `✗ ${e?.message || e}`);
    }
  }

  async function runTest(kind) {
    const buttons = card.querySelectorAll('.cc-tests .cc-test-btn');
    result.className = 'cc-test-result';
    result.textContent = 'Testing…';
    buttons.forEach((b) => {
      b.disabled = true;
    });
    try {
      const { pass, text } = call(
        'options-providers.testMessage',
        kind,
        await chrome.runtime.sendMessage({ type: 'TEST_PROVIDER', provider: p.id })
      );
      showResult(pass, text);
    } catch (e) {
      showResult(false, `✗ ${e?.message || e}`);
    } finally {
      buttons.forEach((b) => {
        b.disabled = false;
      });
    }
  }

  const initVia =
    p.id === 'openai' && snapshot[OPENAI_CREDENTIALS_KEY]?.refresh_token ? 'chatgpt' : undefined;
  setState(isCompatConnected(p.id, snapshot), initVia);
  return card;
}
