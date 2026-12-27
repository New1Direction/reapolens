// The service worker: runs scans and lenses, talks to the AI providers and answers the pages.
// What to send, how to read replies and what goes into the graph is decided in Blood
// (core/background.blood, core/ai.blood); listeners, storage, tabs and fetches are here.
import { call } from './core/bridge.js';
import { detectPlatform } from './url-detector.js';
import { fetchRepoData, fetchMaintenanceSignals } from './fetcher.js';
import { buildPrompt } from './prompt.js';
import { parseClaudeResponse } from './parser.js';
import {
  saveAnalysis,
  searchLibrary,
  upsertNode,
  addEdge,
  scrollLibrary,
  scrollPoints,
  saveRepo,
  setConcepts,
} from './store.js';
import { buildAttemptPlan } from './routing.js';
import {
  compatModelFor,
  compatStorageKeys,
  embeddingsBody,
  parseEmbeddings,
  pickEmbeddingsProvider,
} from './providers.js';
import { withRetry } from './retry.js';
import { WAITING_URL, parseWaitingPage, feesFor, isFresh, isRepoName } from './repoing.js';
import { categorizeError, rankErrors } from './errors.js';
import { estimateTokens } from './estimate.js';
import { buildTagPrompt, parseTags } from './tag-prompt.js';
import { combineCandidates } from './combinator.js';
import { buildCombinatorPrompt, parseCombinator } from './combinator-prompt.js';
import { refreshXaiToken } from './oauth-xai.js';
import {
  OPENAI_OAUTH_ERROR_KEY,
  OPENAI_OAUTH_STATE_KEY,
  OPENAI_OAUTH_VERIFIER_KEY,
  OPENAI_CREDENTIALS_KEY,
  clearOpenAICredentials,
  exchangeOpenAICode,
  mintOpenAIApiKey,
  openAIOAuthCallback,
  refreshOpenAIToken,
} from './oauth-openai.js';
import {
  fetchSource,
  buildAtomsPrompt,
  parseAtoms,
  buildLineagePrompt,
  parseLineage,
  buildFeynmanPrompt,
  parseFeynman,
} from './deepdive.js';
import { scanRepo } from './runner.js';
import { buildSystemsPrompt, parseSystems, isFramework } from './systems.js';
import { buildIdeatePrompt, parseIdeate, isIdeateFramework } from './ideate.js';
import { buildHeuristicsPrompt, parseHeuristics, isHeuristicFramework } from './heuristics.js';
import { withTone } from './tone.js';
import { buildSktpgPrompt, parseSktpg } from './sktpg.js';
import { buildDocsQualityPrompt, parseDocsQuality } from './docs-quality.js';
import { buildVersusPrompt, parseVersus } from './versus.js';
import { buildAskPrompt, parseAskAnswer, buildFilterPrompt, parseFilterResult } from './ask-library.js';
import { buildMaintenancePrompt, parseMaintenance } from './maintenance.js';
import { buildSynergiesPrompt, parseSynergies } from './synergies.js';
import { cacheAnalysis, getCached, listCached } from './cache.js';
import { emptyLens, withRun, setActive } from './lens-runs.js';
import { diffAnalyses } from './diff-analysis.js';
import { buildFitsStackPrompt, parseFitsStack } from './fits-stack.js';
import { buildStackPrompt, parseStack } from './stack-prompt.js';
import { buildAskRepoPrompt, parseAskRepoAnswer } from './ask-repo.js';
import { buildComparePrompt, parseCompareResult } from './compare-repos.js';
import { startScanAnim, stopScanAnim } from './icon-anim.js';

// Notify when a scan completes — clicking the notification focuses the result tab.
chrome.notifications.onClicked.addListener(async (notifId) => {
  chrome.notifications.clear(notifId);
  let url = null;
  if (notifId.startsWith('rl_scan_')) url = notifId.slice('rl_scan_'.length);
  else if (notifId.startsWith('rl_batch_')) url = chrome.runtime.getURL('library.html');
  if (!url) return;

  const [existing] = await chrome.tabs.query({ url });
  if (existing) {
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
  } else {
    chrome.tabs.create({ url });
  }
});

// Best-effort semantic-graph writes: each plan upserts its nodes, then its deterministic
// (idempotent) edges. Errors are swallowed — building the graph must never block or fail a
// scan. Mirrors the existing "save error = skip" policy.
async function writeGraph(plans) {
  for (const { nodes, edges } of plans) {
    try {
      for (const { id, payload } of nodes) await upsertNode(id, payload);
      for (const edge of edges) await addEdge(edge);
    } catch {
      /* additive graph, write error = skip */
    }
  }
}

const SESSION_KEY_PREFIX = 'repolens_';
const newSessionKey = () => SESSION_KEY_PREFIX + crypto.randomUUID();
const outputTab = (sessionKey) => `output-tab.html?key=${sessionKey}`;

const readSession = async (key) => (await chrome.storage.session.get(key))[key] || {};
const writeSession = (key, value) => chrome.storage.session.set({ [key]: value });

/** Merges patches into one lens's slot of a session entry without clobbering the analysis. */
const slotWriter = (sessionKey, slot) => async (patch) => {
  const cur = await readSession(sessionKey);
  await writeSession(sessionKey, { ...cur, [slot]: { ...(cur[slot] || {}), ...patch } });
};

const DAY_MINUTES = 60 * 24;

// First run: open Settings so the user can connect a provider and see Getting Started.
chrome.runtime.onInstalled.addListener(({ reason }) => {
  if (reason === 'install') chrome.runtime.openOptionsPage();
  // Register "Scan with RepoLens" on link right-clicks — recreated on every install/update.
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'repolens-scan-link',
      title: 'Scan with RepoLens',
      contexts: ['link'],
    });
  });
  // Drift check alarm — fires once a day to count stale repos.
  chrome.alarms.create('repolens-drift', { delayInMinutes: 1, periodInMinutes: DAY_MINUTES });
});

// Count repos not scanned in 14+ days and write a summary for the library banner.
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== 'repolens-drift') return;
  try {
    const points = await scrollPoints({ limit: 2000 });
    const staleCount = call(
      'background.staleCount',
      points.map((p) => p.payload?.saved_at),
      Date.now()
    );
    await chrome.storage.local.set({ repolens_drift: { staleCount, checkedAt: new Date().toISOString() } });
  } catch {
    /* offline or IDB unavailable */
  }
});

// Every provider credential + model-selector key, read together wherever an AI
// call is made. Single source of truth — add a provider here and every scan path
// picks it up.
const PROVIDER_KEYS = [
  'anthropicKey',
  'anthropicModel',
  'googleKey',
  'googleModel',
  'openrouterKey',
  'openrouterModel',
  'xaiKey',
  'xaiRefresh',
  'xaiModel',
  'nousKey',
  'nousModel',
  ...compatStorageKeys(), // registry providers' key / model / endpoint / enabled / proto slots
  OPENAI_CREDENTIALS_KEY, // ChatGPT-login OAuth record (drives re-mint on 401)
  'partRouting', // per-part model routing map (loaded alongside provider keys)
];
const loadKeys = (...more) => chrome.storage.local.get([...PROVIDER_KEYS, 'tone', ...more]);

/** The session entry of a scan that has just been asked for. */
const scanState = (detected, says) => call('background.scanState', detected, says, Date.now());
const NO_PROVIDER = {
  loading: false,
  error: 'No AI provider configured — open Settings to add a key.',
  errorKind: 'none',
};

// Scan a link right-clicked anywhere — detect platform from the href, open output tab.
chrome.contextMenus.onClicked.addListener(async (info) => {
  if (info.menuItemId !== 'repolens-scan-link') return;
  const url = info.linkUrl || '';
  const detected = detectPlatform(url);
  const sessionKey = newSessionKey();
  await writeSession(
    sessionKey,
    detected
      ? scanState(detected, 'Checking scan setup…')
      : { loading: false, error: `Not a supported repo URL: ${url}` }
  );
  chrome.tabs.create({ url: chrome.runtime.getURL(outputTab(sessionKey)) });
  if (!detected) return;

  if (!call('background.hasProvider', await loadKeys())) {
    await writeSession(sessionKey, NO_PROVIDER);
    return;
  }
  await writeSession(sessionKey, scanState(detected, 'Starting fresh scan…'));
  runAnalysis(sessionKey, detected);
});

// ─── Listen for content script + output-tab signals ──────────────────────────

// Output tabs keep this port warm while a scan is loading. MV3 service workers can
// otherwise be suspended during a long provider call, leaving the session entry in
// `{ loading: true }` forever. A tiny ping every few seconds resets the idle timer.
chrome.runtime.onConnect.addListener((port) => {
  if (port.name !== 'repolens-scan-keepalive') return;
  port.onMessage.addListener(() => {
    /* ping only */
  });
});

// ─── repo.ing builder fees strip ─────────────────────────────────────────────
// One public page lists every repo with builder fees waiting. Fetch it at most every
// 10 minutes, without cookies, and match the repo locally: repo.ing never learns which
// repo you are looking at.
const REPOING_CACHE_KEY = 'repoingWaiting';
let repoingInFlight = null;

async function repoingWaitingTable() {
  const { [REPOING_CACHE_KEY]: cached } = await chrome.storage.session.get(REPOING_CACHE_KEY);
  if (isFresh(cached)) return cached.table;
  if (!repoingInFlight) {
    repoingInFlight = (async () => {
      const res = await fetch(WAITING_URL, {
        credentials: 'omit',
        redirect: 'error',
        headers: { accept: 'text/html' },
      });
      if (!res.ok) throw new Error(`repo.ing ${res.status}`);
      const table = parseWaitingPage(await res.text());
      await chrome.storage.session.set({ [REPOING_CACHE_KEY]: { fetchedAt: Date.now(), table } });
      return table;
    })().finally(() => {
      repoingInFlight = null;
    });
  }
  try {
    return await repoingInFlight;
  } catch (err) {
    if (cached?.table) return cached.table; // stale beats nothing
    throw err;
  }
}

/** Whether a repo has repo.ing builder fees waiting, asked by the GitHub content script. */
async function repoingFees(repo) {
  const { repoingStrip, repoingLaunchLink } = await chrome.storage.local.get([
    'repoingStrip',
    'repoingLaunchLink',
  ]);
  if (repoingStrip === false) return { ok: true, off: true };
  const table = await repoingWaitingTable();
  return { ok: true, fees: feesFor(table, repo), launchLink: repoingLaunchLink === true };
}

function isGitHubPage(sender) {
  try {
    return new URL(sender.url || sender.tab?.url || '').origin === 'https://github.com';
  } catch {
    return false; // not a URL
  }
}

/** Lenses the output tab runs on its repo: message type → run(sessionKey, detected, msg). */
const LENSES = {
  // Multi-stage source analysis into the same key.
  DEEP_DIVE: runDeepDive,
  // Directional-intelligence skill — one-tap, one run.
  SKTPG: runSktpg,
  // On-demand README + file-tree scan.
  DOCS_QUALITY: runDocsQuality,
  // Complementary repos grounded in the library.
  SYNERGIES: runSynergies,
  COMBINATOR: (key, detected, msg) =>
    runCombinator(key, detected, { mode: msg.mode || 'repo', wildness: Number(msg.wildness) || 0 }),
  // Commit recency, bus factor, CI, open issues.
  MAINTENANCE: runMaintenance,
  // Library-grounded "does this slot in, conflict, or shift the paradigm?"
  FITS_STACK: runFitsStack,
};

/** Questions the pages ask and wait on: message type → [is it complete?, answer(msg)]. */
const QUESTIONS = {
  // Quick Ask — grounded Q&A for a single cached repo (no session key needed).
  ASK_CACHED: [
    (m) => m.question && m.analysis?.repoId,
    ask(
      (m) => buildAskRepoPrompt(m.question, m.analysis),
      'Not enough context.',
      (text) => ({ answer: parseAskRepoAnswer(text) })
    ),
  ],
  // AI-powered head-to-head comparison of two cached repos.
  COMPARE_REPOS: [
    (m) => m.a?.repoId && m.b?.repoId,
    ask(
      (m) => buildComparePrompt(m.a, m.b),
      'Not enough context to compare.',
      (text) => {
        const result = parseCompareResult(text);
        if (!result) throw new Error('Could not parse comparison result.');
        return { result };
      }
    ),
  ],
  // Natural-language library filter — ranks matching repo IDs for a query.
  FILTER_LIBRARY: [
    (m) => m.question && Array.isArray(m.docs),
    ask(
      (m) => buildFilterPrompt(m.question, m.docs),
      'No question or context provided.',
      (text) => ({ ids: parseFilterResult(text) })
    ),
  ],
  // Ask Across My Library — grounded Q&A over the user's saved analyses.
  ASK_LIBRARY: [
    (m) => m.question && Array.isArray(m.docs),
    ask(
      (m) => buildAskPrompt(m.question, m.docs),
      'No question or context provided.',
      (text) => ({ answer: parseAskAnswer(text) })
    ),
  ],
  // Provider self-test from Settings — connection + function check for a registry provider.
  TEST_PROVIDER: [
    (m) => m.provider,
    async (m) =>
      testProvider(
        m.provider,
        await chrome.storage.local.get([...compatStorageKeys(), OPENAI_CREDENTIALS_KEY])
      ),
  ],
};

function ask(prompt, noContext, answer) {
  return async (msg) => {
    try {
      const keys = await loadKeys();
      const text = prompt(msg);
      if (!text) return { ok: false, error: noContext };
      return { ok: true, ...answer(await callAI(keys, text, 'ask')) };
    } catch (e) {
      return { ok: false, error: e?.message || String(e) };
    }
  };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  const { type, sessionKey } = msg;
  const detected = { platform: msg.platform, repoId: msg.repoId };
  const onRepo = sessionKey && msg.platform && msg.repoId;
  const start = (job) => {
    sendResponse({ ok: true });
    job();
    return true;
  }; // fire and forget; the tab polls the session

  if (type === 'REPOING_FEES') {
    if (!isGitHubPage(sender) || !isRepoName(msg.repo)) {
      sendResponse({ ok: false });
      return;
    }
    repoingFees(msg.repo).then(sendResponse, () => sendResponse({ ok: false }));
    return true; // async sendResponse
  }

  if (type === 'REPO_PAGE' && sender.tab?.id) {
    chrome.action.setIcon({
      tabId: sender.tab.id,
      path: { 16: 'icons/icon16.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
    });
    return;
  }

  // Retry from the output tab — re-run analysis for the same repo into the same session key.
  if (type === 'RERUN' && onRepo) {
    writeSession(sessionKey, scanState(detected, 'Restarting fresh scan…'))
      .then(() => start(() => runAnalysis(sessionKey, detected, sender.tab?.id)))
      .catch((err) => sendResponse({ ok: false, error: err?.message || 'Could not start the scan' }));
    return true; // keep the message channel open for the async sendResponse
  }

  if (onRepo && Object.hasOwn(LENSES, type)) return start(() => LENSES[type](sessionKey, detected, msg));

  // Framework lenses — accept one or many frameworks; run sequentially.
  if (onRepo && Object.hasOwn(FRAMEWORK_LENSES, type) && Array.isArray(msg.frameworks)) {
    const lens = FRAMEWORK_LENSES[type];
    const frameworks = msg.frameworks.filter(lens.known);
    return frameworks.length
      ? start(() => runFrameworkLens(sessionKey, detected, frameworks, lens))
      : undefined;
  }

  // Head-to-head of the scanned repo vs a competitor.
  if (type === 'VERSUS' && onRepo && msg.competitor)
    return start(() => runVersus(sessionKey, detected, msg.competitor));

  // Pin a generated combo as a first-class IDEA node + COMBINES edges.
  if (type === 'PIN_IDEA' && sessionKey && Array.isArray(msg.idea?.sources)) {
    return start(() =>
      writeGraph([call('background.ideaPlan', { ...msg.idea, createdIso: new Date().toISOString() })])
    );
  }

  if (type === 'TAG_LIBRARY' && sessionKey) return start(() => runTagLibrary(sessionKey));

  // Batch Scan — queue multiple repo URLs for sequential analysis.
  if (type === 'BATCH_SCAN' && sessionKey && Array.isArray(msg.urls) && msg.urls.length) {
    return start(() => runBatchScan(sessionKey, msg.urls));
  }

  // Tech-Stack Builder — multi-repo wiring diagram from the library.
  if (type === 'STACK_BUILD' && sessionKey && Array.isArray(msg.repoIds) && msg.repoIds.length >= 2) {
    return start(() => runStackBuild(sessionKey, msg.repoIds));
  }

  // Ask This Repo — grounded Q&A over the current analysis in session storage.
  if (type === 'ASK_REPO' && sessionKey && msg.question)
    return start(() => runAskRepo(sessionKey, msg.question));

  if (Object.hasOwn(QUESTIONS, type)) {
    const [complete, answer] = QUESTIONS[type];
    if (!complete(msg)) return;
    answer(msg).then(sendResponse);
    return true; // async sendResponse
  }
});

/** Answers a question about the open repo. The tab keeps up to 5 Q&A pairs in askRepo.history
 *  and the question being answered in askRepo.pending. */
async function runAskRepo(sessionKey, question) {
  const setAsk = slotWriter(sessionKey, 'askRepo');
  const failed = (error, history) => setAsk({ pending: { status: 'error', question, error }, history });
  try {
    const keys = await loadKeys();
    const cur = await readSession(sessionKey);
    const savedKey = `repolens_ask_${cur.repoId}`;
    // Seed session history from local storage if this is the first question in the session
    let past = cur.askRepo?.history || [];
    if (!past.length && cur.repoId) {
      past = (await chrome.storage.local.get(savedKey).catch(() => ({})))[savedKey] || [];
    }
    const history = past.slice(-4); // keep last 4 completed pairs for AI context
    await setAsk({ pending: { status: 'thinking', question }, history });
    const prompt = buildAskRepoPrompt(question, cur, history);
    if (!prompt) {
      await failed('Not enough context — try re-scanning first.', history);
      return;
    }
    const answer = parseAskRepoAnswer(await callAI(keys, prompt, 'ask'));
    const updated = [...history, { question, answer }];
    await setAsk({ pending: null, history: updated });
    if (cur.repoId) chrome.storage.local.set({ [savedKey]: updated });
  } catch (e) {
    await failed(e?.message || 'Ask failed', (await readSession(sessionKey)).askRepo?.history || []);
  }
}

// tabs.onUpdated can report the same callback URL more than once, and the auth
// code is single-use — this de-dups so only the first event runs the exchange.
const _handledOAuthCodes = new Set();

// ─── OpenAI OAuth callback handling ("Sign in with ChatGPT", Codex CLI flow) ───
//
// The redirect lands on http://localhost:1455/auth/callback — the loopback server
// the CLI runs doesn't exist in a browser, so the navigation can't complete. The
// failed page still commits its URL, and the http://localhost/* host permission lets
// tabs.onUpdated see it (no `tabs`/`webNavigation` permission needed). We exchange its
// ?code=, then mint an API key so inference uses the standard OpenAI engine.

async function handleOpenAIOAuthCallback(rawUrl, tabId) {
  const callback = rawUrl && openAIOAuthCallback(rawUrl);
  if (!callback) return;

  const { code, state, error, error_description: errorDesc } = callback;

  // Any page can open this address, and so can an app you're developing. Only the reply to a
  // sign-in that RepoLens started knows its state; the rest is none of our business.
  const stored = await chrome.storage.local.get([OPENAI_OAUTH_VERIFIER_KEY, OPENAI_OAUTH_STATE_KEY]);
  const verifier = stored[OPENAI_OAUTH_VERIFIER_KEY];
  if (!verifier || !state || state !== stored[OPENAI_OAUTH_STATE_KEY]) return;

  // Drops the flow's markers and closes the sign-in tab, leaving `failure` for Settings to show.
  const finish = async (failure) => {
    if (failure) await chrome.storage.local.set({ [OPENAI_OAUTH_ERROR_KEY]: failure });
    await chrome.storage.local.remove([OPENAI_OAUTH_VERIFIER_KEY, OPENAI_OAUTH_STATE_KEY]).catch(() => {});
    if (tabId) chrome.tabs.remove(tabId).catch(() => {});
  };

  if (error) {
    const msg = errorDesc || error;
    console.warn('[RepoLens OAuth] OpenAI provider returned error:', msg);
    await finish(`ChatGPT sign-in error: ${msg}`);
    return;
  }

  if (!code) return; // an early loopback hit without the auth code — ignore

  if (_handledOAuthCodes.has(code)) return; // already being handled
  _handledOAuthCodes.add(code);

  let exchanged = false;
  try {
    const creds = await exchangeOpenAICode({
      code,
      state,
      verifier,
      storedState: stored[OPENAI_OAUTH_STATE_KEY],
    });
    exchanged = true;
    // Mint a usable API key so scans run through the ordinary OpenAI engine.
    const apiKey = await mintOpenAIApiKey(creds.id_token);
    await chrome.storage.local.set({ openaiKey: apiKey });
    await finish();
  } catch (err) {
    console.error('[RepoLens OAuth] OpenAI exchange error:', err.message);
    // A sign-in without a usable key would read as "connected", so drop it. A key that was
    // already there stays.
    if (exchanged) await chrome.storage.local.remove(OPENAI_CREDENTIALS_KEY).catch(() => {});
    await finish(err.message);
  }
}

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.url) {
    handleOpenAIOAuthCallback(changeInfo.url, tabId);
  }
});

// Main click handler
chrome.action.onClicked.addListener(async (tab) => {
  const detected = detectPlatform(tab.url);
  const sessionKey = newSessionKey();
  if (!detected) {
    await writeSession(sessionKey, {
      loading: false,
      error:
        'Not a supported page. Navigate to a GitHub, GitLab, npm, or PyPI repo page and click the icon there.',
    });
    chrome.tabs.create({ url: outputTab(sessionKey) });
    return;
  }

  // Always open feedback first. Cache/provider checks then race in the background,
  // so the first icon press feels consistent even when storage is warming up.
  await writeSession(sessionKey, scanState(detected));
  await chrome.tabs.create({ url: outputTab(sessionKey) });

  const [cached, keys] = await Promise.all([
    getCached(detected.platform, detected.repoId).catch(() => null),
    loadKeys(),
  ]);

  // Cache hit → swap the loading tab to the saved analysis instantly (no AI call, works offline).
  // The output tab offers a "Re-run fresh" affordance.
  if (cached) {
    await writeSession(sessionKey, { ...cached, cached: true, loading: false });
    return;
  }

  // Gate: at least one provider must be configured (runAnalysis reads the rest).
  if (!call('background.hasProvider', keys)) {
    await writeSession(sessionKey, { ...detected, ...NO_PROVIDER });
    chrome.runtime.openOptionsPage();
    return;
  }

  await writeSession(sessionKey, scanState(detected, 'Starting fresh scan…'));
  runAnalysis(sessionKey, detected, tab.id);
});

// Notifications are best-effort.
function notify(id, title, message) {
  try {
    chrome.notifications.create(id, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon128.png'),
      title,
      message,
      silent: true,
    });
  } catch {
    /* not worth failing a scan over */
  }
}

// ─── Batch Scan ──────────────────────────────────────────────────────────────
// Processes a list of URLs sequentially, writing progress to batchKey.
async function runBatchScan(batchKey, urls) {
  const items = call('background.batchItems', urls);

  const writeBatch = (done = false) =>
    writeSession(batchKey, { type: 'batch', total: items.length, items: items.map((i) => ({ ...i })), done });

  await writeBatch(false);

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.status === 'error') continue; // skip unrecognised URLs immediately

    item.status = 'scanning';
    await writeBatch(false);

    const subKey = newSessionKey();
    const detected = { platform: item.platform, repoId: item.repoId };
    try {
      await writeSession(subKey, scanState(detected, `Queued from batch (${i + 1}/${items.length})…`));
      runAnalysis(subKey, detected);

      // Poll until the sub-analysis finishes; the model alone may take 2 minutes
      const deadline = Date.now() + 150_000;
      while (Date.now() < deadline) {
        await sleep(600);
        const result = (await chrome.storage.session.get(subKey).catch(() => ({})))[subKey];
        if (result && !result.loading) {
          item.status = result.error ? 'error' : 'done';
          item.fit = result.fit?.level ?? null;
          item.error = result.error ?? null;
          item.repoId = result.repoId || item.repoId;
          await chrome.storage.session.remove(subKey).catch(() => {});
          break;
        }
      }
      if (item.status === 'scanning') Object.assign(item, { status: 'error', error: 'Timed out' });
    } catch (e) {
      Object.assign(item, { status: 'error', error: e?.message || 'Scan failed' });
    }

    await writeBatch(false);

    // Polite pause between scans to respect API rate limits
    if (i < items.length - 1) await sleep(1200);
  }

  await writeBatch(true);
  notify(
    `rl_batch_${batchKey}`,
    'RepoLens — Batch scan done',
    call(
      'background.batchSummary',
      items.map((i) => i.status)
    )
  );
}

/** The name of the provider a scan will try first, so the loading copy is accurate. */
function firstProvider(settings) {
  try {
    const [first] = buildAttemptPlan({ routing: settings.partRouting || {}, part: 'core', keys: settings });
    return first ? call('ai.label', first.provider) : '';
  } catch {
    return ''; // the tab falls back to a generic phrase
  }
}

async function touchSession(sessionKey) {
  const cur = await readSession(sessionKey);
  if (cur.loading) await writeSession(sessionKey, { ...cur, heartbeatAt: Date.now(), updatedAt: Date.now() });
}

// Fetch → AI → parse → store. Used by the initial click and by RERUN (retry).
async function runAnalysis(sessionKey, detected, tabId) {
  let heartbeat = null;
  try {
    // Load every provider credential + model + routing in one read; pass the whole
    // object to callAI so registry (compat) providers are reachable too — not just
    // the five first-class ones. Extra keys (autoSave/tone) are ignored downstream.
    // Inside the try, so a storage failure reaches the output tab instead of leaving
    // it spinning forever.
    const settings = await loadKeys('autoSave');
    const { autoSave = true, tone } = settings;

    // Tells the output tab that a long provider call is still alive.
    heartbeat = setInterval(() => touchSession(sessionKey).catch(() => {}), 8_000);

    startScanAnim(tabId); // fire-and-forget; no-ops without a tabId / when disabled / reduced motion
    // Snapshot the previous cached analysis for diff comparison (before it's overwritten).
    // Run it beside metadata fetch so retries/rescans do not pay a serial cache read.
    const prevCachedPromise = getCached(detected.platform, detected.repoId).catch(() => null);

    // Fetch metadata + README
    await writeSession(sessionKey, {
      loading: true,
      status: 'fetching',
      statusMsg: 'Fetching repo metadata…',
      ...detected,
    });
    const repoData = await fetchRepoData(detected.platform, detected.repoId);

    // Write quick snapshot so the output tab can render something while AI thinks.
    const { repoId, description, language, license, stars, languages } = repoData;
    const provider = firstProvider(settings);
    await writeSession(sessionKey, {
      loading: true,
      status: 'thinking',
      statusMsg: provider ? `Asking ${provider}…` : 'Analysing with AI…',
      quickData: { repoId, description, language, license, stars, languages },
      ...detected,
      provider,
    });

    // Call AI provider — tried in order: Nous > Gemini > OpenRouter > Grok > Anthropic,
    // then any connected compatible provider.
    const corePrompt = withTone(tone, buildPrompt(repoData));
    const analysis = parseClaudeResponse(await callAI(settings, corePrompt, 'core'));
    const fullData = {
      ...repoData,
      ...analysis,
      inputTokensEstimate: estimateTokens(corePrompt),
      loading: false,
      error: null,
      autoSave,
      saved: autoSave ? 'pending' : 'skipped',
    };

    // Attach diff against the previous scan (null on first scan — tab renders "Nothing to compare").
    const diff = diffAnalyses(await prevCachedPromise, fullData);
    await writeSession(sessionKey, { ...fullData, diff });
    cacheAnalysis(detected.platform, detected.repoId, fullData).catch(() => {}); // history/cache (no diff stored)

    if (autoSave) {
      const saveErr = await saveAnalysis(fullData).then(
        () => null,
        (err) => err
      );
      await writeSession(sessionKey, {
        ...fullData,
        diff,
        saved: !saveErr,
        saveError: saveErr ? saveErr.message || 'Could not save to your library' : null,
      });
      // Semantic graph: this repo + its named alternatives (only when the save worked).
      if (!saveErr) await writeGraph(call('background.alternativeLinks', { ...fullData, readme: undefined }));
    }

    // Scan-complete notification — fires after the tab is updated so clicking it
    // focuses the already-loaded result rather than triggering a fresh poll.
    const { title, message } = call('background.notification', { ...fullData, readme: undefined });
    notify(`rl_scan_${chrome.runtime.getURL(outputTab(sessionKey))}`, title, message);

    clearInterval(heartbeat);
    stopScanAnim(tabId); // success: reset to the static icon
  } catch (err) {
    clearInterval(heartbeat);
    stopScanAnim(tabId); // error: reset to the static icon
    // AI failures already carry a humanized message + kind; other failures (fetch,
    // parse) get classified here so the tab can still route the error CTA.
    const errorKind = err.kind || categorizeError(err).kind;
    await writeSession(sessionKey, { ...detected, loading: false, error: err.message, errorKind });
  }
}

/** What a lens prompt is told about the scanned repo: its id plus `fields` of the finished scan. */
const repoFacts = ({ repoId, platform }, cur, fields = { description: '', language: '' }) => ({
  repoId,
  platform,
  ...Object.fromEntries(Object.entries(fields).map(([k, none]) => [k, cur[k] || none])),
});

// ─── Deep Dive: multi-stage source analysis (on-demand from the output tab) ───
async function runDeepDive(sessionKey, detected) {
  const keys = await loadKeys('runnerUrl');
  const setDeep = slotWriter(sessionKey, 'deepDive');
  const think = async (prompt) => callAI(keys, withTone(keys.tone, prompt), 'deepdive');

  try {
    const repoData = repoFacts(detected, await readSession(sessionKey));

    await setDeep({ status: 'fetching', error: null });
    const source = await fetchSource(detected.platform, detected.repoId);
    // Deeper scan: measured facts from the runner when reachable (best-effort → null).
    const facts = await scanRepo(keys.runnerUrl, detected.platform, detected.repoId);

    await setDeep({ status: 'atoms', degraded: !!source.degraded, facts });
    const { atoms } = parseAtoms(await think(buildAtomsPrompt(repoData, source, facts)));
    await setDeep({ atoms });

    await setDeep({ status: 'lineage' });
    const lineage = parseLineage(await think(buildLineagePrompt(atoms)));
    await setDeep({ lineage });

    await setDeep({ status: 'feynman' });
    const feynman = parseFeynman(await think(buildFeynmanPrompt(repoData, atoms, lineage)));
    await setDeep({ feynman });

    // Knowledge-Graph substrate: persist atoms, with embeddings when the configured
    // provider supports them (else vectors stay null → lexical matching). Best-effort.
    try {
      const emb = await callEmbeddings(
        keys,
        atoms.map((a) => `${a.name} — ${a.purpose || ''}`.trim())
      );
      await setConcepts(detected.repoId, {
        repoId: detected.repoId,
        atoms,
        vectors: emb ? emb.vectors : null,
        embedModel: emb ? emb.model : null,
        computedAt: new Date().toISOString(),
      });
    } catch {
      /* substrate is additive; ignore */
    }

    await setDeep({ status: 'done' });
  } catch (err) {
    await setDeep({ status: 'error', error: err.message || 'Deep Dive failed' });
  }
}

// Generic framework-lens runner: run each requested framework sequentially, writing
// per-framework state under `slot` via the lens-runs reducer. Source is fetched once
// and reused across frameworks. Each AI call still flows through the throttled callAI,
// so "Run all" can't burst a provider; one framework's error doesn't sink the batch.
const FRAMEWORK_LENSES = {
  SYSTEMS: {
    slot: 'systems',
    known: isFramework,
    build: buildSystemsPrompt,
    parse: parseSystems,
    label: 'Systems analysis',
  },
  IDEATE: {
    slot: 'ideate',
    known: isIdeateFramework,
    build: buildIdeatePrompt,
    parse: parseIdeate,
    label: 'Ideation',
  },
  PRIORITIZE: {
    slot: 'prioritize',
    known: isHeuristicFramework,
    build: buildHeuristicsPrompt,
    parse: parseHeuristics,
    label: 'Prioritization',
  },
};

async function runFrameworkLens(sessionKey, detected, frameworks, cfg) {
  const keys = await loadKeys();
  const repoData = repoFacts(detected, await readSession(sessionKey));

  const setRun = async (fw, patch) => {
    const cur = await readSession(sessionKey);
    const lens = withRun(cur[cfg.slot] || emptyLens(), fw, patch);
    await writeSession(sessionKey, { ...cur, [cfg.slot]: setActive(lens, fw) });
  };

  let source = null;
  for (const fw of frameworks) {
    try {
      await setRun(fw, { status: 'fetching', error: null, result: null });
      if (!source) source = await fetchSource(detected.platform, detected.repoId);
      await setRun(fw, { status: 'running' });
      const result = cfg.parse(
        fw,
        await callAI(keys, withTone(keys.tone, cfg.build(fw, repoData, source)), 'lens')
      );
      await setRun(fw, { status: 'done', result });
    } catch (err) {
      await setRun(fw, { status: 'error', error: err.message || `${cfg.label} failed` });
    }
  }
}

/** Runs a lens that reads the source and asks once: fetching → running → done, or error. */
async function runSourceLens(sessionKey, { slot, part, failure, fetch: load, prompt, parse }) {
  const keys = await loadKeys();
  const set = slotWriter(sessionKey, slot);
  try {
    await set({ status: 'fetching', error: null, result: null });
    const input = await load();
    const text = prompt(await readSession(sessionKey), input);
    await set({ status: 'running' });
    await set({ status: 'done', result: parse(await callAI(keys, withTone(keys.tone, text), part), input) });
  } catch (err) {
    await set({ status: 'error', error: err.message || failure });
  }
}

// ─── SKTPG: one-tap directional-intelligence skill (on-demand) ────────────────
function runSktpg(sessionKey, detected) {
  return runSourceLens(sessionKey, {
    slot: 'sktpg',
    part: 'sktpg',
    failure: 'SKTPG failed',
    fetch: () => fetchSource(detected.platform, detected.repoId),
    prompt: (cur, source) => buildSktpgPrompt(repoFacts(detected, cur), source),
    parse: (text) => parseSktpg(text),
  });
}

// ─── Docs Quality: README + file-tree documentation score (on-demand) ────────
function runDocsQuality(sessionKey, detected) {
  return runSourceLens(sessionKey, {
    slot: 'docsQuality',
    part: 'docs',
    failure: 'Docs Quality scan failed',
    fetch: () => fetchSource(detected.platform, detected.repoId),
    prompt: (cur, source) =>
      buildDocsQualityPrompt(repoFacts(detected, cur, { description: '', language: '', readme: '' }), source),
    parse: (text) => parseDocsQuality(text),
  });
}

// ─── Maintenance & Abandonment: commit recency + bus factor + CI (on-demand) ──
function runMaintenance(sessionKey, detected) {
  return runSourceLens(sessionKey, {
    slot: 'maintenance',
    part: 'maintenance',
    failure: 'Maintenance scan failed.',
    fetch: () =>
      Promise.all([
        fetchMaintenanceSignals(detected.platform, detected.repoId).catch(() => null),
        fetchSource(detected.platform, detected.repoId).catch(() => ({
          tree: [],
          files: [],
          degraded: true,
        })),
      ]),
    prompt: (cur, [signals, source]) =>
      buildMaintenancePrompt(
        repoFacts(detected, cur, { description: '', stars: 0, language: '', license: '' }),
        signals,
        source.tree
      ),
    parse: (text, [signals]) => parseMaintenance(text, signals),
  });
}

// ─── Fits MY Stack?: library-grounded fit analysis ────────────────────────────
async function runFitsStack(sessionKey, detected) {
  const setF = slotWriter(sessionKey, 'fitsStack');
  try {
    const keys = await loadKeys();
    await setF({ status: 'fetching', error: null });
    const repoData = repoFacts(detected, await readSession(sessionKey), {
      description: '',
      language: '',
      category: '',
      capabilities: [],
    });
    const nearestRepos = await searchLibrary({
      query: call('background.fitsQuery', repoData),
      topK: 8,
      excludeRepoId: detected.repoId,
    });

    if (!nearestRepos.length) {
      await setF({ status: 'done', result: call('background.EMPTY_LIBRARY_FIT') });
      return;
    }

    await setF({ status: 'running' });
    const result = parseFitsStack(
      await callAI(keys, withTone(keys.tone, buildFitsStackPrompt(repoData, nearestRepos)), 'fits')
    );
    if (!result) throw new Error('Could not parse stack fit response.');
    await setF({ status: 'done', result });
  } catch (err) {
    await setF({ status: 'error', error: err.message || 'Stack fit analysis failed.' });
  }
}

// ─── Tech-Stack Builder: multi-repo wiring diagram ────────────────────────────
async function runStackBuild(sessionKey, repoIds) {
  const set = async (data) => writeSession(sessionKey, { ...(await readSession(sessionKey)), ...data });
  try {
    const keys = await loadKeys();
    await set({ loading: true, status: 'fetching', error: null });

    // Gather repo data from the library + cache.
    const facts = (rows) =>
      rows
        .filter((r) => repoIds.includes(r?.repoId))
        .map(({ repoId, eli5, capabilities, category, language }) => ({
          repoId,
          eli5,
          capabilities,
          category,
          language,
        }));
    const repos = call(
      'background.stackRepos',
      repoIds,
      facts(await scrollLibrary({ limit: 500 })),
      facts(await listCached().catch(() => []))
    );

    await set({ status: 'thinking' });
    const result = parseStack(await callAI(keys, withTone(keys.tone, buildStackPrompt(repos)), 'stack'));
    if (!result) throw new Error('Could not parse stack builder response.');
    await set({ loading: false, error: null, repos, result });
  } catch (err) {
    await set({ loading: false, error: err.message || 'Stack build failed.', errorKind: 'api' });
  }
}

// ─── Versus: head-to-head comparison (on-demand) ──────────────────────────────
async function runVersus(sessionKey, detectedA, competitorInput) {
  const keys = await loadKeys();
  const setVs = slotWriter(sessionKey, 'versus');

  const compB = call('background.resolveCompetitor', competitorInput);
  try {
    if (!compB.repoId) throw new Error('Enter a competitor repo (e.g. vuejs/vue or a repo URL).');
    await setVs({
      status: 'fetching',
      competitor: compB.repoId,
      a: detectedA.repoId,
      b: compB.repoId,
      error: null,
      result: null,
    });

    const [a, b] = await Promise.all([
      fetchRepoData(detectedA.platform, detectedA.repoId),
      fetchRepoData(compB.platform, compB.repoId),
    ]);

    await setVs({ status: 'running' });
    const result = parseVersus(await callAI(keys, withTone(keys.tone, buildVersusPrompt(a, b)), 'versus'));

    await setVs({ status: 'done', result });

    // Semantic graph: A compared-to B (best-effort).
    const { platform, language, category } = await readSession(sessionKey);
    await writeGraph(
      call(
        'background.versusLink',
        detectedA.repoId,
        { platform, language, category },
        compB,
        result?.verdict
      )
    );
  } catch (err) {
    await setVs({ status: 'error', error: err.message || `Couldn't compare against "${compB.repoId}".` });
  }
}

// ─── Synergies: complementary repos grounded in the library ───────────────────
async function runSynergies(sessionKey, detected) {
  const keys = await loadKeys();
  const setSyn = slotWriter(sessionKey, 'synergies');

  try {
    const repoData = repoFacts(detected, await readSession(sessionKey), {
      description: '',
      language: '',
      category: '',
      eli5: '',
    });

    await setSyn({ status: 'running', error: null, result: null });
    // Seed candidates from the user's library (same ecosystem, by language).
    const candidates = await searchLibrary({
      query: repoData.language,
      topK: 12,
      excludeRepoId: repoData.repoId,
    });
    const result = parseSynergies(
      await callAI(keys, withTone(keys.tone, buildSynergiesPrompt(repoData, candidates)), 'synergies')
    );

    await setSyn({ status: 'done', result });

    // Semantic graph: target synergizes-with each complement (best-effort).
    await writeGraph(call('background.synergyLinks', repoData, result?.synergies));
  } catch (err) {
    await setSyn({ status: 'error', error: err.message || 'Synergies failed' });
  }
}

// ─── Combinator: fuse complementary library repos into new project ideas ──────
async function runCombinator(sessionKey, detected, { mode = 'repo', wildness = 0 }) {
  const keys = await loadKeys();
  const setC = slotWriter(sessionKey, 'combinator');

  try {
    const cur = await readSession(sessionKey);
    await setC({ status: 'running', mode, wildness, results: [] });

    let rows = await scrollLibrary();
    if (mode === 'repo') {
      // Repo-anchored: ensure the current repo (the seed) is represented with its capabilities.
      rows = call('background.withSeed', rows, { ...cur, readme: undefined }, detected.repoId);
    }

    // Library/studio mode mines the whole library seed-free; pairs only, to bound the candidate count.
    const seed = mode === 'library' ? null : detected.repoId;
    const sizes = mode === 'library' ? [2] : [2, 3];
    const candidates = combineCandidates(rows, { seed, sizes, wildness, topK: 6 });
    if (!candidates.length) {
      await setC({ status: 'done', results: [], total: 0 });
      return;
    }
    await setC({ status: 'running', total: candidates.length });

    const results = [];
    for (const cand of candidates) {
      try {
        const idea = parseCombinator(
          await callAI(keys, withTone(keys.tone, buildCombinatorPrompt(cand.rows)), 'combinator'),
          cand.repoIds
        );
        results.push({ repoIds: cand.repoIds, ...idea });
      } catch {
        /* skip a single failed synthesis, keep going */
      }
      await setC({ status: 'running', results: [...results] }); // incremental render
    }
    await setC({ status: 'done', results });
  } catch (err) {
    await setC({ status: 'error', error: err.message || 'Combinator failed' });
  }
}

// ─── Re-tag the saved library with AI capability tags (opt-in, idempotent) ────
async function runTagLibrary(sessionKey) {
  const keys = await loadKeys();
  const setT = slotWriter(sessionKey, 'retag');
  try {
    const points = await scrollPoints();
    await setT({ status: 'running', total: points.length, done: 0 });
    let done = 0;
    for (const pt of points) {
      try {
        const meta = pt.payload || {};
        const caps = parseTags(await callAI(keys, buildTagPrompt(meta), 'retag'));
        if (caps.length) await saveRepo({ ...meta, capabilities: caps }); // re-save preserves the full payload
      } catch {
        /* skip a single repo, keep going */
      }
      done++;
      await setT({ status: 'running', total: points.length, done });
    }
    await setT({ status: 'done', total: points.length, done });
  } catch (err) {
    await setT({ status: 'error', error: err.message || 'Re-tagging failed' });
  }
}

// ─── AI provider abstraction ──────────────────────────────────────────────────

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Serialize AI calls with a minimum gap so bursts don't trip provider rate limits
// (Run-all-lenses fires ~6 flows at once; Deep Dive chains 3 stages; Step 3.7 is
// slow + rate-limited). One call runs at a time, each starting at least `aiGapMs`
// (the Settings slider; default below) after the previous one.
const AI_DEFAULT_GAP_MS = 1200;
let aiChain = Promise.resolve();
let lastAiStart = 0;
// Optional `part` (e.g. 'core', 'deepdive') routes to the user's per-part model choice;
// omitted/unrouted parts use the plain fallback chain.
function callAI(keys, prompt, part) {
  const run = aiChain.then(async () => {
    const { aiGapMs } = await chrome.storage.local.get('aiGapMs');
    const gap = Number.isFinite(aiGapMs) ? aiGapMs : AI_DEFAULT_GAP_MS;
    const wait = Math.max(0, gap - (Date.now() - lastAiStart));
    if (wait) await sleep(wait);
    lastAiStart = Date.now();
    return callAIInner(keys, prompt, part);
  });
  aiChain = run.catch(() => {}); // keep the queue alive even if a call fails
  return run;
}

async function callAIInner(keys, prompt, part) {
  const plan = buildAttemptPlan({ routing: keys.partRouting || {}, part, keys });
  const failures = [];
  for (const { provider, model } of plan) {
    const label = call('ai.label', provider);
    try {
      // Retry transient failures (429 / 5xx / network) with backoff before falling
      // through to the next provider; auth/model errors fail over immediately.
      return await withRetry(() => dispatch(provider, model, keys, prompt), {
        retries: 2,
        isRetryable: (e) => categorizeError(e, label).retryable,
        sleep,
      });
    } catch (e) {
      failures.push({ provider: label, error: e });
    }
  }
  if (!failures.length) {
    throw Object.assign(new Error('No AI provider configured — open Settings to connect one.'), {
      kind: 'none',
    });
  }
  // Surface the single most actionable failure instead of concatenating all of them,
  // and carry its kind so the output tab can route the error CTA (Settings vs Retry).
  const { userMessage, kind } = rankErrors(failures);
  throw Object.assign(new Error(userMessage), { kind });
}

// Dispatch one (provider, model) attempt. Most providers take one request; three need more:
// Nous waits out rate limits, and the xAI and ChatGPT sign-ins refresh their tokens.
async function dispatch(provider, model, keys, prompt) {
  switch (provider) {
    case 'nous':
      return callNous(model, keys, prompt);
    case 'xai':
      return callXAI(model, prompt);
    case 'anthropic':
      // Only a Console API key works: Anthropic binds subscription tokens to the Claude Code
      // client and prohibits using them in third-party apps.
      return askProvider(provider, model, await chrome.storage.local.get('anthropicKey'), prompt);
    default:
      // OpenAI connected via "Sign in with ChatGPT": mint/refresh the API key from the
      // OAuth session on demand instead of using a statically-stored key.
      if (provider === 'openai' && keys[OPENAI_CREDENTIALS_KEY]?.refresh_token)
        return callOpenAIOAuth(model, prompt);
      return askProvider(provider, model, keys, prompt);
  }
}

// Every provider request runs under a hard timeout. Without it a stalled connection
// hangs the (serialized) scan indefinitely — until the output tab's own deadline
// fires with a generic "Analysis timed out". This aborts at the source, surfaces an
// actionable Retry, and lets the attempt plan fall through to the next provider.
const AI_FETCH_TIMEOUT_MS = 120_000;

/** Sends one prompt; resolves with the raw Response. `alt` marks a sign-in's second route (xAI's proxy). */
function sendPrompt(provider, model, keys, prompt, alt = false) {
  return post(call('ai.request', provider, model, prompt, keys, alt));
}

/** Redirects are refused: a key must not follow one to another host. */
async function post({ url, headers, body, label }) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), AI_FETCH_TIMEOUT_MS);
  try {
    return await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      redirect: 'error',
      signal: ctrl.signal,
    });
  } catch (e) {
    if (e?.name === 'AbortError') throw new Error(`${label} timed out after ${AI_FETCH_TIMEOUT_MS / 1000}s`);
    throw e;
  } finally {
    clearTimeout(timer);
  }
}

/** The model's text from a Response; throws the provider's own message when it failed. */
async function readReply(provider, res, keys, alt = false) {
  if (res.ok) return call('ai.reply', provider, await res.json(), keys);
  const err = new Error(call('ai.error', provider, res.status, await res.json().catch(() => ({})), alt));
  // The status lets categorizeError classify without guessing from the text.
  if (provider === 'anthropic') err.status = res.status;
  throw err;
}

const askProvider = async (provider, model, keys, prompt) =>
  readReply(provider, await sendPrompt(provider, model, keys, prompt), keys);

// Embeddings via the configured OpenAI-protocol provider (BYO-key). Returns
// number[][] aligned to `texts`, or null if no capable provider / on any error
// (callers fall back to lexical matching). Never throws.
async function callEmbeddings(keys, texts) {
  const p = pickEmbeddingsProvider(keys);
  if (!p || !p.endpoint || !p.key || !texts.length) return null;
  try {
    const res = await post({
      url: p.endpoint,
      headers: { 'content-type': 'application/json', Authorization: `Bearer ${p.key}` },
      body: embeddingsBody(p.model, texts),
      label: 'Provider',
    });
    if (!res.ok) return null;
    const vectors = parseEmbeddings(await res.json());
    return vectors.length === texts.length ? { vectors, model: p.model } : null;
  } catch {
    return null;
  }
}

// Nous Research — Nous Portal API, OpenAI-compatible. Resolves OpenRouter-catalog
// slugs (e.g. stepfun/step-3.7-flash — free 30 days for members) and Nous-native
// names. Gates inference behind x402 (Solana
// pay-per-request); a membership API key draws on credits instead.
async function callNous(model, keys, prompt) {
  for (let attempt = 0; ; attempt++) {
    const res = await sendPrompt('nous', model, keys, prompt);
    // Rate-limited / transient — back off and retry (honor Retry-After), up to 3 times.
    const waitMs = call('ai.backoff', res.status, res.headers.get('retry-after'), attempt);
    if (waitMs === null) return readReply('nous', res, keys);
    await sleep(waitMs);
  }
}

// OpenAI via "Sign in with ChatGPT" (the Codex CLI OAuth flow). The OAuth session is
// exchanged for a normal OpenAI API key; on a 401 we refresh the session, re-mint, and
// retry once. Inference itself is the standard api.openai.com chat-completions engine.
async function callOpenAIOAuth(model = 'gpt-6.2-sol', prompt) {
  const stored = await chrome.storage.local.get('openaiKey');
  let keys = { openaiKey: stored.openaiKey || (await mintAndStoreOpenAIKey()) };

  let res = await sendPrompt('openai', model, keys, prompt);
  if (res.status === 401) {
    keys = { openaiKey: await mintAndStoreOpenAIKey() }; // the minted key may have been revoked — re-mint once
    res = await sendPrompt('openai', model, keys, prompt);
  }
  if (res.status === 401) {
    await clearOpenAICredentials();
    throw new Error('OpenAI session expired — please reconnect in Settings');
  }
  return readReply('openai', res, keys, true);
}

// Refresh the ChatGPT OAuth session and mint a fresh OpenAI API key into the shared slot.
async function mintAndStoreOpenAIKey() {
  const creds = await refreshOpenAIToken({ force: true }); // guarantee a fresh id_token to exchange
  const key = await mintOpenAIApiKey(creds?.id_token);
  await chrome.storage.local.set({ openaiKey: key });
  return key;
}

// xAI Grok — two credential styles:
//   • API key (xai-...) → standard api.x.ai, billed per token
//   • OAuth token (from SuperGrok subscription) → try api.x.ai first, fall back to chat proxy
async function callXAI(model, prompt) {
  const { xaiKey, xaiRefresh } = await chrome.storage.local.get(['xaiKey', 'xaiRefresh']);
  const isOAuth = !!xaiRefresh;
  const keys = { xaiKey: isOAuth ? await refreshXaiToken() : xaiKey };

  let failure;
  for (const proxy of isOAuth ? [false, true] : [false]) {
    const res = await sendPrompt('xai', model, keys, prompt, proxy);
    if (res.status === 401 && isOAuth) {
      await chrome.storage.local.remove(['xaiKey', 'xaiRefresh', 'xaiExpiry', 'xaiCredentials']);
      throw new Error('xAI session expired — please reconnect in Settings');
    }
    if (res.ok) return readReply('xai', res, keys);
    // 403/426 might work on the next endpoint
    failure = await readReply('xai', res, keys, proxy).catch((e) => e);
  }
  throw failure;
}

// Provider self-test for the Settings UI. Connection = the endpoint answered at all
// (even an auth/4xx error proves reachability); Function = the model echoed our token.
async function testProvider(provider, keys) {
  // OpenAI connected via "Sign in with ChatGPT" exercises the OAuth → mint → call path.
  const signedIn = provider === 'openai' && !!keys[OPENAI_CREDENTIALS_KEY]?.refresh_token;
  const refusal = call('ai.untestable', provider, keys, signedIn);
  if (refusal) return refusal;
  try {
    const reply = await dispatch(
      provider,
      compatModelFor(provider, keys),
      keys,
      'Reply with exactly the word READY and nothing else.'
    );
    return call('ai.tested', reply);
  } catch (e) {
    return call('ai.testFailed', e?.message || String(e));
  }
}
