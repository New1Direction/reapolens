// The Settings page as pages.mjs plays it: saved settings, model lists the providers return,
// and the clicks.
import { rng } from './gen.mjs';

/** Runs in the page: what the providers' servers answer. */
const web = url => {
  const text = { input_modalities: ['text', 'image'], output_modalities: ['text'] };
  const free = { pricing: { prompt: '0', completion: '0' }, supported_parameters: ['response_format'] };
  if (/generativelanguage/.test(url)) return { models: [
    { name: 'models/gemini-2.5-flash', displayName: 'Gemini 2.5 Flash', supportedGenerationMethods: ['generateContent'] },
    { name: 'models/embed-1', displayName: 'Embed', supportedGenerationMethods: ['embedContent'] },
    { name: 'models/gemini-9 <x>', displayName: ' models/Nine & "more" ', supportedGenerationMethods: ['generateContent', 'countTokens'] },
    { name: 'models/gemini-2.5-flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/no-methods' }, null,
  ] };
  if (/nousresearch/.test(url)) return { data: [
    { id: 'stepfun/step-3.7-flash', name: 'Step 3.7 Flash', architecture: text }, { id: 'painter', architecture: { output_modalities: ['image'] } },
    { id: 'hermes-new', canonical_slug: 'hermes-old', aliases: ['models/hermes-alias', '', null, 7] }, { id: ' spaced ', architecture: { input_modalities: ['audio'] } }, { id: 'plain' }, { name: 'named only' }, {},
  ] };
  if (/openrouter.ai\/api\/v1\/models/.test(url)) return { data: [
    { id: 'a/paid', name: 'Paid', architecture: text, pricing: { prompt: '0.1', completion: '0' }, supported_parameters: ['response_format'] },
    { id: 'b/free:free', name: 'B <free>', architecture: text, ...free }, { id: 'z-ai/glm-5.3:free', name: 'GLM', canonical_slug: 'z-ai/glm-5.3', architecture: text, ...free },
    { id: 'openrouter/free', architecture: text, ...free }, { id: 'c/no-json', architecture: text, ...free, supported_parameters: [] },
  ] };
  if (/auth\/keys/.test(url)) return globalThis.__noKey ? {} : { key: 'or-new' };
  if (/x\.ai.*device/.test(url)) return { device_code: 'dc', user_code: globalThis.__code ?? 'AB-CD', verification_uri: 'https://accounts.x.ai/device', verification_uri_complete: 'https://accounts.x.ai/device?c=1', expires_in: 605, interval: 5 };
  return null;
};

function data(s, now) {
  const r = rng(4711 * (s + 1));
  const some = (chance, value) => (r.int(0, 99) < chance ? value : undefined);
  const local = {
    autoSave: r.pick([undefined, true, false]), aiGapMs: r.pick([undefined, 0, 250, 5000, 'x']), sktpgEnabled: r.pick([undefined, false]), mascotEnabled: r.pick([undefined, false]),
    animateIcon: r.pick([undefined, false]), repoingStrip: r.pick([undefined, false]), repoingLaunchLink: r.pick([undefined, true]), tone: r.pick([undefined, 'plain', 'nope']), theme: r.pick([undefined, 'dark', 'light', 'nope']),
    anthropicKey: some(40, 'sk-a'), anthropicModel: r.pick([undefined, 'claude-sonnet-4-6', 'gone']), googleKey: some(70, 'g&k y'), googleModel: r.pick([undefined, 'gemini-2.5-flash', 'gemini-9 <x>', 'my-own']),
    openrouterKey: some(50, 'or'), openrouterModel: r.pick([undefined, 'z-ai/glm-5.3', 'z-ai/glm-5.2:free', 'a/paid', 'b/free:free', 'my/own']), xaiKey: some(40, 'x'), xaiRefresh: some(30, 'xr'), xaiCredentials: r.pick([undefined, null, { refresh_token: 'r' }]),
    xaiModel: r.pick([undefined, 'grok-4.3', 'grok-build-0.1', 'gone']), nousKey: some(40, 'n'), nousModel: r.pick([undefined, 'Step-3.7-Flash', 'hermes-alias', 'hermes-old', 'mine <x>']),
    openaiKey: some(40, 'o'), groqKey: some(50, 'gr'), groqModel: r.pick([undefined, 'custom-one', 'llama-3.1-8b-instant']), ollamaEnabled: some(50, true), customBaseUrl: some(60, 'https://ai.example.com/v1'), customProtocol: r.pick([undefined, 'anthropic']),
    azureBaseUrl: some(40, 'https://me.openai.azure.com'), azureKey: some(50, 'az'), deepseekBaseUrl: some(40, 'https://proxy.example.com/v1'),
    partRouting: r.pick([undefined, {}, { core: 'nous:Step-3.7-Flash', deep: 'google:gemini-2.5-flash', eli5: 'groq:llama-3.3-70b-versatile', health: 'nobody', diagrams: 'openrouter:gone' }]),
    ...Object.fromEntries(['acme/api', 'left-pad', 'x/<b>'].slice(0, r.int(0, 3)).map((repoId, i) => {
      const cachedAt = r.pick([now - i * 864e5, undefined]);
      return [`rlcache:${i ? 'npm' : 'github'}:${repoId}`, { repoId, platform: i ? 'npm' : 'github', cachedAt, saved_at: new Date(now).toISOString() }];
    })),
  };
  return { local: Object.fromEntries(Object.entries(local).filter(([, v]) => v !== undefined)) };
}

const click = id => `$('${id}').dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))`;
const file = text => [`const t = new DataTransfer(); t.items.add(new File([${JSON.stringify(text)}], 'a.json')); $('#settingsFile').files = t.files; $('#settingsFile').dispatchEvent(new Event('change', { bubbles: true }))`, 120];
const cards = "$$('#compat-providers .svc-card')";


export const settingsPage = {
  url: () => 'options.html',
  data,
  web,
  settle: 300,
  // Sign in with Claude is left out on purpose, and the ChatGPT note says what our route needs.
  skip: ['#panel-anthropic', '#cc-panel-openai .token-instruction'],
  // The port marks a card's fields for its own wiring.
  port: [`for (const el of document.querySelectorAll('[data-in], [data-act]')) { el.removeAttribute('data-in'); el.removeAttribute('data-act'); }`],
  scenes: [
    { name: 'switches', steps: [
      ...['#sktpgEnabled', '#mascotEnabled', '#animateIcon', '#repoingStrip', '#repoingLaunchLink', '#repoingStrip', '#autoSave', '#save', '#replayOnboardingBtn', '#open-library-link'].map(click),
      `type('#aiGap', '0')`, `type('#aiGap', '1500')`, `$$('.theme-chip')[2].click()`, `$$('.tone-chip')[1].click()`,
    ] },
    { name: 'history', steps: [`type('#historySearch', 'ACME')`, `type('#historySearch', 'nothing')`, `type('#historySearch', '')`, `$('.hist-open')?.click()`, `$('.hist-del')?.click()`] },
    { name: 'models', steps: [
      `pick('#googleModel', '__custom__')`, `$('#googleModelCustom').value = ' models/g-1 '; $('#save-google-model').click()`, `pick('#googleModel', $('#googleModel').options[0].value)`,
      `pick('#openrouterModel', '__custom__')`, `$('#openrouterModelCustom').value = 'z-ai/glm-5.3'; $('#save-openrouter-model').click()`, `pick('#openrouterModel', $('#openrouterModel').options[0].value)`,
      `pick('#nousModel', '__custom__')`, `$('#nousModelCustom').value = ' step-3.7-flash '; $('#save-nous-model').click()`, `pick('#nousModel', $('#nousModel').options[1].value)`,
      `pick('#anthropicModel', $('#anthropicModel').options[1].value)`, `pick('#xaiModel', $('#xaiModel').options[0].value)`,
      `const m = $('#part-models select'); m.selectedIndex = 3; m.dispatchEvent(new Event('change'))`, `const m = $('#part-models select'); m.selectedIndex = 0; m.dispatchEvent(new Event('change'))`,
      `const m = $$('#part-models select')[2]; m.selectedIndex = m.options.length - 1; m.dispatchEvent(new Event('change'))`,
    ] },
    { name: 'keys', steps: [
      ...['google', 'nous'].flatMap(p => [click(`#btn-${p}`), click(`#btn-${p}`), `$('#${p}Key').value = ' new-${p} '; $('#save-${p}').click()`, [click(`#btn-${p}`), 120]]),
      click('#btn-anthropic'), `$('#anthropicApiKey').value = 'sk-new'; $('#save-anthropic').click()`, click('#btn-anthropic'), click('#link-anthropic'),
      click('#toggle-xai'), `$('#xaiKey').value = 'xk'; $('#save-xai').click()`, click('#btn-xai'), click('#link-xai'), click('#link-aistudio'), click('#link-nous'), click('#link-nous-models'),
    ] },
    { name: 'sign in', data: d => { delete d.local.openrouterKey; delete d.local.xaiKey; delete d.local.xaiRefresh; }, steps: [
      [`globalThis.__signIn = 'error=denied&error_description=Not%20today'; $('#btn-openrouter').click()`, 120], [`globalThis.__signIn = 'x=1'; $('#btn-openrouter').click()`, 120],
      [`globalThis.__signIn = 'code=abc'; globalThis.__noKey = true; $('#btn-openrouter').click()`, 120], [`globalThis.__noKey = false; $('#btn-openrouter').click()`, 120], click('#btn-openrouter'),
      [`$('#btn-xai').click()`, 120], click('#xai-copy-code'), click('#xai-verify-link'),
    ] },
    { name: 'provider cards', steps: [
      ...Array.from({ length: 24 }, (_, i) => `${cards}[${i}]?.querySelector('.svc-row .svc-btn').click()`),
      ...Array.from({ length: 24 }, (_, i) => `const c = ${cards}[${i}]; if (c) { const k = c.querySelector('.token-row input'); if (k) { k.value = ' key-${i} '; c.querySelector('.token-row button').click(); } }`),
    ] },
    { name: 'endpoints', steps: [
      ...['https://ai.example.com/v1', 'http://10.0.0.5/v1', 'https://denied.example.com', 'not a url', ''].flatMap(u => [
        [`const c = $('#cc-card-custom'); c.querySelectorAll('.token-panel input[type=text]')[0].value = '${u}'; c.querySelector('.token-row button').click()`, 100],
        [`const c = $('#cc-card-azure'); c.querySelectorAll('.token-panel input[type=text]')[0].value = '${u}'; c.querySelector('.token-row button').click()`, 100],
        [`const c = $('#cc-card-groq .cc-adv'); c.querySelector('input').value = '${u}'; c.querySelector('button').click()`, 100],
      ]),
    ] },
    { name: 'provider models and tests', steps: [
      `const m = $('#cc-card-groq select'); m.value = '__custom__'; m.dispatchEvent(new Event('change'))`, `const i = $('#cc-card-groq .model-row input'); i.value = ' own '; i.dispatchEvent(new Event('change'))`, `const m = $('#cc-card-groq select'); m.selectedIndex = 0; m.dispatchEvent(new Event('change'))`,
      ...['openai', 'groq', 'ollama'].flatMap(p => [0, 1].map(i => `$$('#cc-card-${p} .cc-tests .cc-test-btn')[${i}].click()`)),
    ] },
    { name: 'backup', steps: [
      [click('#settingsExportBtn'), 100], file('nope'), file('{"app":"x"}'), file('{"app":"repolens","kind":"settings","version":1,"settings":{"theme":"light","openaiKey":"no"}}'),
    ] },
    { name: 'veles', steps: [
      [`$('#importUrl').value = 'http://localhost:1234/'; $('#importBtn').click()`, 150], [`$('#importUrl').value = 'https://denied.example.com'; $('#importBtn').click()`, 100], [`$('#importUrl').value = 'ftp://x'; $('#importBtn').click()`, 100],
    ] },
  ],
  fixed: [
    { name: 'text from xAI is shown as text, not run as HTML', data: d => { d.local = {}; }, steps: [[`globalThis.__code = '<img src=x>'; $('#btn-xai').click()`, 120]],
      see: "return [document.querySelectorAll('#panel-xai-device img').length, document.querySelector('#panel-xai-device code').textContent]", want: [0, '<img src=x>'] },
  ],
};
