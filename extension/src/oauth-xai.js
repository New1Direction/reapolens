/** xAI Grok OAuth — device code flow (SuperGrok subscription). */
// Implemented in Blood: core/oauth.blood. The fetches and chrome.storage stay here.
import { call } from './core/bridge.js';

const constant = (name) => call(`oauth-xai.${name}`);

export const XAI_CLIENT_ID = constant('XAI_CLIENT_ID');
export const XAI_DEVICE_CODE_URL = constant('XAI_DEVICE_CODE_URL');
export const XAI_TOKEN_URL = constant('XAI_TOKEN_URL');
export const XAI_CHAT_PROXY = constant('XAI_CHAT_PROXY');
export const XAI_SCOPES = constant('XAI_SCOPES');

const XAI_KEYS = ['xaiKey', 'xaiRefresh', 'xaiExpiry', 'xaiCredentials'];

const post = (url, form) =>
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
  });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function requestXaiDeviceCode() {
  const res = await post(XAI_DEVICE_CODE_URL, call('oauth-xai.deviceForm'));
  if (res.ok) return res.json();
  throw new Error(call('oauth-xai.deviceError', await res.json().catch(() => ({})), res.status));
}

export async function pollXaiDeviceToken(
  deviceCode,
  { intervalSec = 5, expiresInSec = 600, onPending } = {}
) {
  const deadline = Date.now() + expiresInSec * 1000;

  while (Date.now() < deadline) {
    await sleep(intervalSec * 1000);

    const res = await post(XAI_TOKEN_URL, call('oauth-xai.pollForm', deviceCode));
    if (res.ok) return res.json();

    const err = await res.json().catch(() => ({}));
    const failure = call('oauth-xai.pollError', err);
    if (failure) throw new Error(failure);
    if (err.error === 'slow_down') await sleep(5000);
    else onPending?.();
  }

  throw new Error('Device code expired — try again');
}

export async function storeXaiOAuthTokens(token) {
  await chrome.storage.local.set(call('oauth-xai.stored', token, Date.now()));
  return token.access_token;
}

export async function getXaiCredentials() {
  const data = await chrome.storage.local.get(XAI_KEYS);
  if (data.xaiCredentials && typeof data.xaiCredentials === 'object') return data.xaiCredentials;

  const legacy = call('oauth-xai.legacy', data, Date.now());
  if (!legacy) return null;
  await storeXaiOAuthTokens(legacy.token).catch(() => {});
  return legacy.creds;
}

// In-flight refresh deduplication
let _xaiRefreshPromise = null;

async function signedOut(reason) {
  await chrome.storage.local.remove(XAI_KEYS);
  throw new Error(constant(reason));
}

export async function refreshXaiToken({ force = false } = {}) {
  if (_xaiRefreshPromise && !force) {
    return _xaiRefreshPromise;
  }

  _xaiRefreshPromise = (async () => {
    try {
      const creds = await getXaiCredentials();
      if (!force && call('oauth-xai.isFresh', creds, Date.now())) return creds.access_token;
      if (!creds?.refresh_token) await signedOut('missing');

      const res = await post(XAI_TOKEN_URL, call('oauth-xai.refreshForm', creds.refresh_token));
      if (!res.ok) await signedOut('expired');

      return await storeXaiOAuthTokens(await res.json());
    } finally {
      _xaiRefreshPromise = null;
    }
  })();

  return _xaiRefreshPromise;
}
