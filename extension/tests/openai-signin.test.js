// "Sign in with ChatGPT" keeps RepoLens v3.0.0's route: the sign-in is exchanged for an ordinary
// OpenAI API key, and scans use api.openai.com. RepoLens 3.3.0 calls ChatGPT's own backend with
// the plan's token instead, which this port leaves out (docs/FULL-PARITY.md, "Intentional
// differences"), so the replay against 3.3.0 can't cover it.
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const on = {};
const event = (name) => ({ addListener: (fn) => (on[name] ??= []).push(fn) });
const area = () => {
  let data = {};
  return {
    all: () => data,
    reset: (d) => (data = structuredClone(d)),
    get: async (k) =>
      k == null
        ? data
        : Object.fromEntries(
            [k]
              .flat()
              .filter((x) => x in data)
              .map((x) => [x, data[x]])
          ),
    set: async (o) => void Object.assign(data, structuredClone(o)),
    remove: async (k) => [k].flat().forEach((x) => delete data[x]),
  };
};
const [local, session] = [area(), area()];
const closed = [];
vi.stubGlobal('chrome', {
  storage: { local, session },
  runtime: {
    getURL: (p) => p,
    onInstalled: event('installed'),
    onMessage: event('message'),
    onConnect: event('connect'),
  },
  notifications: { create() {}, clear() {}, onClicked: event('notification') },
  tabs: {
    query: async () => [],
    create: async () => {},
    remove: async (id) => closed.push(id),
    onUpdated: event('updated'),
  },
  windows: { update: async () => {} },
  contextMenus: { removeAll: (fn) => fn(), create() {}, onClicked: event('menu') },
  alarms: { create() {}, onAlarm: event('alarm') },
  action: { setIcon: async () => {}, onClicked: event('action') },
  webNavigation: { onBeforeNavigate: event('navigate') },
});

let sent, replies;
const json = (status, body) => new Response(JSON.stringify(body), { status });
vi.stubGlobal('fetch', async (url, o = {}) => {
  const body = o.body instanceof URLSearchParams ? Object.fromEntries(o.body) : JSON.parse(o.body);
  sent.push({ url: String(url), auth: o.headers?.Authorization, body });
  if (/\/oauth\/token$/.test(url)) {
    if (replies.token) return replies.token(body);
    if (body.requested_token === 'openai-api-key') return json(200, { access_token: `sk-${sent.length}` });
    return json(200, { access_token: 'plan-token', refresh_token: 'rt2', id_token: 'idt', expires_in: 3600 });
  }
  return (replies.chat?.shift() ?? (() => json(200, { choices: [{ message: { content: 'READY' } }] })))();
});
await import('../src/background.js');

let code = 0;
const land = (query) => {
  const url = `http://localhost:1455/auth/callback?${query}`;
  on.updated.forEach((fn) => fn(4, { url }));
};
const done = (check) => vi.waitFor(check, { timeout: 2000 });
const test = () =>
  new Promise((reply) =>
    on.message.forEach((fn) => fn({ type: 'TEST_PROVIDER', provider: 'openai' }, {}, reply))
  );

beforeEach(() => {
  [sent, replies] = [[], {}];
  closed.length = 0;
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  local.reset({ repolens_openai_oauth_verifier: 'ver', repolens_openai_oauth_state: 'st' });
});

describe('signing in with ChatGPT', () => {
  it('ends with an API key, closes the tab and clears the flow markers', async () => {
    land(`code=c${++code}&state=st`);
    await done(() => expect(local.all().openaiKey).toBe('sk-2'));
    await done(() => expect(closed).toEqual([4]));
    expect(sent.map((s) => s.body.grant_type)).toEqual([
      'authorization_code',
      'urn:ietf:params:oauth:grant-type:token-exchange',
    ]);
    expect(sent[0].body).toMatchObject({ code: `c${code}`, code_verifier: 'ver' });
    expect(local.all()).not.toHaveProperty('repolens_openai_oauth_verifier');
    expect(local.all()).not.toHaveProperty('repolens_openai_oauth_state');
  });

  // Any page can open the callback address, and an app someone is building may use the same one.
  it('ignores a reply to somebody else’s sign-in, and still finishes its own', async () => {
    await local.set({ openaiKey: 'sk-mine' });
    const before = structuredClone(local.all());
    for (const q of [
      'code=x&state=other',
      'code=x',
      'error=denied',
      'error=denied&state=other',
      'state=other',
      '',
    ])
      land(q);
    await new Promise((r) => setTimeout(r, 50));
    expect([closed, sent, local.all()]).toEqual([[], [], before]);
    land(`code=c${++code}&state=st`);
    await done(() => expect(closed).toEqual([4]));
    expect(local.all().openaiKey).toBe('sk-2');
  });

  it('leaves a tab on the callback address alone when no sign-in is running', async () => {
    local.reset({ openaiKey: 'sk-mine' });
    for (const q of ['code=x&state=undefined', 'code=x&state=', 'error=denied&state=st']) land(q);
    await new Promise((r) => setTimeout(r, 50));
    expect([closed, sent, local.all()]).toEqual([[], [], { openaiKey: 'sk-mine' }]);
  });

  it('says what went wrong when its own sign-in is refused', async () => {
    land('error=denied&error_description=No+thanks&state=st');
    await done(() => expect(closed).toEqual([4]));
    expect(sent).toEqual([]);
    expect(Object.values(local.all()).join()).toMatch(/No thanks/);
  });

  it('leaves nothing half connected when the account cannot get a key', async () => {
    replies.token = (body) =>
      body.requested_token
        ? json(400, { error: { message: 'no API access' } })
        : json(200, { access_token: 'p', refresh_token: 'r', id_token: 'i' });
    land(`code=c${++code}&state=st`);
    await done(() => expect(closed).toEqual([4]));
    expect(local.all().openaiKey).toBeUndefined();
    expect(JSON.stringify(local.all())).not.toMatch(/refresh_token/);
    expect(Object.values(local.all()).join()).toMatch(/no API access/);
  });
});

describe('using the sign-in', () => {
  const signedIn = {
    openaiOauthCredentials: {
      access_token: 'plan-token',
      refresh_token: 'rt',
      id_token: 'i',
      expires_at: 9e15,
    },
  };

  it('calls api.openai.com with the key, never ChatGPT with the plan token', async () => {
    local.reset({ ...signedIn, openaiKey: 'sk-old' });
    expect((await test()).ok).toBe(true);
    expect(sent.map((s) => [s.url, s.auth])).toEqual([
      ['https://api.openai.com/v1/chat/completions', 'Bearer sk-old'],
    ]);
  });

  it('gets a fresh key once when the old one is refused', async () => {
    local.reset({ ...signedIn, openaiKey: 'sk-old' });
    replies.chat = [() => json(401, {})];
    expect((await test()).ok).toBe(true);
    const calls = sent.filter((s) => /chat\/completions/.test(s.url));
    expect(calls).toHaveLength(2);
    expect(calls[1].auth).toBe(`Bearer ${local.all().openaiKey}`);
    expect(local.all().openaiKey).not.toBe('sk-old');
    expect(sent.some((s) => /chatgpt\.com/.test(s.url))).toBe(false);
  });
});
