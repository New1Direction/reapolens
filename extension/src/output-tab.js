// The analysis page: verdict, scan results and the on-demand lens tabs for one repo.
//
// This file is the DOM, its events and chrome.*. The markup and wording are in Blood:
// core/output_tab.blood (header, verdict, plain tabs), core/output_verdict.blood (advice, models,
// loading, navigation) and core/output_lenses.blood (lens tabs).

import { call } from './core/bridge.js';
import {
  findSimilar,
  getEgoGraph,
  getLibraryIndex,
  listCollections,
  saveCollection,
  scrollPoints,
  allLicenses,
  saveDecision,
  getDecision,
  clearDecision,
  listSnapshots,
  getScene,
  saveScene,
  setMastery,
} from './store.js';
import { THEMES, initTheme, saveTheme } from './theme.js';
import { SYSTEMS_FRAMEWORKS } from './systems.js';
import { IDEATE_FRAMEWORKS } from './ideate.js';
import { HEURISTICS_FRAMEWORKS } from './heuristics.js';
import { toMarkdown, toHtml, toScaffold, toSlackPost, slugify } from './exporter.js';
import { deriveFit, verdictCopyText } from './verdict.js';
import { evidenceCheck } from './evidence.js';
import { pingRunner } from './runner.js';
import { categorizeError, errorActions } from './errors.js';
import { renderMascot, setMascotState, setMascotFromFit } from './mascot.js';
import { encodeShareCard } from './share-card.js';
import { initPalette } from './palette.js';
import { toggleRepoInCollection, collectionContains, sortedCollections } from './collections.js';
import { sourceUrl } from './library-data.js';
import { detectPlatform } from './url-detector.js';
import { deepDiveLifecycleAction } from './deep-dive-lifecycle.js';
import { lensActivitySignature } from './background-activity.js';
import { hashId } from './scene.js';
import { buildBlueprintScene } from './blueprint-adapter.js';
import { mountCanvas } from './canvas-engine.js';
import { buildTour } from './tour.js';
import { startTour } from './tour-runner.js';
import { toCanvasSvg, toExcalidraw } from './canvas-export.js';
import { introStageB, COPY } from './onboarding.js';
import { startCoachmark } from './coachmark.js';
import { clearDemoEverywhere, isDemo } from './demo-repo.js';
import { ACTS, actForTab, tabsForAct } from './output-acts.js';

// Apply the saved theme ASAP (before render) to minimise flash.
initTheme();
const calm = matchMedia('(prefers-reduced-motion: reduce)');
// The service worker cannot read this setting itself.
chrome.storage.local.set({ reduceMotion: calm.matches });

const $ = (id) => document.getElementById(id);
const core = (fn, ...args) => call(`output-tab.${fn}`, ...args);
const page = (path) => chrome.tabs.create({ url: chrome.runtime.getURL(path) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const pick = (o, keys) => Object.fromEntries(keys.map((k) => [k, o[k]]));

const sessionKey = new URLSearchParams(location.search).get('key');
const readSession = async () => (await chrome.storage.session.get(sessionKey))[sessionKey];

let lastData = null; // most recent session data
let sktpgEnabled = true; // overridden from chrome.storage.local below; default ON

/** Ask the background worker to do something for this session's repo. */
const send = (type, more) =>
  chrome.runtime.sendMessage({
    type,
    sessionKey,
    platform: lastData.platform,
    repoId: lastData.repoId,
    ...more,
  });

async function rerun(target) {
  try {
    await chrome.runtime.sendMessage({ type: 'RERUN', sessionKey, ...target });
  } catch {
    /* reload anyway — worst case the user sees the same page */
  }
  location.reload();
}

const rescan = () => {
  if (lastData) rerun(pick(lastData, ['platform', 'repoId']));
};

// ─── Keeping the background worker awake ──────────────────────────────────────

// Chrome stops an idle worker after 30 s, which would freeze a long scan or lens half-way. An open
// port with regular messages prevents that. It stays open while anyone holds it.
const awake = { holds: 0, port: null, timer: null };

function openPort() {
  if (!sessionKey || awake.port) return;
  try {
    const port = chrome.runtime.connect({ name: 'repolens-scan-keepalive' });
    awake.port = port;
    const ping = () => {
      try {
        port.postMessage({ type: 'PING', sessionKey, at: Date.now() });
      } catch {
        /* the worker may be restarting; onDisconnect reconnects */
      }
    };
    ping();
    awake.timer = setInterval(ping, 10_000);
    port.onDisconnect.addListener(() => {
      clearInterval(awake.timer);
      awake.port = null;
      if (awake.holds > 0) openPort(); // the worker cycled in the middle of a run
    });
  } catch {
    /* best-effort; polling still works without it */
  }
}

function holdAwake() {
  if (++awake.holds === 1) openPort();
}

function letSleep() {
  if (!awake.holds || --awake.holds) return;
  clearInterval(awake.timer);
  try {
    awake.port?.disconnect();
  } catch {
    /* already disconnected */
  }
  awake.port = null;
}

/** Hold the worker while any lens runs, but give up after 5 minutes without progress. */
const lensWork = { held: false, seen: '', stall: null };
const LENS_STALL_MS = 300_000;

function holdForLenses(on) {
  if (on !== lensWork.held) (on ? holdAwake : letSleep)();
  lensWork.held = on;
}

function watchLenses(entry) {
  const running = lensActivitySignature(entry);
  if (running === lensWork.seen) return;
  lensWork.seen = running;
  clearTimeout(lensWork.stall);
  holdForLenses(running !== '');
  if (running) lensWork.stall = setTimeout(() => holdForLenses(false), LENS_STALL_MS);
}

/** A deep dive stage that takes 3 minutes has died with its worker: say so instead of spinning. */
const dive = { status: null, stall: null };
const DIVE_STALL_MS = 180_000;

function watchDive(status = null) {
  const next = deepDiveLifecycleAction(dive.status, status);
  if (!next.changed) return;
  dive.status = status;
  clearTimeout(dive.stall);
  if (next.resetWatchdog) dive.stall = setTimeout(diveStalled, DIVE_STALL_MS);
}

async function diveStalled() {
  const error =
    'Deep Dive stopped responding — the background worker was likely suspended mid-run. Try again; if it repeats, reload RepoLens from chrome://extensions first.';
  try {
    const now = await readSession();
    await chrome.storage.session.set({
      [sessionKey]: { ...now, deepDive: { ...now?.deepDive, status: 'error', error } },
    });
  } catch {
    drawState('deepDive', { status: 'error', error });
  }
}

// ─── Mascot ("Vee") — opt-in (default on), decorative, reduced-motion-safe ────

let mascotOn = false;
let headerVee = null;

async function isMascotEnabled() {
  try {
    return (await chrome.storage.local.get('mascotEnabled')).mascotEnabled !== false;
  } catch {
    return true;
  }
}

/** Vee thinks while a deep dive is in flight, then settles back to the verdict. */
function moodVee(status) {
  if (!headerVee) return;
  if (status && status !== 'done' && status !== 'error') setMascotState(headerVee, 'thinking');
  else setMascotFromFit(headerVee, deriveFit(lastData).level);
}

// The evidence check takes seconds and needs no AI, so it starts with the scan, shows on the loading
// screen and stays when the scan fails.
const evidence = evidenceCheck();
$('quick-verdict').after(evidence.box);

// ─── Loading ─────────────────────────────────────────────────────────────────

let loadingMsg = '';
function setLoadingMsg(msg) {
  if (msg === loadingMsg) return; // fading in the same text again would make it blink
  loadingMsg = msg;
  const el = $('loading-msg');
  el.style.opacity = '0';
  setTimeout(
    () => {
      el.textContent = msg;
      el.style.opacity = '1';
    },
    calm.matches ? 0 : 150
  );
}

/** Poll the session until the analysis is there. `seen` keeps the last loading state for the error screen. */
async function waitForData(seen) {
  const began = Date.now();
  let lastStatus = null;
  let cycleTimer = null;
  let pollMs = 150; // adaptive: start fast, back off when idle

  const startCycling = (phrases) => {
    let i = 0;
    clearInterval(cycleTimer);
    setLoadingMsg(phrases[0]);
    cycleTimer = setInterval(() => setLoadingMsg(phrases[++i % phrases.length]), 2800);
  };

  try {
    while (true) {
      const data = await readSession();
      if (data && !data.loading) return data;
      const state = data && {
        ...pick(data, ['status', 'statusMsg', 'startedAt', 'updatedAt', 'heartbeatAt']),
        quick: Boolean(data.quickData),
      };
      const view = core('loading', state, began, Date.now());
      if (view.error) throw new Error(view.error);
      if (!data) {
        await sleep(150);
        continue;
      }

      const changed = data.status !== lastStatus;
      lastStatus = data.status;
      if (data.repoId && !$('loading-name').textContent) $('loading-name').textContent = data.repoId;
      $('loading-phase').textContent = view.phase;
      $('loading-signal').textContent = view.signal;
      document.querySelectorAll('.scan-stage').forEach((el, at) => {
        el.classList.toggle('active', at === view.stage);
        el.classList.toggle('done', at < view.stage);
      });
      if (view.msg) {
        clearInterval(cycleTimer);
        setLoadingMsg(view.msg);
      } else if (changed) {
        startCycling(core('phrases', data.status, data.provider));
      }
      // While the model thinks, the bar crawls toward 92% over 25 s.
      const bar = $('loading-bar');
      if (view.stage < 2 || changed) bar.style.width = `${view.pct}%`;
      if (view.stage === 2 && changed) {
        bar.style.transition = 'width 25s cubic-bezier(.1,0,.4,1)';
        bar.style.width = '92%';
      }
      evidence.start(data);
      if (data.quickData?.repoId && !seen.quickData) {
        $('quick-verdict').innerHTML = core('quick', data.quickData);
        $('quick-verdict').style.display = 'block';
      }
      Object.assign(seen, data);
      // Back off when idle; snap back to fast when something changes.
      pollMs = changed ? 150 : Math.min(pollMs * 1.4, 600);
      await sleep(pollMs);
    }
  } finally {
    clearInterval(cycleTimer);
  }
}

// ─── Error screen ────────────────────────────────────────────────────────────

let retryContext = null;

function showError(data) {
  $('loading-state').style.display = 'none';
  $('error-msg').textContent = data.error;
  if (mascotOn) renderMascot($('error-vee'), 'error');
  $('error-state').style.display = 'flex';
  $('error-state').append(evidence.box);
  evidence.start(data);
  if (!sessionKey) return;

  const canRetry = Boolean(data.platform && data.repoId);
  if (canRetry) retryContext = pick(data, ['platform', 'repoId']);
  const kind = data.errorKind || categorizeError(data.error).kind;
  const actions = data.gaveUp ? { settings: false, retry: canRetry } : errorActions(kind, canRetry);
  // A specific recovery hint below the error message.
  const hint = document.createElement('div');
  hint.id = 'error-hint';
  hint.style.cssText =
    'font-size:12px;color:var(--text-muted);text-align:center;max-width:360px;line-height:1.6;margin-top:-4px';
  hint.textContent = data.gaveUp ? core('timeoutHint', data.error) : core('errorHint', kind);
  $('error-msg').insertAdjacentElement('afterend', hint);
  $('settings-btn').style.display = actions.settings ? '' : 'none';
  $('retry-btn').style.display = actions.retry ? '' : 'none';
  if (data.gaveUp) return;
  $('paste-url-form').style.display = 'flex';
  // Pre-fill if clipboard has a recognized URL (silent — no browser prompt shown).
  navigator.clipboard
    ?.readText?.()
    .then((txt) => {
      const url = (txt || '').trim();
      if (detectPlatform(url) && !$('paste-url-input').value) $('paste-url-input').value = url;
    })
    .catch(() => {});
}

$('paste-url-form').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = $('paste-url-input');
  const detected = detectPlatform(input.value.trim());
  if (!detected) {
    input.style.borderColor = 'var(--bad-edge)';
    setTimeout(() => {
      input.style.borderColor = '';
    }, 1500);
    return;
  }
  const btn = e.target.querySelector('button[type="submit"]');
  btn.disabled = true;
  btn.textContent = 'Scanning…';
  rerun(detected);
});

// ─── The page ────────────────────────────────────────────────────────────────

async function init() {
  mascotOn = await isMascotEnabled();
  if (mascotOn) renderMascot($('loading-vee'), 'scanning');
  if (!sessionKey) {
    showError({ error: 'No session key — please re-run the analysis by clicking the extension icon.' });
    return;
  }
  const seen = {};
  holdAwake();
  const data = await waitForData(seen).catch((err) => ({
    ...pick(seen, ['platform', 'repoId']),
    error: err.message,
    gaveUp: true,
  }));
  letSleep();
  if (data.error) {
    showError(data);
    return;
  }
  $('loading-state').style.display = 'none';

  lastData = data;
  drawHeader(data);
  drawTabs(data);
  $('t9').querySelector('.v-action, .v-sec')?.before(evidence.box);
  evidence.start(data, !isDemo(data));
  drawHighlights(data.highlights);
  drawHistory(data.repoId);
  await continueTour(data);
  $('main-content').style.display = 'block';
  setupPalette(data);

  // Restore tab: URL hash takes priority (explicit intent), then per-repo memory.
  const hashTab = SLUG_TO_TAB[location.hash.slice(1)];
  const tabKey = `repolens_tab_${data.repoId}`;
  if (hashTab != null) show(hashTab, { updateHash: false });
  else if (data.repoId) {
    chrome.storage.local
      .get(tabKey)
      .then(({ [tabKey]: stored }) => {
        if (stored != null && stored !== 9) show(stored);
        else show(9, { updateHash: false });
      })
      .catch(() => show(9, { updateHash: false }));
  } else show(9, { updateHash: false });

  // Header logo becomes Vee, reacting to the verdict (one-shot pop/squint on mount).
  if (mascotOn) {
    $('logo-vee').style.background = 'none';
    headerVee = renderMascot($('logo-vee'), 'idle');
    moodVee();
  }

  watchSaveStatus(data);
  getLibraryIndex()
    .then((m) => {
      if (m.size) $('open-library').title = `Browse your ${m.size} analyzed repo${m.size === 1 ? '' : 's'}`;
      drawAlternatives([...m.keys()]);
    })
    .catch(() => drawAlternatives([]));
  drawThemes();
  watchLenses(data); // a lens may already be running
  LIVE_TABS.forEach(draw);
  put('diff', core('diff', data.diff));
  put('techStack', core('techStack', pick(data, ['tech_stack', 'languages', 'dependencies'])));
  drawLicense(data.license || 'Unknown');
  drawSimilar(data);
  drawCacheBanner(data);
}

function drawHeader(d) {
  const h = core(
    'header',
    pick(d, [
      'repoId',
      'platform',
      'description',
      'language',
      'license',
      'stars',
      'health',
      'red_flags',
      'pros',
      'cons',
    ])
  );
  const q = (sel) => document.querySelector(sel);
  document.title = h.title;
  q('.repo-name').textContent = h.name;
  q('.repo-name').href = h.url;
  q('.repo-desc').textContent = h.desc;
  q('.health-score').textContent = h.score;
  q('.health-fill').style.width = h.width;
  $('decision-badge').insertAdjacentHTML('beforebegin', h.pills);
  const chip = $('fit-header-chip');
  chip.textContent = h.fit;
  chip.className = `fit-header-chip fit-${h.level}`;
  chip.style.display = '';
  if (d.repoId)
    listCollections()
      .then((cols) => labelBoardButton(cols, d.repoId))
      .catch(() => {});
}

function drawTabs(d) {
  const { readme: _r, tree: _t, ...rest } = d; // the page never shows these, and they are large
  for (const [tab, html] of Object.entries(core('tabs', rest))) $(`t${tab}`).innerHTML = html;
  drawDecision(d);
}

/** The "Worth noting" box, and a dot on each tab it points to. */
function drawHighlights(items) {
  const { html, tabs } = core('highlights', items || []);
  $('highlights').innerHTML = html;
  noted = tabs;
}

async function drawHistory(repoId) {
  if (repoId) $('scan-history').innerHTML = core('history', await listSnapshots(repoId));
}

/** The second half of the first-run tour, handed over by the Library: verdict, then Blueprint. */
async function continueTour(d) {
  const { onboardingStage } = await chrome.storage.local.get('onboardingStage');
  if (onboardingStage !== 'verdict' || !isDemo(d)) return; // never over a real repo
  await chrome.storage.local.remove('onboardingStage');
  startCoachmark({
    steps: introStageB().map((s) =>
      s.copyKey === 'blueprint' ? { ...s, before: () => show(TAB_OF.canvas) } : s
    ),
    copy: COPY,
    onExit: async () => {
      await clearDemoEverywhere();
      await chrome.storage.local.set({ onboardingSeen: true });
    },
  });
}

function drawAlternatives(libraryIds) {
  $('t6').innerHTML = core('alternatives', lastData.alternatives || [], libraryIds);
}

async function scanAlternative(btn) {
  const target = detectPlatform(sourceUrl('github', lastData.alternatives[Number(btn.dataset.idx)].name));
  if (!target) return;
  btn.disabled = true;
  btn.textContent = 'Opening…';
  const key = 'repolens_' + crypto.randomUUID();
  try {
    await chrome.runtime.sendMessage({ type: 'RERUN', sessionKey: key, ...target });
  } catch {
    /* bg may be asleep — tab will show loading state */
  }
  page(`output-tab.html?key=${key}`);
}

function drawCacheBanner(d) {
  const banner = $('cache-banner');
  banner.style.display = d.cached ? 'flex' : 'none';
  if (!d.cached) return;
  const { text, stale } = core('cacheBanner', d.saved_at, Date.now());
  banner.querySelector('span').textContent = text;
  if (stale !== null) banner.classList.toggle('stale-banner', stale);
}

function drawThemes() {
  const host = $('theme-switcher');
  const current = document.documentElement.getAttribute('data-theme') || 'midnight';
  host.replaceChildren(
    ...THEMES.map((t) => {
      const b = document.createElement('button');
      b.className = 'swatch' + (t.key === current ? ' active' : '');
      b.style.background = t.swatch;
      b.title = t.label;
      b.setAttribute('aria-label', t.label);
      b.addEventListener('click', async () => {
        await saveTheme(t.key);
        for (const s of host.children) s.classList.toggle('active', s === b);
      });
      return b;
    })
  );
}

// ─── Lens tabs ───────────────────────────────────────────────────────────────

const TAB_OF = {
  deepDive: 10,
  systems: 11,
  ideate: 12,
  prioritize: 13,
  sktpg: 14,
  techStack: 15,
  similar: 16,
  versus: 17,
  synergies: 18,
  connections: 19,
  combinator: 20,
  docsQuality: 21,
  maintenance: 22,
  license: 23,
  diff: 24,
  fitsStack: 25,
  askRepo: 26,
  canvas: 27,
};
// Frameworks lenses: one report per framework, each run on its own.
const FRAMEWORKS = {
  systems: SYSTEMS_FRAMEWORKS,
  ideate: IDEATE_FRAMEWORKS,
  prioritize: HEURISTICS_FRAMEWORKS,
};
// Lenses started with one message, and the status shown until the worker answers.
const ONE_SHOT = {
  deepDive: 'DEEP_DIVE',
  synergies: 'SYNERGIES',
  sktpg: 'SKTPG',
  docsQuality: 'DOCS_QUALITY',
  maintenance: 'MAINTENANCE',
  fitsStack: 'FITS_STACK',
};
// Tabs whose state the background worker writes into the session.
const LIVE_TABS = [...Object.keys(FRAMEWORKS), ...Object.keys(ONE_SHOT), 'askRepo', 'versus', 'combinator'];

const put = (name, html) => {
  $(`t${TAB_OF[name]}`).innerHTML = html;
};

/** Draw a lens tab from the session's state, or from `state` for a local view. */
function draw(name) {
  drawState(name, lastData[name]);
}

function drawState(name, state) {
  if (name in FRAMEWORKS) return put(name, core('framework', name, state || { active: '', runs: {} }));
  if (name === 'askRepo') return void drawAsk(state);
  if (name === 'sktpg') {
    showSktpgTab();
    if (!sktpgEnabled) return put(name, '');
  }
  put(name, core(name, state, lastData.repoId, name === 'combinator' ? lastData.retag : undefined));
  if (name === 'deepDive') {
    watchDive(state?.status);
    moodVee(state?.status);
    if (!state?.status) checkRunner();
    startQuiz(state?.feynman?.questions || []);
  }
  if (name === 'versus' && !state?.status) drawVersusChips();
}

function start(name) {
  send(ONE_SHOT[name]);
  drawState(name, { status: name === 'synergies' ? 'running' : 'fetching' }); // optimistic
}

// "Check your understanding", under a finished deep dive: reveal, grade yourself, next. The result
// is saved only once every question is graded.
let quiz = null; // { questions, grades }

function startQuiz(questions) {
  quiz = { questions: questions.map((q) => pick(q, ['q', 'a'])), grades: [] };
  if (questions.length) drawQuiz(false);
}

function drawQuiz(open) {
  const { questions, grades } = quiz;
  const host = $('dd-understand-check');
  if (host)
    host.innerHTML = core('quizCard', questions[grades.length], grades.length, questions.length, open);
}

async function gradeQuiz(btn) {
  const grade = btn.dataset.uc;
  if (grade === 'reveal') return drawQuiz(true);
  quiz.grades.push(grade);
  if (quiz.grades.length < quiz.questions.length) return drawQuiz(false);
  const { record, html } = core('quizDone', quiz.questions, quiz.grades, new Date().toISOString());
  const host = $('dd-understand-check');
  host.innerHTML = html;
  try {
    await setMastery(lastData.repoId, record);
    host.querySelector('.uc-saved').hidden = false;
  } catch (err) {
    console.error('[mastery] save failed', err);
  }
}

// The Canvas tab: an interactive Blueprint of the deep dive's atoms and lineage. It is built the
// first time the tab is opened with a deep dive at hand, and then stays.
async function drawCanvas() {
  const host = document.querySelector('#t27 .canvas-host');
  const deepDive = lastData?.deepDive;
  if (host.dataset.mounted) return;
  if (!deepDive?.atoms?.length) {
    host.innerHTML =
      '<div class="dd-cta">Run <b>Deep Dive</b> first — the Blueprint is built from its atoms &amp; lineage.</div>';
    return;
  }
  host.dataset.mounted = '1'; // before the first await, so two calls cannot both build it
  try {
    await mountBlueprint(host, lastData.repoId, deepDive);
  } catch (err) {
    delete host.dataset.mounted;
    console.error('[canvas] render failed', err);
  }
}

async function mountBlueprint(host, repoId, deepDive) {
  let scene = await getScene('repo:' + hashId(repoId));
  if (!scene) {
    scene = buildBlueprintScene({ deepDive, repoId, title: repoId, scanAt: lastData.saved_at || null });
    await saveScene(scene);
  }
  const engine = mountCanvas(host, scene, { onChange: (s) => saveScene(s).catch(() => {}) });
  host.insertAdjacentHTML('beforeend', core('canvasBar'));
  const [tour, excalidraw, svg] = host.querySelectorAll('.canvas-export-bar button');
  let running = null;
  tour.onclick = () => {
    running?.exit(); // never two tours at once
    running = startTour({
      host,
      engine,
      steps: buildTour(engine.getScene(), { roots: deepDive.lineage?.roots || [] }),
      autoplay: false,
    });
  };
  excalidraw.onclick = () =>
    download(`${slugify(repoId)}.excalidraw`, 'application/json', toExcalidraw(engine.getScene()));
  svg.onclick = () => download(`${slugify(repoId)}.svg`, 'image/svg+xml', toCanvasSvg(engine.getScene()));
}

/** Ping the deeper-scan runner and show its status in the Deep Dive tab. Best-effort. */
async function checkRunner() {
  const { runnerUrl } = await chrome.storage.local.get('runnerUrl');
  const s = await pingRunner(runnerUrl);
  const el = $('dd-runner');
  if (!el) return;
  el.className = 'dd-runner ' + (s.ok ? 'on' : 'off');
  el.innerHTML = core('runner', s);
}

/** Show a finished framework report, or run it. */
function openFramework(chip) {
  const tab = Number(chip.closest('.tab-content').id.slice(1));
  const name = Object.keys(FRAMEWORKS).find((n) => TAB_OF[n] === tab);
  const lens = lastData[name];
  const missing = FRAMEWORKS[name].map((f) => f.key).filter((k) => !lens?.runs?.[k]);
  const fw = chip.dataset.fw;
  if (!fw) send(name.toUpperCase(), { frameworks: missing });
  else if (lens?.runs?.[fw]?.status === 'done') drawState(name, { ...lens, active: fw });
  else send(name.toUpperCase(), { frameworks: [fw] });
}

/** The button exists only while its row of tabs is shown. */
function showSktpgTab() {
  if ($('tab-sktpg')) $('tab-sktpg').style.display = sktpgEnabled ? '' : 'none';
}

chrome.storage.local.get('sktpgEnabled', ({ sktpgEnabled: on }) => {
  sktpgEnabled = on !== false; // undefined (fresh install) → on
  showSktpgTab();
});

// Live updates. Only a tab whose own state changed is drawn again, so a lens finishing elsewhere
// never wipes a question being typed.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && 'sktpgEnabled' in changes) {
    sktpgEnabled = changes.sktpgEnabled.newValue !== false;
    showSktpgTab();
    if (lastData) draw('sktpg');
  }
  const { newValue: now, oldValue: before = {} } = (area === 'session' && changes[sessionKey]) || {};
  if (!now || !lastData) return;
  lastData = now;
  watchLenses(now);
  const changed = (k) => JSON.stringify(now[k]) !== JSON.stringify(before[k]);
  for (const name of LIVE_TABS) {
    if (changed(name) || (name === 'combinator' && changed('retag'))) draw(name);
  }
  if ($('t27').classList.contains('active')) drawCanvas(); // the deep dive it waited for may be there
  countRuns(now, before);
});

// Run-all: fire every on-demand lens at once and count the ones that finish.
let runAll = null; // { total, left: Map of lens → reports still to come }

function runAllLenses() {
  if (!lastData) return;
  const lenses = [
    'deepDive',
    'synergies',
    'systems',
    'ideate',
    'prioritize',
    ...(sktpgEnabled ? ['sktpg'] : []),
  ];
  runAll = {
    total: lenses.length,
    left: new Map(lenses.map((n) => [n, new Set(FRAMEWORKS[n]?.map((f) => f.key) ?? [''])])),
  };
  showProgress();
  for (const name of lenses) {
    if (name in FRAMEWORKS) send(name.toUpperCase(), { frameworks: FRAMEWORKS[name].map((f) => f.key) });
    else start(name);
  }
}

function countRuns(now, before) {
  if (!runAll) return;
  const finished = (d, name, fw) => /^(done|error)$/.test((fw ? d[name]?.runs?.[fw] : d[name])?.status);
  for (const [name, left] of runAll.left) {
    for (const fw of left) if (finished(now, name, fw) && !finished(before, name, fw)) left.delete(fw);
    if (!left.size) runAll.left.delete(name);
  }
  showProgress();
}

function showProgress() {
  if (runAll && $('lens-progress'))
    $('lens-progress').textContent = runAll.left.size
      ? `${runAll.total - runAll.left.size}/${runAll.total}`
      : '✓';
}

// ─── Library-grounded tabs ───────────────────────────────────────────────────

async function drawSimilar(d) {
  put(
    'similar',
    '<div class="dd-progress"><span class="dot"></span>Finding similar repos in your library…</div>'
  );
  const similar = await findSimilar(d).catch(() => []);
  put('similar', core('similar', similar, d.repoId, 'tab'));
  if ($('library-block')) $('library-block').innerHTML = core('similar', similar, d.repoId, 'block');
}

async function drawVersusChips() {
  const similar = await findSimilar(lastData).catch(() => []);
  if ($('vs-chips')) $('vs-chips').innerHTML = core('similar', similar, lastData.repoId, 'chips');
}

function startVersus() {
  const competitor = $('vs-input').value.trim();
  if (!competitor) return;
  send('VERSUS', { competitor });
  drawState('versus', { status: 'fetching', a: lastData.repoId, b: competitor }); // optimistic
}

function startCombinator() {
  const mode = document.querySelector('input[name="cb-mode"]:checked')?.value || 'repo';
  const wildness = (Number($('cb-wildness').value) || 0) / 100;
  send('COMBINATOR', { mode, wildness });
  drawState('combinator', { status: 'running', results: [], mode, wildness }); // optimistic
}

function pinIdea(btn) {
  const c = lastData.combinator?.results?.[Number(btn.dataset.idx)];
  if (!c) return;
  chrome.runtime.sendMessage({
    type: 'PIN_IDEA',
    sessionKey,
    idea: {
      title: c.title,
      pitch: c.pitch,
      sources: c.repoIds,
      novelty: c.novelty,
      feasibility: c.feasibility,
    },
  });
  btn.textContent = '★ pinned';
  btn.disabled = true;
  btn.classList.add('pinned');
}

function drawLicense(license) {
  put('license', '<div class="dd-progress"><span class="dot"></span>Checking your library…</div>');
  allLicenses()
    .then((repos) =>
      put(
        'license',
        core(
          'license',
          license,
          repos.map(({ repoId, license: l }) => ({ repoId, license: l }))
        )
      )
    )
    .catch(() => put('license', '<p style="color:var(--text-muted)">Could not load library licenses.</p>'));
}

// Connections: a walkable map. `trail` is the path of repos walked so far.
let trail = [];
let ego = null;

async function walkTo(next) {
  trail = next;
  put('connections', core('connections', next, 'loading'));
  const graph = await getEgoGraph(next.at(-1)).catch(() => null);
  if (trail !== next) return; // walked on while this one loaded
  ego = graph;
  put('connections', core('connections', next, graph));
}

function openNode(id) {
  const nb = ego?.neighbors.find((n) => String(n.id) === id);
  if (!nb) return; // center node — already focused
  if (nb.kind === 'idea') {
    const host = $(`t${TAB_OF.connections}`);
    const panel =
      host.querySelector('.cn-idea-detail') ??
      host.appendChild(Object.assign(document.createElement('div'), { className: 'cn-idea-detail' }));
    const name = document.createElement('b');
    name.textContent = nb.name;
    panel.replaceChildren(name, ` — ${nb.pitch || 'a pinned idea'}`);
  } else if (nb.repoId) {
    walkTo([...trail, nb.repoId]); // walk: re-center on the analyzed repo
  } else {
    window.open(
      `https://github.com/search?q=${encodeURIComponent(nb.name)}&type=repositories`,
      '_blank',
      'noopener'
    );
  }
}

// ─── Ask This Repo ───────────────────────────────────────────────────────────

async function drawAsk(ask = {}) {
  const key = `repolens_ask_${lastData.repoId}`;
  const { pending } = ask;
  let history = ask.history || [];
  // Load persisted history when session is fresh (no history yet, no pending)
  if (!history.length && !pending && lastData.repoId) {
    try {
      history = (await chrome.storage.local.get(key))[key] || [];
    } catch {
      /* start empty */
    }
  }
  put(
    'askRepo',
    core(
      'ask',
      pick(lastData, [
        'repoId',
        'alternatives',
        'red_flags',
        'health',
        'license',
        'capabilities',
        'language',
      ]),
      { history, pending }
    )
  );
  // Scroll the last answer into view when a new one arrives.
  if (pending && pending.status !== 'thinking') {
    $(`t${TAB_OF.askRepo}`)
      .querySelector('.ask-qa:last-child')
      ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
}

function sendQuestion() {
  const input = $('ask-input');
  const question = input.value.trim();
  if (!question || $('ask-send').disabled) return;
  input.value = '';
  input.disabled = true;
  $('ask-send').disabled = true;
  chrome.runtime.sendMessage({ type: 'ASK_REPO', sessionKey, question });
}

async function clearQuestions() {
  if (!lastData.repoId) return;
  await chrome.storage.local.remove(`repolens_ask_${lastData.repoId}`);
  await chrome.storage.session.set({
    [sessionKey]: { ...(await readSession()), askRepo: { history: [], pending: null } },
  });
}

// ─── Decision Log control (on the verdict tab) ───────────────────────────────

let choice = null; // the decision picked but not necessarily saved

function drawDecisionBadge(dec) {
  const badge = $('decision-badge');
  const view = core('badge', dec);
  badge.className = view ? 'decision-badge visible' : 'decision-badge';
  if (view) {
    badge.textContent = view.text;
    badge.style.cssText = view.style;
    badge.title = view.title;
  }
  $('vd-decision-preview').innerHTML = core('decision', dec, Date.now());
}

async function drawDecision(d) {
  if (!d.repoId) return;
  const existing = await getDecision(d.repoId).catch(() => null);
  drawDecisionBadge(existing);
  const block = document.createElement('div');
  block.className = 'dl-block';
  block.innerHTML = core('decisionControl', existing);
  $('vd-decision-anchor').append(block);
  choice = existing?.decision || null;
}

function chooseDecision(key) {
  choice = choice === key ? null : key;
  for (const b of document.querySelectorAll('.dl-btn'))
    b.className = b.dataset.dl === choice ? `dl-btn selected-${choice}` : 'dl-btn';
}

async function saveChoice() {
  if (!choice) return;
  const dec = {
    repoId: lastData.repoId,
    decision: choice,
    note: $('dl-note').value,
    timestamp: new Date().toISOString(),
  };
  try {
    await saveDecision(dec);
  } catch {
    return;
  } // best-effort
  drawDecisionBadge(dec);
  const msg = $('dl-saved-msg');
  msg.textContent = '✓ Saved';
  setTimeout(() => {
    msg.textContent = '';
  }, 1800);
  const block = document.querySelector('.dl-block');
  if (!$('dl-clear'))
    msg.before(
      Object.assign(document.createElement('button'), {
        className: 'dl-clear',
        id: 'dl-clear',
        textContent: 'Clear',
      })
    );
  // Offer integration steps for Adopt decisions.
  if (dec.decision === 'adopt' && !block.querySelector('.dl-integrate')) {
    const more = document.createElement('div');
    more.className = 'dl-integrate';
    more.innerHTML =
      '<button class="dl-integrate-btn" title="Ask AI to generate a quick integration checklist for this repo">✦ Get integration steps</button><div class="dl-integrate-result"></div>';
    block.append(more);
  }
}

async function clearChoice() {
  await clearDecision(lastData.repoId).catch(() => {});
  drawDecisionBadge(null);
  chooseDecision(choice); // picking the current choice again clears it
  $('dl-note').value = '';
  $('dl-clear')?.remove();
}

async function askIntegration(btn) {
  const result = btn.parentElement.querySelector('.dl-integrate-result');
  btn.disabled = true;
  btn.textContent = 'Generating…';
  try {
    const resp = await chrome.runtime.sendMessage({
      type: 'ASK_CACHED',
      question: `Give me a concise 4–5 step integration checklist for ${lastData.repoId}. Include install command, minimal config, and the first meaningful usage. Be specific, not generic.`,
      analysis: lastData,
    });
    result.textContent = resp?.ok ? resp.answer : resp?.error || 'Could not generate steps.';
  } catch {
    result.textContent = 'Could not reach the extension.';
  } finally {
    btn.remove();
  }
}

// ─── Tabs ────────────────────────────────────────────────────────────────────

const TAB_SLUGS = {
  9: 'verdict',
  0: 'eli5',
  1: 'technical',
  2: 'use-cases',
  3: 'skip-if',
  4: 'enables',
  5: 'pros-cons',
  6: 'alternatives',
  7: 'health',
  8: 'red-flags',
  15: 'tech-stack',
  10: 'deep-dive',
  11: 'systems',
  12: 'ideate',
  13: 'prioritize',
  14: 'sktpg',
  21: 'docs',
  22: 'maintenance',
  23: 'license',
  24: 'diff',
  25: 'stack-fit',
  26: 'ask',
  16: 'similar',
  17: 'versus',
  18: 'synergies',
  19: 'connections',
  20: 'combine',
  27: 'canvas',
};
const SLUG_TO_TAB = Object.fromEntries(Object.entries(TAB_SLUGS).map(([k, v]) => [v, Number(k)]));

let activeTab = null;
let noted = []; // tabs the "Worth noting" box points to

/** Show the tabs of an act under the row of acts. */
function drawTabRow(act) {
  const row = $('act-subnav');
  row.dataset.act = act || '';
  row.innerHTML = core('subnav', act);
  for (const tab of noted) {
    row
      .querySelector(`[data-tab="${tab}"]`)
      ?.append(Object.assign(document.createElement('span'), { className: 'tab-badge' }));
  }
  showSktpgTab();
  showProgress();
}

function show(n, { updateHash = true } = {}) {
  if (activeTab !== null) scrolls.set(activeTab, window.scrollY);
  const fade = activeTab !== null && activeTab !== n && !calm.matches && document.startViewTransition;
  if (fade) document.startViewTransition(() => switchTo(n, updateHash));
  else switchTo(n, updateHash);
}

function switchTo(n, updateHash) {
  const act = actForTab(n);
  for (const c of document.querySelectorAll('.tab-content')) c.classList.toggle('active', c.id === `t${n}`);
  for (const b of document.querySelectorAll('.act-tab')) b.classList.toggle('active', b.dataset.act === act);
  if ($('act-subnav').dataset.act !== act) drawTabRow(act);
  for (const b of document.querySelectorAll('.tab-btn'))
    b.classList.toggle('active', Number(b.dataset.tab) === n);
  activeTab = n;
  restoreScroll(n);
  requestAnimationFrame(() => {
    document
      .querySelector('#act-subnav .tab-btn.active, #act-nav .act-tab.active')
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: calm.matches ? 'auto' : 'smooth' });
  });

  if (n === TAB_OF.canvas) drawCanvas();
  if (n === TAB_OF.connections && lastData?.repoId) walkTo([lastData.repoId]); // pull fresh on each open
  if (!updateHash) return;
  if (TAB_SLUGS[n]) history.replaceState(null, '', `#${TAB_SLUGS[n]}`);
  if (lastData?.repoId) chrome.storage.local.set({ [`repolens_tab_${lastData.repoId}`]: n }).catch(() => {});
}

// Each tab keeps its own scroll position.
const scrolls = new Map();
let scrollFrame = 0;
let restoring = false;

addEventListener(
  'scroll',
  () => {
    if (activeTab === null || restoring || scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      if (!restoring) scrolls.set(activeTab, window.scrollY);
    });
  },
  { passive: true }
);

function restoreScroll(n) {
  if (!scrolls.has(n)) return;
  restoring = true;
  requestAnimationFrame(() => {
    const max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    window.scrollTo({ top: Math.min(scrolls.get(n), max), left: 0, behavior: 'instant' });
    requestAnimationFrame(() => {
      restoring = false;
    });
  });
}

// Scan explainers: a styled "when to use / skip" tooltip on each on-demand scan button, shown on
// hover OR keyboard focus.
function initScanTips() {
  const tip = $('scan-tip');
  const nav = $('act-subnav');

  const showFor = (btn) => {
    const html = core('tip', btn.dataset.tab);
    if (!html) return;
    tip.innerHTML = html;
    const r = btn.getBoundingClientRect();
    tip.style.visibility = 'hidden';
    tip.classList.add('show');
    const tw = tip.offsetWidth,
      th = tip.offsetHeight;
    let left = r.left;
    if (left + tw > window.innerWidth - 8) left = window.innerWidth - tw - 8;
    let top = r.bottom + 6;
    if (top + th > window.innerHeight - 8) top = r.top - th - 6;
    tip.style.left = `${Math.max(8, left)}px`;
    tip.style.top = `${Math.max(8, top)}px`;
    tip.style.visibility = '';
    tip.setAttribute('aria-hidden', 'false');
  };
  const hide = () => {
    tip.classList.remove('show');
    tip.setAttribute('aria-hidden', 'true');
  };
  const on = (event, fn) =>
    nav.addEventListener(event, (e) => {
      const b = e.target.closest('.tab-btn[data-tab]');
      if (b) fn(b);
    });

  on('mouseover', showFor);
  on('mouseout', hide);
  on('focusin', showFor);
  nav.addEventListener('focusout', hide);
}

// "?" Guide overlay: explains scanning, the tabs, every lens, the Library and the keyboard map.
// A pulse dot marks it until first opened (guideSeen flag).
function initGuide() {
  $('guide-lenses').innerHTML = core('guide');
  chrome.storage.local.get('guideSeen', ({ guideSeen }) => {
    if (!guideSeen) $('guide-dot').hidden = false;
  });
  $('guide-veil').addEventListener('click', (e) => {
    if (e.target === e.currentTarget) toggleGuide(false);
  });
}

function toggleGuide(open = !$('guide-veil').classList.contains('open')) {
  $('guide-veil').classList.toggle('open', open);
  if (!open) return;
  $('guide-dot').hidden = true;
  chrome.storage.local.set({ guideSeen: true });
}

const CURRENT_VERSION = '3.1.0';
chrome.storage.local.get('seenVersion', ({ seenVersion }) => {
  if (seenVersion !== CURRENT_VERSION) $('whats-new-dot').hidden = false;
});

// ─── Copy / Export / Boards ──────────────────────────────────────────────────

async function copyWithFlash(btn, text, done = 'Copied ✓') {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  } // clipboard blocked
  const label = btn.textContent;
  if (label === done) return; // still flashing from the last click
  btn.textContent = done;
  setTimeout(() => {
    btn.textContent = label;
  }, 1500);
}

function download(name, type, text) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Go to the open Library tab, or open one. */
async function openLibrary() {
  const url = chrome.runtime.getURL('library.html');
  const [open] = await chrome.tabs.query({ url });
  if (!open) return page('library.html');
  await chrome.tabs.update(open.id, { active: true });
  await chrome.windows.update(open.windowId, { focused: true });
}

function labelBoardButton(cols, repoId) {
  $('add-to-board').textContent = cols.some((c) => collectionContains(c, repoId)) ? '✓ Board' : '+ Board';
}

let boardPop = null;

function closeBoards() {
  boardPop?.remove();
  boardPop = null;
  document.removeEventListener('click', onBoardsOutside, true);
  document.removeEventListener('keydown', onBoardsKey, true);
}
function onBoardsOutside(e) {
  if (!boardPop?.contains(e.target) && !e.target.closest('#add-to-board')) closeBoards();
}
function onBoardsKey(e) {
  if (e.key === 'Escape') closeBoards();
}

async function toggleBoards(anchor) {
  if (boardPop) {
    closeBoards();
    return;
  }
  const { repoId } = lastData ?? {};
  if (!repoId) return;
  let cols = sortedCollections(await listCollections().catch(() => []));
  const pop = document.createElement('div');
  pop.className = 'boards-pop';
  pop.innerHTML = core('boards', cols, repoId);
  document.body.appendChild(pop);

  const r = anchor.getBoundingClientRect();
  const left = Math.min(window.scrollX + r.left, window.scrollX + window.innerWidth - pop.offsetWidth - 12);
  pop.style.top = `${window.scrollY + r.bottom + 6}px`;
  pop.style.left = `${Math.max(window.scrollX + 8, left)}px`;
  boardPop = pop;

  pop.addEventListener('click', async (e) => {
    const row = e.target.closest('.bp-row');
    if (row?.id === 'bp-open-lib') {
      page('library.html');
      closeBoards();
      return;
    }
    const col = cols.find((c) => c.id === row?.dataset.id);
    if (!col) return;
    const updated = toggleRepoInCollection(col, repoId, { now: new Date().toISOString() });
    cols = cols.map((c) => (c === col ? updated : c));
    try {
      await saveCollection(updated);
    } catch {
      /* best-effort */
    }
    row.querySelector('.bp-check').textContent = collectionContains(updated, repoId) ? '✓' : '';
    labelBoardButton(cols, repoId);
  });
  setTimeout(() => {
    document.addEventListener('click', onBoardsOutside, true);
    document.addEventListener('keydown', onBoardsKey, true);
  }, 0);
}

function shareVerdict() {
  const encoded = encodeShareCard({ ...lastData, fitLevel: deriveFit(lastData).level });
  if (encoded) page(`share.html#${encoded}`);
}

async function copyVerdict(btn) {
  btn.disabled = true;
  await copyWithFlash(btn, verdictCopyText(lastData), '✓ Copied');
  setTimeout(() => {
    btn.disabled = false;
  }, 1500);
}

function toggleDependencies(btn) {
  const open = $('ts-full').classList.toggle('open');
  btn.textContent = `${open ? '▾ Hide' : '▸ Show all'} ${lastData.dependencies.length} dependencies`;
}

// ─── Clicks ──────────────────────────────────────────────────────────────────

// By the clicked element's id. The ones marked with `need` wait for an analysis.
const need = (fn) => (el) => {
  if (lastData) fn(el);
};
const CLICKS = {
  'dd-run': () => start('deepDive'),
  'syn-run': () => start('synergies'),
  'sk-run': () => start('sktpg'),
  'dq-run': () => start('docsQuality'),
  'maint-run': () => start('maintenance'),
  'fs-run': () => start('fitsStack'),
  'vs-run': startVersus,
  'vs-retry': () => drawState('versus', null),
  'vs-again': () => drawState('versus', null),
  'cb-run': () => ($('cb-wildness') ? startCombinator() : drawState('combinator', null)),
  'cb-change': () => drawState('combinator', null),
  'cb-retag': () => {
    chrome.runtime.sendMessage({ type: 'TAG_LIBRARY', sessionKey });
    drawState('combinator', null); // stay here; retag progress arrives through the session
  },
  'ts-more': toggleDependencies,
  'ask-send': sendQuestion,
  'ask-clear': clearQuestions,
  'dl-save': saveChoice,
  'dl-clear': clearChoice,
  'v-copy': copyVerdict,
  'v-share': shareVerdict,
  'diff-rescan-now': rescan,
  'rerun-fresh': rescan,
  'run-all-lenses': runAllLenses,
  'open-library': openLibrary,
  'guide-library': () => page('library.html'),
  'guide-settings': () => chrome.runtime.openOptionsPage(),
  'settings-btn': () => chrome.runtime.openOptionsPage(),
  'open-guide': () => toggleGuide(true),
  'guide-close': () => toggleGuide(false),
  'whats-new-btn': () => {
    chrome.storage.local.set({ seenVersion: CURRENT_VERSION });
    $('whats-new-dot').hidden = true;
    page('whats-new.html');
  },
  'open-palette': () =>
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true })),
  'add-to-board': (btn) => toggleBoards(btn),
  'copy-url': need((btn) => copyWithFlash(btn, sourceUrl(lastData.platform, lastData.repoId))),
  'copy-md': need((btn) => copyWithFlash(btn, toMarkdown(lastData))),
  'copy-slack': need((btn) => copyWithFlash(btn, toSlackPost(lastData, deriveFit(lastData).level))),
  'export-scaffold': need(async () => {
    const decision = await getDecision(lastData.repoId).catch(() => null);
    download(`${slugify(lastData.repoId)}-scaffold.md`, 'text/markdown', toScaffold(lastData, decision));
  }),
  'export-html': need(() =>
    download(
      `repolens-${slugify(lastData.repoId)}-${new Date().toISOString().slice(0, 10)}.html`,
      'text/html',
      toHtml(lastData)
    )
  ),
  'retry-btn': (btn) => {
    if (!retryContext) {
      location.reload();
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Retrying…';
    // Re-run the analysis into this same session, then reload to pick up its loading state.
    rerun(retryContext);
  },
};

// Everything else, by selector.
const CLICKS_ON = {
  '[data-jump]': (el) => {
    show(Number(el.dataset.jump));
    if (el.matches('.hl-row'))
      $(`t${el.dataset.jump}`).scrollIntoView({ behavior: calm.matches ? 'auto' : 'smooth', block: 'start' });
  },
  '.act-tab': (el) => show(tabsForAct(el.dataset.act)[0]),
  '[data-uc]': gradeQuiz,
  '.tab-btn[data-tab]': (el) => show(Number(el.dataset.tab)),
  '.lens-chip': openFramework,
  '.alt-scan-btn': scanAlternative,
  '.dl-btn': (el) => chooseDecision(el.dataset.dl),
  '.dl-integrate-btn': askIntegration,
  '.cb-pin': pinIdea,
  '.vs-chip': (el) => {
    $('vs-input').value = el.dataset.repo;
  },
  '.ask-sug': (el) => {
    $('ask-input').value = el.textContent;
    $('ask-input').focus();
  },
  '.cn-crumb': (el) => {
    const i = Number(el.dataset.crumb);
    if (i < trail.length - 1) walkTo(trail.slice(0, i + 1));
  },
  '.cn-node': (el) => openNode(el.dataset.node),
};

document.addEventListener('click', (e) => {
  const menu = document.querySelector('.action-menu');
  if (menu.open && (!menu.contains(e.target) || e.target.closest('.export-btn'))) menu.open = false;
  const byId = e.target.closest('[id]');
  if (byId && Object.hasOwn(CLICKS, byId.id)) return void CLICKS[byId.id](byId);
  for (const [selector, fn] of Object.entries(CLICKS_ON)) {
    const el = e.target.closest(selector);
    if (el) return void fn(el);
  }
});

// ─── Keyboard ────────────────────────────────────────────────────────────────

// Shortcuts that need an analysis on the page.
const KEYS = {
  f: () => $('rerun-fresh').click(),
  u: () => $('copy-url').click(),
  m: () => $('copy-md').click(),
  d: () => show(10),
  a: () => {
    show(26);
    setTimeout(() => $('ask-input')?.focus(), 50);
  },
  b: () => $('add-to-board').click(),
  v: () => show(9),
  e: () => show(0),
  h: () => show(7),
  o: () => chrome.tabs.create({ url: sourceUrl(lastData.platform, lastData.repoId) }),
};

document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (e.key === 'Enter' && t.id === 'vs-input') return startVersus();
  if (e.key === 'Enter' && t.id === 'ask-input' && !e.shiftKey) {
    e.preventDefault();
    return sendQuestion();
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  if (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable) return;

  if (e.key === '?') return toggleGuide();
  if (e.key === 'Escape') return toggleGuide(false);
  if (e.key === 'r' && retryContext && !$('retry-btn').disabled) {
    e.preventDefault();
    return $('retry-btn').click();
  }
  if (e.key === 'l') {
    e.preventDefault();
    return openLibrary();
  }
  if (lastData && Object.hasOwn(KEYS, e.key)) {
    e.preventDefault();
    return KEYS[e.key]();
  }

  // ← → cycle through every tab, act by act; 1–9 jump to the first nine.
  const tabs = ACTS.flatMap((a) => a.tabs).filter((n) => n !== TAB_OF.sktpg || sktpgEnabled);
  const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!lastData) return;
  if (step) show(tabs[(tabs.indexOf(activeTab) + step + tabs.length) % tabs.length]);
  else if (/^[1-9]$/.test(e.key)) show(tabs[e.key - 1]);
});

// ─── Command palette ─────────────────────────────────────────────────────────

// What each palette entry runs; the entries themselves are in core/output_tab.blood.
const COMMANDS = {
  show,
  lens: (name) => {
    show(TAB_OF[name]);
    start(name);
  },
  runAll: runAllLenses,
  click: (id) => $(id)?.click(),
  page,
  source: () => chrome.tabs.create({ url: sourceUrl(lastData.platform, lastData.repoId) }),
  settings: () => chrome.runtime.openOptionsPage(),
};

async function setupPalette(data) {
  const saved = (await scrollPoints()).map((p) =>
    pick(p.payload, ['repoId', 'saved_at', 'description', 'category'])
  );
  initPalette(
    core('commands', saved, data.repoId).map((c) => ({ ...c, action: () => COMMANDS[c.run](c.arg) }))
  );
}

// ─── Save status ─────────────────────────────────────────────────────────────

/** Follow the save in the badge until it settles, or for 20 seconds. */
async function watchSaveStatus(data) {
  const badge = document.querySelector('.saved-badge');
  const skipped = data.saved === 'skipped' || data.autoSave === false;
  badge.style.display = skipped ? 'none' : 'flex';
  if (skipped) return;

  const paint = (text, color, border, background) => {
    badge.textContent = text;
    Object.assign(badge.style, { color, borderColor: border, background });
  };
  /** Shows the state; true once it is final. */
  const apply = (d) => {
    if (d?.saved === true) paint('✦ Saved to your library', '#4ade80', '#16a34a40', '#0d1f12');
    else if (d?.saved === false)
      paint(`Not saved${d.saveError ? ` (${d.saveError})` : ''}`, '#fbbf24', '#ca8a0440', '#ca8a0415');
    else return false;
    return true;
  };
  if (apply(data)) return;
  badge.textContent = 'Saving…';
  for (const deadline = Date.now() + 20_000; Date.now() <= deadline; ) {
    await sleep(400);
    if (apply(await readSession())) return;
  }
  apply({ saved: false, saveError: data.saveError });
}

$('act-nav').innerHTML = core('acts');
initScanTips();
initGuide();
init();
