/** OpenAI OAuth — "Sign in with ChatGPT" (the same flow the Codex CLI performs).
 *
 * PKCE authorize → authorization_code exchange → refresh, plus a token-exchange
 * step that mints a usable OpenAI API key from the
 * id_token (`requested_token=openai-api-key`) — the documented, stable path the
 * `codex` CLI uses when an account has API access. Inference then runs through the
 * ordinary api.openai.com engine (background.js), so we reuse the proven OpenAI
 * call path rather than the moving ChatGPT-backend internal surface.
 *
 * The OAuth client is OpenAI's public Codex client; we never ship a secret and the
 * redirect lands on http://localhost:1455/auth/callback — background.js intercepts
 * that navigation (the local server the CLI would run doesn't exist in a browser).
 */
// Implemented in Blood: core/oauth.blood. The fetches and chrome.storage stay here.
import { call } from './core/bridge.js';

const constant = (name) => call(`oauth-openai.${name}`);

export const OPENAI_CLIENT_ID = constant('OPENAI_CLIENT_ID');
export const OPENAI_AUTHORIZE_URL = constant('OPENAI_AUTHORIZE_URL');
export const OPENAI_TOKEN_URL = constant('OPENAI_TOKEN_URL');
export const OPENAI_REDIRECT_URI = constant('OPENAI_REDIRECT_URI');
export const OPENAI_SCOPES = constant('OPENAI_SCOPES');

export const OPENAI_OAUTH_VERIFIER_KEY = constant('OPENAI_OAUTH_VERIFIER_KEY');
export const OPENAI_OAUTH_STATE_KEY = constant('OPENAI_OAUTH_STATE_KEY');
export const OPENAI_OAUTH_ERROR_KEY = constant('OPENAI_OAUTH_ERROR_KEY');

export const OPENAI_REFRESH_SKEW_SECONDS = constant('OPENAI_REFRESH_SKEW_SECONDS');
export const OPENAI_CREDENTIALS_KEY = constant('OPENAI_CREDENTIALS_KEY'); // structured storage
export const OPENAI_API_KEY_NAME = constant('OPENAI_API_KEY_NAME'); // the minted key shares the compat slot

/** Structured credential shape:
 * {
 *   access_token: string,
 *   refresh_token: string,
 *   id_token: string,    // used as subject_token to mint an API key
 *   expires_at: number,  // unix ms
 * }
 */

// In-flight refresh deduplication — prevents concurrent scan parts from each
// hammering the token endpoint when the access token has just expired.
let _openaiRefreshPromise = null;

export function isOpenAITokenExpired(creds, skewSeconds = OPENAI_REFRESH_SKEW_SECONDS) {
  return call('oauth-openai.isOpenAITokenExpired', creds, skewSeconds, Date.now());
}

export async function getOpenAICredentials() {
  const data = await chrome.storage.local.get([OPENAI_CREDENTIALS_KEY]);
  const creds = data[OPENAI_CREDENTIALS_KEY];
  return creds && typeof creds === 'object' ? creds : null;
}

export async function saveOpenAICredentials(creds) {
  if (!creds) return;
  await chrome.storage.local.set({ [OPENAI_CREDENTIALS_KEY]: call('oauth-openai.record', creds) });
}

/** Clear OAuth state. Also drops the minted API key in the shared compat slot so
 *  a disconnected OpenAI provider stops counting as connected. */
export async function clearOpenAICredentials() {
  await chrome.storage.local.remove([OPENAI_CREDENTIALS_KEY, OPENAI_API_KEY_NAME]);
}

export function buildOpenAIAuthorizeUrl({ challenge, state }) {
  return call('oauth-openai.buildOpenAIAuthorizeUrl', { challenge, state });
}

/** True for the loopback redirect the CLI would catch (any port). The browser can't
 *  load it — background.js intercepts the navigation and reads ?code= from here. */
export function isOpenAIOAuthCallbackUrl(urlString) {
  return call('oauth-openai.isOpenAIOAuthCallbackUrl', urlString);
}

/** { code, state, error, error_description } from the loopback redirect; null for any other URL. */
export function openAIOAuthCallback(urlString) {
  return call('oauth-openai.callback', urlString);
}

const tokenRequest = (form) =>
  fetch(OPENAI_TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(form),
  });

const bodyText = (res) => res.text().catch(() => '');

export async function exchangeOpenAICode({ code, state, verifier, storedState }) {
  if (state !== storedState) throw new Error(constant('mismatch'));

  const res = await tokenRequest(call('oauth-openai.exchangeForm', code, verifier));
  if (!res.ok)
    throw new Error(call('oauth-openai.tokenError', await bodyText(res), res.status, 'Sign-in failed'));

  const creds = call('oauth-openai.credentials', await res.json(), null, Date.now());
  await saveOpenAICredentials(creds);
  return creds;
}

export async function refreshOpenAIToken({ force = false } = {}) {
  if (_openaiRefreshPromise && !force) {
    return _openaiRefreshPromise;
  }

  _openaiRefreshPromise = (async () => {
    try {
      const creds = await getOpenAICredentials();
      if (!force && creds && !isOpenAITokenExpired(creds)) return creds;

      const res =
        creds?.refresh_token && (await tokenRequest(call('oauth-openai.refreshForm', creds.refresh_token)));
      if (!res?.ok) {
        await clearOpenAICredentials();
        throw new Error(constant('expired'));
      }

      const newCreds = call('oauth-openai.credentials', await res.json(), creds, Date.now());
      await saveOpenAICredentials(newCreds);
      return newCreds;
    } finally {
      _openaiRefreshPromise = null;
    }
  })();

  return _openaiRefreshPromise;
}

/** Token-exchange the id_token for a usable OpenAI API key (sk-…). This is the
 *  documented Codex path; it requires the account to have API access. The returned
 *  key is what inference uses against api.openai.com. */
export async function mintOpenAIApiKey(idToken) {
  if (!idToken) throw new Error('No id_token to exchange — please reconnect in Settings');

  const res = await tokenRequest(call('oauth-openai.mintForm', idToken));
  // The common cause is a ChatGPT plan without API platform access.
  if (!res.ok) throw new Error(call('oauth-openai.mintError', await bodyText(res), res.status));

  const { access_token: key } = await res.json();
  if (!key) throw new Error('OpenAI returned no API key from the token exchange');
  return key;
}

/** Poll storage until background.js finishes the callback exchange + key mint. */
export async function waitForOpenAIOAuthResult({ timeoutMs = 300_000, intervalMs = 500 } = {}) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const s = await chrome.storage.local.get([OPENAI_API_KEY_NAME, OPENAI_OAUTH_ERROR_KEY]);
    if (s[OPENAI_API_KEY_NAME]) return { key: s[OPENAI_API_KEY_NAME] };
    if (s[OPENAI_OAUTH_ERROR_KEY]) return { error: s[OPENAI_OAUTH_ERROR_KEY] };
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  return { error: 'Timed out — finish signing in and try Connect again' };
}
