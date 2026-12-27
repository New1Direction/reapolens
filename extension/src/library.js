// Library Home — a triage grid over every analyzed repo. Rows merge the saved library
// (IndexedDB) with the local analysis cache (so repos scanned with auto-save off still
// show), and each card manages its repo: click to reopen the saved analysis, hover for
// re-scan / source / remove actions.
//
// This file is the DOM, its events and chrome.*. The markup, tables, exports and wording are
// in Blood: core/library_page.blood and core/library_tables.blood.

import { call } from './core/bridge.js';
import {
  scrollPoints,
  deleteRepo,
  deleteSnapshots,
  exportStores,
  importStores,
  clearLibrary,
  listCollections,
  saveCollection,
  deleteCollection,
  listDecisions,
  saveDecision,
  clearDecision,
  listAllSnapshots,
  getLibraryGraph,
  getScene,
  saveScene,
  saveRepo,
  deleteScene,
  getAllMastery,
} from './store.js';
import { introStageA, shouldOfferMilestone, milestoneSteps, COPY } from './onboarding.js';
import { startCoachmark } from './coachmark.js';
import { DEMO_REPO, demoScene, isDemo, withoutDemo } from './demo-repo.js';
import { buildLibraryScene } from './library-scene.js';
import { layoutCorkboard } from './canvas-layout.js';
import { mountCanvas } from './canvas-engine.js';
import { rankRepos } from './store/search.js';
import {
  makeCollection,
  validateCollectionName,
  addRepoToCollection,
  toggleRepoInCollection,
  collectionContains,
  sortedCollections,
  removeRepoFromCollection,
  nextColor,
} from './collections.js';
import {
  listCached,
  removeCached,
  openCachedAnalysis,
  importCache,
  clearCache,
  removeAskHistory,
  clearAskHistory,
} from './cache.js';
import { libraryRows, mergeRows, sortRows, filterRows, sourceUrl } from './library-data.js';
import { buildBackup, validateBackup, summarizeBackup, backupFilename } from './backup.js';
import { initTheme } from './theme.js';
import { veeSvg } from './mascot.js';
import { initPalette } from './palette.js';
import { escapeHtml as esc } from './safe-html.js';
import {
  loadRubric,
  saveRubric,
  saveEval,
  clearEval,
  listEvals,
  computeScore,
  DEFAULT_RUBRIC,
} from './evaluations.js';
import { applyFilters } from './library-filters.js';
// Vendored animation libs (local ES modules — never CDN; the MV3 CSP forbids remote scripts).
import confetti from '../vendor/confetti.mjs';
import { autoAnimate } from '../vendor/auto-animate.mjs';
import { CountUp } from '../vendor/countup.mjs';

// Honour the user's chosen theme on this standalone page (sets <html data-theme>).
initTheme();

// Respect the OS "reduce motion" setting, and tell the service worker, which cannot read it.
const prefersReducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
chrome.storage.local.set({ reduceMotion: prefersReducedMotion() });

// A restrained confetti burst, fired when a repo is marked "Adopt". Origin is
// optional (defaults to centre); particle count is deliberately small. No-op
// under reduced-motion.
function celebrateAdopt(origin) {
  if (prefersReducedMotion()) return;
  try {
    confetti({
      particleCount: 36,
      spread: 52,
      startVelocity: 28,
      ticks: 120,
      scalar: 0.85,
      origin: origin || { x: 0.5, y: 0.35 },
      disableForReducedMotion: true,
    });
  } catch {
    /* confetti is decorative — never let it break a decision save */
  }
}

// Translate a DOM element's centre into confetti's normalized {x,y} origin.
function originFromEl(el) {
  if (!el || typeof el.getBoundingClientRect !== 'function') return undefined;
  const r = el.getBoundingClientRect();
  if (!r.width && !r.height) return undefined;
  return {
    x: (r.left + r.width / 2) / window.innerWidth,
    y: (r.top + r.height / 2) / window.innerHeight,
  };
}

const MAX_BACKUP_BYTES = 50 * 1024 * 1024; // refuse absurd import files before parsing
const SAVED_FILTERS_KEY = 'repolens_saved_filters';

const $ = (id) => document.getElementById(id);
const core = (fn, ...args) => call(`library.${fn}`, ...args);
const page = (path) => chrome.tabs.create({ url: chrome.runtime.getURL(path) });
const nowIso = () => new Date().toISOString();
const plural = (n, noun) => `${n} ${noun}${n === 1 ? '' : 's'}`;

/** Fill a panel, or hide it when there is nothing to show. */
function fill(host, html) {
  if (!host) return;
  host.classList.toggle('hidden', !html);
  host.innerHTML = html;
}

let allRows = [];
let slimRows = []; // allRows without the text only a search reads
let cacheByRepo = new Map(); // repoId → full cached analysis (instant reopen)
let decisionMap = new Map(); // repoId → decision payload
const state = {
  query: '',
  sort: 'fit',
  capability: '',
  collection: '',
  decision: '',
  lang: '',
  view: 'list',
  mastery: '',
  review: false,
};

// Mastery records (repoId → { level, ... }), loaded once in init. Drives the header line and
// the level filter.
let masteryMap = {};

// NL filter state: when the user types ?query, the AI returns a ranked list of IDs.
let nlFilter = null; // null | { question, ids: string[], error?: string }

// Collections ("Boards") — user-curated groups of repos. Loaded once on init,
// kept in memory, and persisted per-change. `collection` in state holds the id of
// the active filter ('' = All).
let collections = [];

// Bulk selection: a toolbar toggle reveals per-card checkboxes; the action bar
// removes every checked repo in one go. `selected` holds repoIds (kept even when
// a row is filtered out of view, so the count reflects the true selection).
let selectionMode = false;
const selected = new Set();

// Compare basket: holds up to 2 repoIds; when full, the compare panel is shown.
const compareSet = new Set();

// Pinned repos: always float to the top of the grid regardless of sort.
let pinned = new Set();

// User notes: freeform text annotations keyed by repoId, persisted to local storage.
const notesMap = new Map();
const NOTE_PREFIX = 'repolens_note_';

// Saved filters: named snapshots of {query,sort,capability,collection,decision,lang} state.
let savedFilters = [];

// Evaluations Workbench: rubric criteria + per-repo scores.
let rubric = [...DEFAULT_RUBRIC];
let evalMap = new Map(); // repoId → { scores:{critId→1-5}, note, savedAt }

const rowFor = (repoId) => allRows.find((r) => r.repoId === repoId);

function setRows(rows) {
  allRows = rows;
  slimRows = rows.map(({ searchText: _, ...r }) => r);
}

/** The page's lookup tables, as the Blood side reads them. */
const tables = () => ({
  decisions: Object.fromEntries(decisionMap),
  evals: Object.fromEntries(evalMap),
  notes: Object.fromEntries(notesMap),
  now: Date.now(),
  rubric,
  collections,
  nlFilter,
  pinned: [...pinned],
  selected: [...selected],
  compare: [...compareSet],
});

const visibleRows = () =>
  applyFilters(allRows, state, { decisionMap, evalMap, rubric, collections, nlFilter });

async function togglePin(repoId) {
  if (!pinned.delete(repoId)) pinned.add(repoId);
  await chrome.storage.local.set({ repolens_pinned: [...pinned] });
  render();
}

function render() {
  jkIdx = -1;
  const grid = $('grid');
  const view = core('grid', state.query ? allRows : slimRows, state, tables(), Date.now());
  $('count').textContent = view.count;
  grid.innerHTML = view.html;
  wireGridEvents(grid);
  if (selectionMode) updateSelectionBar(); // keep the bar's count / "Select all" label in sync
}

// ─── Delegated grid event wiring (called once; handles all current and future cards) ───

let gridWired = false;
let hoverCard = null;
let hoverTimer = null;

const CARD_ACTIONS = {
  source: openSource,
  rescan,
  remove: removeRepo,
  boards: openBoardsPopover,
  compare: toggleCompare,
  pin: togglePin,
  'quick-ask': openQuickAsk,
  note: openNote,
  'copy-md': copyCardMd,
  eval: showEvalPanel,
};

function wireGridEvents(grid) {
  if (gridWired) return;
  gridWired = true;

  // Single click handler for cards and action buttons
  grid.addEventListener('click', (e) => {
    const el = e.target.closest('.lib-card');
    if (!el) return;
    const repoId = el.dataset.repo;
    if (e.target.classList.contains('lc-stale')) return void rescan(repoId);

    // Capability tag click → filter by that capability
    const tag = e.target.closest('.lc-tag[data-cap]');
    if (tag) return toggleCapability(tag.dataset.cap);

    const btn = e.target.closest('.lc-act, .lc-eval-badge');
    if (btn) return void CARD_ACTIONS[btn.dataset.act]?.(repoId, btn);
    if (e.target.closest('.lc-note-preview')) return openNote(repoId);
    // Typing in a card's own question or note box must not open the repo.
    if (e.target.closest('.lc-quick-ask, .lc-note-panel')) return;
    if (!selectionMode) return openRow(repoId);
    if (!e.target.closest('.lc-check')) toggleSelect(repoId, el);
  });

  // Checkbox change (bubbles, no need for per-card handler)
  grid.addEventListener('change', (e) => {
    if (!e.target.classList.contains('lc-check')) return;
    const el = e.target.closest('.lib-card');
    if (el) toggleSelect(el.dataset.repo, el, e.target.checked);
  });

  // Hover preview via mouseover/mouseout (mouseenter/leave don't bubble)
  grid.addEventListener('mouseover', (e) => {
    const el = e.target.closest('.lib-card');
    if (!el || el === hoverCard || !cacheByRepo.has(el.dataset.repo)) return;
    clearTimeout(hoverTimer);
    hoverCard = el;
    hoverTimer = setTimeout(() => showHoverPreview(el.dataset.repo, el), 350);
  });

  grid.addEventListener('mouseout', (e) => {
    const el = e.target.closest('.lib-card');
    if (!el || el.contains(e.relatedTarget)) return; // still inside the card
    hoverCard = null;
    clearTimeout(hoverTimer);
    scheduleHidePreview();
  });

  // Hover spotlight: a single delegated pointermove updates the hovered card's
  // --mx/--my so its ::before radial-gradient tracks the cursor. Compositor-only
  // (it just drives a custom property); skipped entirely under reduced-motion.
  if (!prefersReducedMotion()) {
    grid.addEventListener('pointermove', (e) => {
      const c = e.target.closest('.lib-card');
      if (!c) return;
      const b = c.getBoundingClientRect();
      c.style.setProperty('--mx', `${e.clientX - b.left}px`);
      c.style.setProperty('--my', `${e.clientY - b.top}px`);
    });
  }

  // Smoothly reflow the grid when sort/filter changes reorder the cards. The
  // Radar / Corkboard views hide #grid and render into their own hosts, so this
  // never fights them. autoAnimate disables itself automatically under
  // (prefers-reduced-motion: reduce).
  autoAnimate(grid);
}

const cardPanel = (repoId, cls) =>
  [...document.querySelectorAll('#grid .lib-card')]
    .find((c) => c.dataset.repo === repoId)
    ?.querySelector(cls);

function openQuickAsk(repoId, btn) {
  const panel = cardPanel(repoId, '.lc-quick-ask');
  if (!panel || panel.classList.toggle('hidden')) return;
  const input = panel.querySelector('.lc-qa-input');
  const answerEl = panel.querySelector('.lc-qa-answer');
  input.focus();

  input.onkeydown = async (e) => {
    if (e.key !== 'Enter') return;
    e.stopPropagation();
    const question = input.value.trim();
    const analysis = cacheByRepo.get(repoId);
    if (!question || !analysis) return;
    answerEl.classList.remove('hidden');
    answerEl.textContent = 'Thinking…';
    btn.disabled = true;
    try {
      const resp = await chrome.runtime.sendMessage({ type: 'ASK_CACHED', question, analysis });
      answerEl.textContent = resp?.ok ? resp.answer : resp?.error || 'Something went wrong.';
    } catch {
      answerEl.textContent = 'Could not reach the extension.';
    } finally {
      btn.disabled = false;
    }
  };
}

// --- Hover preview ---
let hidePreviewTimer = null;

function scheduleHidePreview() {
  hidePreviewTimer = setTimeout(() => {
    const panel = $('lc-hover-card');
    if (panel) panel.hidden = true;
  }, 120);
}

function showHoverPreview(repoId, cardEl) {
  const full = cacheByRepo.get(repoId);
  const panel = $('lc-hover-card');
  if (!full || !panel) return;

  const { eli5, pros, cons } = full;
  panel.innerHTML = core(
    'hover',
    { eli5, pros, cons },
    rowFor(repoId),
    decisionMap.get(repoId),
    notesMap.get(repoId),
    Date.now()
  );

  // Position: right of card if room, else left
  const rect = cardEl.getBoundingClientRect();
  const GAP = 10;
  const W = 260;
  let left = rect.right + GAP;
  if (left + W > window.innerWidth - 8) left = rect.left - W - GAP;
  const top = Math.min(rect.top, window.innerHeight - panel.offsetHeight - 8);
  panel.style.left = `${Math.max(8, left)}px`;
  panel.style.top = `${Math.max(8, top)}px`;
  panel.hidden = false;

  // Let the mouse move onto the panel without dismissing it
  panel.classList.add('interactive');
  panel.onmouseenter = () => clearTimeout(hidePreviewTimer);
  panel.onmouseleave = scheduleHidePreview;
}

/** Copy text and show `done` on the button for a moment. */
async function copyFrom(btn, text, done, ms) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    return;
  } // clipboard denied — silent
  const label = btn.textContent;
  btn.textContent = done;
  setTimeout(() => {
    btn.textContent = label;
  }, ms);
}

function copyCardMd(repoId, btn) {
  const { description, eli5, health, pros, cons } = cacheByRepo.get(repoId) || {};
  const md = core(
    'cardMarkdown',
    rowFor(repoId),
    { description, eli5, health, pros, cons },
    decisionMap.get(repoId),
    notesMap.get(repoId)
  );
  return copyFrom(btn, md, '✓', 1200);
}

function openNote(repoId) {
  const panel = cardPanel(repoId, '.lc-note-panel');
  if (!panel || panel.classList.toggle('hidden')) return;
  const textarea = panel.querySelector('.lc-note-input');
  textarea.value = notesMap.get(repoId) || '';
  textarea.focus();
  textarea.selectionStart = textarea.selectionEnd = textarea.value.length;

  const save = async () => {
    const text = textarea.value.trim();
    const key = NOTE_PREFIX + repoId;
    if (text) notesMap.set(repoId, text);
    else notesMap.delete(repoId);
    try {
      if (text) await chrome.storage.local.set({ [key]: text });
      else await chrome.storage.local.remove(key);
    } catch {
      /* best-effort */
    }
    render();
  };
  textarea.onkeydown = (e) => {
    if (e.key === 'Escape') panel.classList.add('hidden');
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      save();
    }
  };
  panel.querySelector('.lc-note-save').onclick = save;
}

// Forward path (library → output). Before opening a fresh output tab, focus an
// already-open output tab for the same repo so re-clicking a card round-trips
// instead of orphaning duplicate analysis tabs. Output tabs set their title to
// `… {repoId} — RepoLens` (output-tab.js), which is what we match on — the random
// session key never reaches the URL, so the title is the only stable repo signal.
async function focusExistingOutputTab(repoId) {
  try {
    const tabs = await chrome.tabs.query({ url: chrome.runtime.getURL('output-tab.html') + '*' });
    const existing = tabs.find(
      (t) => typeof t.title === 'string' && t.title.includes(`${repoId} — RepoLens`)
    );
    if (!existing) return false;
    await chrome.tabs.update(existing.id, { active: true });
    await chrome.windows.update(existing.windowId, { focused: true });
    return true;
  } catch {
    return false;
  }
}

async function openRow(repoId) {
  const cached = cacheByRepo.get(repoId);
  if (!cached) {
    openSource(repoId);
    return;
  }
  if (await focusExistingOutputTab(repoId)) return;
  openCachedAnalysis(cached);
}

function openSource(repoId) {
  chrome.tabs.create({ url: sourceUrl(rowFor(repoId)?.platform || '', repoId) });
}

async function rescan(repoId) {
  const key = 'repolens_' + crypto.randomUUID();
  try {
    await chrome.runtime.sendMessage({
      type: 'RERUN',
      sessionKey: key,
      platform: rowFor(repoId)?.platform || 'github',
      repoId,
    });
  } catch {
    /* background asleep — the output tab will surface any failure */
  }
  page(`output-tab.html?key=${key}`);
}

/** Forget one repo everywhere: cache, library, memory and collections. */
async function dropRepo(repoId) {
  const cached = cacheByRepo.get(repoId);
  if (cached) {
    try {
      await removeCached(cached.platform, cached.repoId);
    } catch {
      /* already gone */
    }
  }
  await deleteRepo(repoId); // best-effort; never throws
  await removeAskHistory(repoId).catch(() => {});
  cacheByRepo.delete(repoId);
  setRows(allRows.filter((r) => r.repoId !== repoId));
  for (const c of collections.filter((x) => collectionContains(x, repoId))) {
    const next = removeRepoFromCollection(c, repoId, { now: nowIso() });
    collections = collections.map((x) => (x === c ? next : x));
    try {
      await saveCollection(next);
    } catch {
      /* best-effort */
    }
  }
}

// Two-step inline confirm: the first click arms the button, the second deletes.
async function removeRepo(repoId, btn) {
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = 'Remove?';
    setTimeout(() => {
      btn.dataset.armed = '';
      btn.textContent = '✕';
    }, 2500);
    return;
  }
  await dropRepo(repoId);
  renderAll();
}

function renderAll() {
  renderCaps();
  renderCollections();
  renderDecisionFilter();
  renderNlFilterBanner();
  render();
  renderStats();
}

// ─── bulk multi-select delete ──────────────────────────────────────────────────

/** What "Select all" acts on: the repos the grid shows, and nothing hidden by a filter. */
const visibleIds = () => visibleRows().map((r) => r.repoId);
const allChosen = (ids) => ids.length > 0 && ids.every((id) => selected.has(id));

function toggleSelect(repoId, cardEl, on = !selected.has(repoId)) {
  if (on) selected.add(repoId);
  else selected.delete(repoId);
  cardEl.classList.toggle('is-selected', on);
  const cb = cardEl.querySelector('.lc-check');
  if (cb) cb.checked = on;
  updateSelectionBar();
}

function updateSelectionBar() {
  const n = selected.size;
  const bar = core('selection', n, allChosen(visibleIds()));
  $('sel-count').textContent = bar.count;
  $('sel-all').textContent = bar.all;
  const del = $('sel-del');
  del.disabled = !n;
  disarmDelete(); // a changed selection cancels a pending confirm
  const stack = $('sel-stack');
  stack.disabled = !bar.stack;
  stack.title = bar.stackTitle;
  const compare = $('sel-compare');
  compare.disabled = !bar.compare;
  compare.textContent = bar.compareText;
  compare.title = bar.compareTitle;
  const decide = $('sel-decide');
  decide.disabled = !n;
  decide.value = '';
}

function selectAllToggle() {
  const ids = visibleIds();
  const clear = allChosen(ids);
  for (const id of ids) clear ? selected.delete(id) : selected.add(id);
  render(); // reflect the new checkbox / is-selected state across the grid
  updateSelectionBar();
}

// ─── N-way compare modal ──────────────────────────────────────────────────────

function download({ name, type, text }) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Build a report or table in Blood and download it. */
const downloadRows = (kind, rows) =>
  download(core('file', kind, rows, tables(), state, nowIso().slice(0, 10)));

function compareSelected() {
  const repos = [...selected].map(rowFor).filter(Boolean);
  if (repos.length < 2) {
    setStatus('Select at least 2 repos to compare.');
    return;
  }

  $('rl-cmp-modal')?.remove();
  const modal = document.createElement('div');
  modal.id = 'rl-cmp-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-label', `Compare ${repos.length} repos`);
  modal.setAttribute('aria-modal', 'true');
  modal.innerHTML = core('compareTable', repos, tables());
  document.body.appendChild(modal);
  requestAnimationFrame(() => modal.classList.add('visible'));

  const onKey = (e) => {
    if (e.key === 'Escape') close();
  };
  const close = () => {
    document.removeEventListener('keydown', onKey);
    modal.classList.remove('visible');
    setTimeout(() => modal.remove(), 200);
  };
  document.addEventListener('keydown', onKey);
  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.id === 'cmp2-close') close();
    if (e.target.id === 'cmp2-md') downloadRows('compare-md', repos);
    if (e.target.id === 'cmp2-csv') downloadRows('compare-csv', repos);
  });
}

// doRender=false lets a caller (deleteSelected) tear the mode down and then run
// its own single render pass, avoiding a stale double render.
function setSelectionMode(on, doRender = true) {
  selectionMode = on;
  $('grid').classList.toggle('selecting', on);
  $('selbar').classList.toggle('hidden', !on);
  const btn = $('select');
  btn.setAttribute('aria-pressed', String(on));
  btn.textContent = on ? '☑ Selecting…' : '☑ Select';
  if (!on) {
    selected.clear();
    disarmDelete();
  }
  if (doRender) {
    render();
    updateSelectionBar();
  }
}

// Two-step inline confirm, mirroring the per-card remove + Clear flows.
let delTimer = null;

function disarmDelete() {
  clearTimeout(delTimer);
  delTimer = null;
  const btn = $('sel-del');
  btn.classList.remove('armed');
  btn.textContent = 'Delete selected';
}

function deleteSelectedFlow(btn) {
  if (!selected.size) return;
  if (delTimer) {
    disarmDelete();
    deleteSelected();
    return;
  }
  btn.classList.add('armed');
  btn.textContent = `Delete ${selected.size}? Confirm`;
  delTimer = setTimeout(disarmDelete, 3000);
}

async function deleteSelected() {
  const ids = [...selected];
  if (!ids.length) return;
  setStatus(`Removing ${plural(ids.length, 'repo')}…`);
  for (const repoId of ids) await dropRepo(repoId);
  selected.clear();
  if (!allRows.length) {
    location.reload();
    return;
  } // fall back to the clean empty state
  setSelectionMode(false, false); // tear down the mode; we render once below
  renderAll();
  setStatus(`Removed ${plural(ids.length, 'repo')}.`);
}

/** Record a decision for one repo, or clear it when `decision` is empty. */
async function decide(repoId, decision, savedAt = nowIso()) {
  if (decision) {
    const rec = { repoId, decision, savedAt };
    await saveDecision(rec);
    decisionMap.set(repoId, rec);
  } else {
    await clearDecision(repoId);
    decisionMap.delete(repoId);
  }
}

async function bulkDecide(decision) {
  const ids = [...selected];
  if (!ids.length) return;
  const label = core('decisionLabel', decision);
  const count = plural(ids.length, 'repo');
  setStatus(`Setting decision to ${label} for ${count}…`);
  const now = nowIso();
  for (const repoId of ids) await decide(repoId, decision, now);
  setSelectionMode(false, false);
  renderDecisionFilter();
  render();
  renderStats();
  if (decision === 'adopt') celebrateAdopt(); // one restrained burst for the batch
  setStatus(`Decision set to ${label} for ${count}.`);
}

// ─── stats bar ────────────────────────────────────────────────────────────────

function renderStats() {
  const host = $('stats');
  // The seeded demo repo is a tour prop, not part of the user's real library.
  const real = withoutDemo(slimRows);
  fill(
    host,
    core(
      'stats',
      real,
      tables().decisions,
      Date.now(),
      Object.values(masteryMap).map((m) => m?.level)
    )
  );
  countUpStat(host.querySelector('.ls-total-n'));
  countUpStat(host.querySelector('.ls-health-n'));
  host.onclick = (e) => {
    if (e.target.id === 'refresh-stale') refreshStale();
    const dec = e.target.closest('[data-filter-dec]')?.dataset.filterDec;
    if (dec) showDecision(dec);
  };
}

// Animate a single stat number from 0 → its value with the vendored CountUp.
// Under reduced-motion we skip the animation and leave the final value in place.
function countUpStat(el) {
  if (!el) return;
  const target = Number(el.dataset.count);
  if (!Number.isFinite(target)) return;
  if (prefersReducedMotion()) {
    el.textContent = String(target);
    return;
  }
  const cu = new CountUp(el, target, { duration: 0.9, useGrouping: true });
  if (cu.error) {
    el.textContent = String(target);
    return;
  }
  cu.start();
}

function showDecision(decision) {
  state.decision = decision;
  renderDecisionFilter();
  render();
}

function renderNlFilterBanner() {
  const host = $('nl-filter-banner');
  fill(host, core('nlBanner', nlFilter));
  host.onclick = (e) => {
    if (e.target.id === 'nlf-clear') showOnly(null);
  };
}

/** Show just the repos of an AI-style filter; null shows everything again. */
function showOnly(filter) {
  nlFilter = filter;
  renderNlFilterBanner();
  render();
}

async function refreshStale() {
  const urls = core('staleUrls', slimRows, Date.now());
  if (!urls.length) return;
  try {
    await chrome.storage.session.set({ repolens_batch_prefill: urls });
  } catch {
    /* session storage unavailable — open batch anyway */
  }
  page('batch.html');
}

// ─── backup: export / import / clear ───────────────────────────────────────────

function setStatus(msg, isErr = false) {
  const el = $('status');
  if (!el) return;
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
  el.classList.toggle('err', !!isErr);
}

async function exportLibrary() {
  try {
    setStatus('Preparing backup…');
    const [stores, cached] = await Promise.all([exportStores(), listCached().catch(() => [])]);
    const backup = buildBackup({
      repos: stores.repos,
      nodes: stores.nodes,
      edges: stores.edges,
      cache: cached,
      collections: stores.collections,
      decisions: stores.decisions,
      snapshots: stores.snapshots,
      scenes: stores.scenes,
    });
    download({
      name: backupFilename(backup.exportedAt),
      type: 'application/json',
      text: JSON.stringify(backup, null, 2),
    });
    const c = backup.counts;
    setStatus(`Exported ${plural(c.repos, 'repo')}, ${c.cache} cached, ${plural(c.edges, 'connection')}.`);
  } catch (e) {
    setStatus('Export failed: ' + (e?.message || e), true);
  }
}

const pickImportFile = () => $('file-input')?.click();

async function onFileChosen(e) {
  const file = e.target.files?.[0];
  e.target.value = ''; // let the same file be re-picked later
  if (!file) return;
  if (file.size > MAX_BACKUP_BYTES) {
    setStatus('That backup is too large (max 50 MB).', true);
    return;
  }
  let parsed;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    setStatus('That file isn’t valid JSON.', true);
    return;
  }
  const { ok, errors, warnings, value } = validateBackup(parsed);
  if (!ok) {
    setStatus(errors[0] || 'That isn’t a RepoLens backup file.', true);
    return;
  }
  setStatus('');
  const host = $('import-confirm');
  fill(host, core('importConfirm', summarizeBackup(parsed), warnings));
  host.onclick = ({ target }) => {
    if (target.id === 'imp-merge') applyImport(value, 'merge');
    if (target.id === 'imp-replace') applyImport(value, 'replace');
    if (target.id === 'imp-cancel') host.classList.add('hidden');
  };
}

async function applyImport(value, mode) {
  $('import-confirm')?.classList.add('hidden');
  try {
    setStatus(mode === 'replace' ? 'Replacing library…' : 'Merging backup…');
    const written = await importStores(value, { mode });
    const cacheN = await importCache(value.cache, { mode }).catch(() => 0);
    const cachePart = cacheN ? `, ${plural(cacheN, 'cached scan')}` : '';
    setStatus(`Imported ${plural(written.repos, 'repo')}${cachePart}. Reloading…`);
    setTimeout(() => location.reload(), 700);
  } catch (e) {
    setStatus('Import failed: ' + (e?.message || e), true);
  }
}

// Two-step inline confirm, mirroring the per-card remove arm.
let clearTimer = null;
async function clearLibraryFlow(btn) {
  const disarm = () => {
    clearTimeout(clearTimer);
    clearTimer = null;
    btn.classList.remove('armed');
    btn.textContent = '🗑 Clear';
  };
  if (!clearTimer) {
    btn.classList.add('armed');
    btn.textContent = '🗑 Confirm?';
    clearTimer = setTimeout(disarm, 3000);
    return;
  }
  disarm();
  try {
    setStatus('Clearing library…');
    await clearLibrary();
    await clearCache().catch(() => {});
    await clearAskHistory().catch(() => {});
    setStatus('Library cleared. Reloading…');
    setTimeout(() => location.reload(), 600);
  } catch (e) {
    setStatus('Clear failed: ' + (e?.message || e), true);
  }
}

let compact = false;
function setDensity(on) {
  compact = on;
  $('grid').classList.toggle('density-compact', on);
  const btn = $('density-toggle');
  btn.textContent = on ? '⊞' : '⊟';
  btn.classList.toggle('on', on);
  btn.title = on ? 'Switch to comfortable view' : 'Switch to compact view';
}

function clearCompare() {
  compareSet.clear();
  updateCompareToolbar();
  renderComparePanel();
  render();
}

function wireToolbar() {
  const click = (id, fn) => $(id)?.addEventListener('click', (e) => fn(e.currentTarget));
  click('export', exportLibrary);
  click('import', pickImportFile);
  $('file-input')?.addEventListener('change', onFileChosen);
  click('clear', clearLibraryFlow);
  click('select', () => setSelectionMode(!selectionMode));
  click('digest-json', () => exportDigest('json'));
  click('digest-csv', () => exportDigest('csv'));
  click('auto-organize', autoOrganize);
  click('density-toggle', () => {
    setDensity(!compact);
    chrome.storage.local.set({ libraryDensity: compact ? 'compact' : 'comfortable' });
  });
  click('review-queue', (btn) => {
    state.review = !state.review;
    btn.classList.toggle('on', state.review);
    btn.setAttribute('aria-pressed', String(state.review));
    btn.textContent = state.review ? '◷ Reviewing' : '◷ Review';
    render();
  });
  click('batch-scan-link', () => page('batch.html'));
  click('compare-btn', clearCompare);
  click('sel-all', selectAllToggle);
  click('sel-del', deleteSelectedFlow);
  click('sel-stack', buildStack);
  $('sel-decide')?.addEventListener('change', async ({ currentTarget }) => {
    const val = currentTarget.value;
    if (!val) return;
    currentTarget.value = '';
    await bulkDecide(val === 'clear' ? null : val);
  });
  click('sel-compare', compareSelected);
  click('sel-done', () => setSelectionMode(false));
  click('discover-btn', openDiscovery);
  $('discover-form')?.addEventListener('submit', (e) => {
    e.preventDefault();
    const q = $('discover-input').value.trim();
    if (q) discover(q, 'Searching GitHub…', (n) => `"${q}" — ${n} results`, 'Search failed');
  });
  $('discover-panel')?.addEventListener('click', (e) => {
    const url = e.target.closest('.dc-open')?.dataset.url;
    if (url) chrome.tabs.create({ url });
  });
  click('discover-recs', () => {
    $('discover-input').value = '';
    recommendFromLibrary();
  });
  const dismissDrift = () => {
    sessionStorage.setItem('drift_dismissed', '1');
    $('drift-banner')?.classList.add('hidden');
  };
  click('drift-dismiss', dismissDrift);
  click('drift-refresh', () => {
    dismissDrift();
    refreshStale();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && selectionMode) setSelectionMode(false);
  });
}

async function buildStack() {
  const repoIds = [...selected];
  if (repoIds.length < 2 || repoIds.length > 6) return;
  const key = 'repolens_' + crypto.randomUUID();
  await chrome.storage.session.set({ [key]: { loading: true, status: 'fetching' } });
  chrome.runtime.sendMessage({ type: 'STACK_BUILD', sessionKey: key, repoIds });
  page(`stack-tab.html?key=${key}`);
  setSelectionMode(false);
}

function toggleCapability(cap) {
  state.capability = state.capability === cap ? '' : cap;
  renderCaps();
  render();
}

function renderCaps() {
  const host = $('caps');
  host.innerHTML = core('caps', slimRows, state.capability, host.dataset.expanded === '1');
  host.onclick = (e) => {
    if (e.target.dataset.toggleCaps !== undefined) {
      host.dataset.expanded = host.dataset.expanded === '1' ? '' : '1';
      renderCaps();
      return;
    }
    const btn = e.target.closest('[data-cap]');
    if (btn) toggleCapability(btn.dataset.cap);
  };
}

// ─── Views: the card grid, the Tech Radar and the Corkboard ──────────────────

const VIEWS = { list: 'grid', radar: 'radar-panel', corkboard: 'corkboard-panel' };

/** Mark the current view in the switcher. */
function syncViewSwitcher() {
  for (const [view, id] of [
    ['list', 'lib-btn-grid'],
    ['radar', 'lib-btn-radar'],
    ['corkboard', 'lib-btn-corkboard'],
  ]) {
    $(id)?.classList.toggle('on', state.view === view);
    $(id)?.setAttribute('aria-pressed', String(state.view === view));
  }
}

function setView(view) {
  if (state.view === view) return syncViewSwitcher();
  state.view = view;
  for (const [name, id] of Object.entries(VIEWS)) $(id)?.classList.toggle('hidden', name !== view);
  syncViewSwitcher();
  if (view === 'radar') renderRadar();
  else if (view === 'corkboard') renderCorkboard();
  else render();
}

const toggleView = (view) => setView(state.view === view ? 'list' : view);

function renderRadar() {
  const host = $('radar-panel');
  if (!host) return;
  const { html, md } = core('radar', slimRows, tables().decisions);
  host.innerHTML = html;
  host.onclick = (e) => {
    const chip = e.target.closest('.radar-chip');
    if (chip) openRow(chip.dataset.repo);
    if (e.target.id === 'radar-copy-md') copyFrom(e.target, md, '✓ Copied!', 1600);
  };
}

// ─── Corkboard view ──────────────────────────────────────────────────────────
// A red-string board of the library: the nodes/edges graph on an interactive canvas.

let cbApi = null;
async function renderCorkboard() {
  const panel = $('corkboard-panel');
  if (!panel) return;
  const graph = await getLibraryGraph();
  cbApi?.destroy();
  cbApi = null;
  if (!graph.nodes.length) {
    panel.innerHTML =
      '<div class="corkboard-empty">Scan a few repos — and run Alternatives / Synergies / Versus — to grow your board.</div>';
    return;
  }
  const repos = slimRows.map((r) => ({
    repoId: r.repoId,
    fit: r.fit?.level || null,
    health: Number.isFinite(r.health) ? { score: r.health } : null,
    decision: decisionMap.get(r.repoId)?.decision || null,
  }));
  const only = collections.find((c) => c.id === state.collection)?.repoIds || null; // just the active board's repos
  const built = buildLibraryScene({ graph, repos, only });
  // Reuse a saved arrangement: keep saved positions, seed-layout the rest.
  const saved = new Map(((await getScene('library'))?.nodes || []).map((n) => [n.id, n]));
  built.nodes = layoutCorkboard(built.nodes, built.edges).map((n) => {
    const at = saved.get(n.id);
    return at ? { ...n, x: at.x, y: at.y, pinned: !!at.pinned } : n;
  });
  panel.innerHTML = '';
  cbApi = mountCanvas(panel, built, { onChange: (scene) => saveScene(scene).catch(() => {}) });
  panel.querySelector('svg')?.addEventListener('dblclick', (e) => {
    // Idea nodes use their title as id, so only the node's kind tells a repo apart.
    const node = e.target.closest('[data-node]');
    if (node?.dataset.node && node.classList.contains('rl-kind-repo')) openRow(node.dataset.node);
  });
}

// ─── Decision filter ─────────────────────────────────────────────────────────

function renderDecisionFilter() {
  const host = $('decision-filter');
  if (!host) return;
  fill(host, core('decisionChips', slimRows, tables().decisions, state.decision));
  host.onclick = (e) => {
    const btn = e.target.closest('[data-dec]');
    if (btn) showDecision(btn.dataset.dec);
  };
}

// ─── Collections ("Boards") ──────────────────────────────────────────────────

// Renders the filter bar: All · each collection (name + count) · + New · Delete.
function renderCollections() {
  const host = $('collections');
  if (!host) return;
  host.innerHTML = core('collectionChips', sortedCollections(collections), state.collection, allRows.length);
  host.onclick = (e) => {
    if (e.target.closest('[data-coll-new]')) {
      showCollectionInput(host);
      return;
    }
    const del = e.target.closest('[data-coll-del]');
    if (del) {
      confirmDeleteCollection(del);
      return;
    }
    const btn = e.target.closest('[data-coll]');
    if (!btn) return;
    state.collection = btn.dataset.coll;
    renderCollections();
    render();
  };
}

function showCollectionInput(host, addRepoId) {
  const existing = host.querySelector('.coll-inline-input');
  if (existing) {
    existing.focus();
    return;
  }
  const wrap = document.createElement('div');
  wrap.className = 'coll-inline-wrap';
  wrap.innerHTML =
    '<input class="coll-inline-input" placeholder="Collection name…" maxlength="40" type="text">';
  host.appendChild(wrap);
  const input = wrap.querySelector('input');
  input.focus();
  input.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== 'Escape') return;
    e.preventDefault();
    const name = input.value.trim();
    wrap.remove();
    if (e.key === 'Enter' && name) createCollection(addRepoId, name);
  });
  input.addEventListener('blur', () => {
    setTimeout(() => wrap.isConnected && wrap.remove(), 150);
  });
}

// Create a collection (optionally adding a repo to it straight away).
async function createCollection(addRepoId, name) {
  const check = validateCollectionName(name, collections);
  if (!check.ok) {
    setStatus(check.error, true);
    return;
  }
  let col = makeCollection(name, {
    id: crypto.randomUUID(),
    color: nextColor(collections.length),
    now: nowIso(),
  });
  if (addRepoId) col = addRepoToCollection(col, addRepoId, { now: col.createdAt });
  collections = [...collections, col];
  try {
    await saveCollection(col);
    setStatus(`Created “${col.name}”`);
  } catch {
    setStatus('Could not save the collection.', true);
  }
  renderCollections();
  render();
}

// Two-step inline confirm (matches the repo-delete pattern — no native confirm()).
function confirmDeleteCollection(btn) {
  if (!btn.dataset.armed) {
    btn.dataset.armed = '1';
    btn.textContent = 'Delete — sure?';
    setTimeout(() => {
      if (btn.isConnected) {
        btn.dataset.armed = '';
        btn.textContent = 'Delete collection';
      }
    }, 2500);
    return;
  }
  const id = state.collection;
  collections = collections.filter((c) => c.id !== id);
  deleteCollection(id); // best-effort; never throws
  state.collection = '';
  renderCollections();
  render();
}

// Per-card assignment popover — toggle the repo's membership in each collection.
let openPopover = null;
function closeBoardsPopover() {
  if (!openPopover) return;
  openPopover.remove();
  openPopover = null;
  document.removeEventListener('click', onPopoverDocClick, true);
  document.removeEventListener('keydown', onPopoverKey, true);
}
function onPopoverDocClick(e) {
  if (openPopover && !openPopover.contains(e.target)) closeBoardsPopover();
}
function onPopoverKey(e) {
  if (e.key === 'Escape') closeBoardsPopover();
}

function openBoardsPopover(repoId, anchor) {
  closeBoardsPopover();
  const pop = document.createElement('div');
  pop.className = 'boards-pop';
  pop.innerHTML = core('boards', sortedCollections(collections), repoId);
  document.body.appendChild(pop);

  const r = anchor.getBoundingClientRect();
  const left = Math.min(window.scrollX + r.left, window.scrollX + window.innerWidth - pop.offsetWidth - 12);
  pop.style.top = `${window.scrollY + r.bottom + 6}px`;
  pop.style.left = `${Math.max(window.scrollX + 8, left)}px`;
  openPopover = pop;

  pop.addEventListener('click', async (e) => {
    const b = e.target.closest('.bp-row');
    if (!b) return;
    if (b.dataset.new) {
      closeBoardsPopover();
      showCollectionInput($('collections'), repoId);
      return;
    }
    const col = await toggleMembership(b.dataset.id, repoId);
    b.querySelector('.bp-check').textContent = col && collectionContains(col, repoId) ? '✓' : '';
  });
  // Defer so the click that opened the popover doesn't immediately close it.
  setTimeout(() => {
    document.addEventListener('click', onPopoverDocClick, true);
    document.addEventListener('keydown', onPopoverKey, true);
  }, 0);
}

async function toggleMembership(collectionId, repoId) {
  const col = collections.find((c) => c.id === collectionId);
  if (!col) return null;
  const updated = toggleRepoInCollection(col, repoId, { now: nowIso() });
  collections = collections.map((c) => (c === col ? updated : c));
  try {
    await saveCollection(updated);
  } catch {
    setStatus('Could not update the collection.', true);
  }
  renderCollections(); // counts changed
  render(); // card dots + (if filtering this collection) membership
  return updated;
}

// ─── Compare mode ─────────────────────────────────────────────────────────────

function toggleCompare(repoId) {
  if (!compareSet.delete(repoId)) {
    // Swap out the first entry when the basket is full.
    if (compareSet.size === 2) compareSet.delete([...compareSet][0]);
    compareSet.add(repoId);
  }
  updateCompareToolbar();
  renderComparePanel();
  render();
}

function updateCompareToolbar() {
  const btn = $('compare-btn');
  const n = compareSet.size;
  btn.classList.toggle('hidden', n === 0);
  btn.classList.toggle('on', n === 2);
  btn.textContent = n === 2 ? '⇄ Comparing 2 ✕' : `⇄ ${n}/2 ✕`;
}

function renderComparePanel() {
  const host = $('compare-panel');
  if (!host) return;
  const [a, b] = [...compareSet].map(rowFor);
  fill(host, a && b ? core('comparePanel', a, b, tables().decisions) : '');
  host.onclick = (e) => {
    if (e.target.id === 'cmp-close') clearCompare();
    if (e.target.id === 'cmp-ai') askCompare(e.target, host.querySelector('#cmp-verdict'), a, b);
  };
}

async function askCompare(btn, out, a, b) {
  btn.disabled = true;
  btn.textContent = '…';
  out.innerHTML = '<div class="cmp-ai-loading">Comparing with AI…</div>';
  const full = ({ license: _, language: _l, spark: _s, ...r }) => ({
    ...(cacheByRepo.get(r.repoId) || r),
    repoId: r.repoId,
  });
  try {
    const resp = await chrome.runtime.sendMessage({ type: 'COMPARE_REPOS', a: full(a), b: full(b) });
    if (!resp?.ok || !resp.result) throw new Error(resp?.error);
    out.innerHTML = core('verdict', resp.result, a.name || a.repoId, b.name || b.repoId);
  } catch (err) {
    out.innerHTML = `<div class="cmp-ai-error">${esc(err?.message || 'Comparison failed')}</div>`;
  }
  btn.disabled = false;
  btn.textContent = '✦ Ask AI';
}

// ─── Ask Across My Library ────────────────────────────────────────────────────

const buildAskDocs = () =>
  allRows.map((r) => ({
    repoId: r.repoId,
    category: r.category || '',
    capabilities: r.capabilities,
    health: r.health || 0,
    description: r.blurb || '',
    eli5: cacheByRepo.get(r.repoId)?.eli5 || r.blurb || '',
    decision: decisionMap.get(r.repoId)?.decision || null,
  }));

function renderAskResult(view = {}) {
  const host = $('ask-answer');
  if (!host) return;
  fill(host, core('askAnswer', view));
  host.onclick = (e) => {
    if (e.target.closest('.ask-dismiss')) renderAskResult();
  };
}

async function submitAsk() {
  const question = ($('ask-input')?.value || '').trim();
  if (!question) return;
  const allDocs = buildAskDocs();
  if (!allDocs.length) {
    renderAskResult({ error: 'No repos in your library yet.' });
    return;
  }

  // BM25-rank the docs against the question; fall back to the first 6 if ranking finds nothing.
  const ranked = rankRepos(allDocs, question, { topK: 6 });
  const docs = ranked.length >= 2 ? ranked : allDocs.slice(0, 6);

  const btn = $('ask-btn');
  btn.disabled = true;
  renderAskResult({ loading: true });
  try {
    const resp = await chrome.runtime.sendMessage({ type: 'ASK_LIBRARY', question, docs });
    renderAskResult(resp?.ok ? { answer: resp.answer } : { error: resp?.error || 'Ask failed.' });
  } catch {
    renderAskResult({ error: 'Could not reach the extension. Try again.' });
  }
  btn.disabled = false;
}

// ─── Exports ─────────────────────────────────────────────────────────────────

function exportDigest(format) {
  if (allRows.length) downloadRows(`digest-${format}`, sortRows(filterRows(allRows, state), state.sort));
}

function exportDecisionMatrix(format) {
  const rows = visibleRows();
  if (!rows.length) {
    setStatus('No repos to export.');
    return;
  }
  downloadRows(`matrix-${format}`, rows);
  setStatus(`Exported ${plural(rows.length, 'repo')} to decision matrix.`);
}

function exportVisible() {
  const rows = visibleRows();
  if (!rows.length) {
    setStatus('No visible repos to export.');
    return;
  }
  downloadRows('filtered-md', rows);
}

// ─── Discovery mode ───────────────────────────────────────────────────────────

const discoverResults = () => document.querySelector('#discover-panel .dc-results');

function openDiscovery() {
  const panel = $('discover-panel');
  if (!panel) return;
  const open = !panel.classList.toggle('hidden');
  $('discover-btn')?.classList.toggle('on', open);
  if (!open) return;
  $('discover-input')?.focus();
  if (!discoverResults().firstChild) recommendFromLibrary();
}

/** Search GitHub and show what isn't in the library yet. */
async function discover(query, loading, heading, failed) {
  const host = discoverResults();
  host.innerHTML = `<div class="dc-loading">${loading}</div>`;
  try {
    const res = await fetch(core('searchUrl', query), {
      headers: { Accept: 'application/vnd.github.v3+json' },
    });
    if (!res.ok) throw new Error(`GitHub search failed (${res.status})`);
    const items = ((await res.json()).items || []).map(
      ({ name, full_name, description, language, html_url, stargazers_count }) => ({
        name,
        full_name,
        description,
        language,
        html_url,
        stargazers_count,
      })
    );
    host.innerHTML = core(
      'discoverCards',
      items,
      allRows.map((r) => r.repoId),
      heading(items.length)
    );
  } catch (err) {
    host.innerHTML = `<p class="dc-empty">${failed}: ${esc(err.message)}</p>`;
  }
}

function recommendFromLibrary() {
  const { n, query } = core('discoverQuery', slimRows, tables().decisions);
  if (!n) {
    discoverResults().innerHTML =
      '<p class="dc-empty">Adopt or trial some repos to unlock recommendations.</p>';
    return;
  }
  discover(
    query,
    'Finding recommendations…',
    () => `Recommended from ${n} adopted/trial repos`,
    'Recommendation search failed'
  );
}

// ─── Ready-made filters ──────────────────────────────────────────────────────

const preset = (kind) => core('preset', kind, slimRows, tables(), Date.now());

function showQuickWins() {
  const wins = preset('wins');
  if (wins.error) {
    setStatus(wins.error);
    return;
  }
  state.query = '';
  state.decision = '';
  $('search').value = '';
  renderDecisionFilter();
  showOnly(wins);
  setStatus(
    `Showing ${plural(wins.ids.length, 'quick-win repo')} — strong or solid fit with no decision yet.`
  );
}

// ─── Auto-organize into language collections ──────────────────────────────────

async function autoOrganize() {
  if (!allRows.length) return;
  setStatus('Organizing by language…');
  let created = 0;
  let added = 0;
  try {
    for (const { language, repoIds } of core('languageGroups', slimRows)) {
      const now = nowIso();
      const old = collections.find((c) => c.name.toLowerCase() === language.toLowerCase());
      let col =
        old ??
        makeCollection(language, { id: crypto.randomUUID(), color: nextColor(collections.length), now });
      const missing = repoIds.filter((id) => !collectionContains(col, id));
      for (const id of missing) col = addRepoToCollection(col, id, { now });
      if (old && !missing.length) continue;
      await saveCollection(col);
      collections = old ? collections.map((c) => (c === old ? col : c)) : [...collections, col];
      created += old ? 0 : 1;
      added += missing.length;
    }
  } catch {
    setStatus('Could not save the collections.', true);
    return;
  }
  renderCollections();
  render();
  setStatus(`Auto-organized: ${plural(created, 'new group')}, ${plural(added, 'repo')} assigned.`);
}

// ─── Quick-decision popover (d key) ──────────────────────────────────────────

const QUICK_KEYS = { a: 'adopt', t: 'trial', h: 'hold', r: 'reject', c: '' };

function showQuickDecision(repoId, anchorEl) {
  $('rl-qdec')?.remove();
  const pop = document.createElement('div');
  pop.id = 'rl-qdec';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', 'Quick decision');
  pop.innerHTML = core('quickDecision', repoId, rowFor(repoId), decisionMap.get(repoId)?.decision);

  function close() {
    pop.remove();
    document.removeEventListener('keydown', onKey, true);
    document.removeEventListener('mousedown', onOutside, true);
  }
  async function pick(decision) {
    const origin = originFromEl(anchorEl);
    close();
    await decide(repoId, decision);
    if (decision === 'adopt') celebrateAdopt(origin);
    renderDecisionFilter();
    render();
    renderStats();
  }
  function onKey(e) {
    if (e.key === 'Escape') {
      close();
      e.stopPropagation();
    }
    if (Object.hasOwn(QUICK_KEYS, e.key)) {
      e.preventDefault();
      e.stopPropagation();
      pick(QUICK_KEYS[e.key]);
    }
  }
  function onOutside(e) {
    if (!pop.contains(e.target)) close();
  }

  pop.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-d]');
    if (btn) pick(btn.dataset.d);
  });
  document.addEventListener('keydown', onKey, true);
  document.addEventListener('mousedown', onOutside, true);

  document.body.appendChild(pop);
  const rect = anchorEl.getBoundingClientRect();
  const pw = pop.offsetWidth || 180,
    ph = pop.offsetHeight || 140;
  let left = rect.left;
  let top = rect.bottom + 6;
  if (left + pw > window.innerWidth - 8) left = window.innerWidth - pw - 8;
  if (top + ph > window.innerHeight - 8) top = rect.top - ph - 6;
  pop.style.left = `${Math.max(8, left)}px`;
  pop.style.top = `${Math.max(8, top)}px`;
  pop.querySelector('.qdec-btn')?.focus();
}

// ─── j/k keyboard card navigation ────────────────────────────────────────────

let jkIdx = -1;

const visibleCards = () => [...document.querySelectorAll('#grid .lib-card')];

function setJkFocus(idx) {
  const cards = visibleCards();
  if (!cards.length) return;
  jkIdx = Math.max(0, Math.min(idx, cards.length - 1));
  cards.forEach((c, i) => c.classList.toggle('jk-active', i === jkIdx));
  cards[jkIdx].scrollIntoView({ block: 'nearest' });
}

const inField = (t) =>
  t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable;

// Keys that act on the focused card.
const CARD_KEYS = {
  Enter: (id, el) => el.click(),
  n: (id) => openNote(id),
  c: (id) => toggleCompare(id),
  p: (id) => togglePin(id),
  d: showQuickDecision,
  o: (id) => openSource(id),
  r: (id) => rescan(id),
  e: (id, el) => showEvalPanel(id, el.querySelector('[data-act="eval"]') || el),
};

document.addEventListener('keydown', (e) => {
  if (inField(e.target) || e.metaKey || e.ctrlKey || e.altKey) return;
  if (e.key === 'j' || e.key === 'k') {
    e.preventDefault();
    setJkFocus(jkIdx === -1 ? 0 : jkIdx + (e.key === 'j' ? 1 : -1));
    return;
  }
  const active = visibleCards()[jkIdx];
  if (!active) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    active.classList.remove('jk-active');
    jkIdx = -1;
    return;
  }
  // Enter on a focused button or link belongs to that button.
  if (e.key === 'Enter' && e.target.closest('button, a')) return;
  if (!Object.hasOwn(CARD_KEYS, e.key)) return;
  e.preventDefault();
  CARD_KEYS[e.key](active.dataset.repo, active);
});

// ─── Evaluations Workbench ────────────────────────────────────────────────────

function showEvalPanel(repoId, anchorEl) {
  $('rl-eval-panel')?.remove();
  const saved = evalMap.get(repoId);
  const entry = { note: '', ...saved, scores: { ...saved?.scores } };
  const name = rowFor(repoId)?.name || repoId;

  const pop = document.createElement('div');
  pop.id = 'rl-eval-panel';
  pop.setAttribute('role', 'dialog');
  pop.setAttribute('aria-label', `Evaluate ${name}`);
  pop.innerHTML = core('evalPanel', entry, rubric, name, !!saved);
  document.body.appendChild(pop);

  // Position near anchor
  const rect = anchorEl.getBoundingClientRect();
  const left = Math.min(rect.left, window.innerWidth - 280 - 8);
  pop.style.left = `${Math.max(8, left)}px`;
  pop.style.top = `${Math.min(rect.bottom + 6, window.innerHeight - 280)}px`;

  const close = () => {
    pop.remove();
    document.removeEventListener('mousedown', onOutside);
  };
  const onOutside = (e) => {
    if (!pop.contains(e.target) && e.target !== anchorEl) close();
  };

  pop.addEventListener('click', async (e) => {
    const star = e.target.closest('.ep-star');
    if (star) return rate(star.dataset.crit, Number(star.dataset.val));
    if (e.target.closest('.ep-save')) {
      entry.note = pop.querySelector('.ep-note').value;
      await saveEval(repoId, entry);
      evalMap.set(repoId, { ...entry, savedAt: nowIso() });
    } else if (e.target.closest('.ep-clear')) {
      await clearEval(repoId);
      evalMap.delete(repoId);
    } else return;
    close();
    render();
  });

  // Star clicks update the panel live; clicking the current score clears it.
  function rate(crit, val) {
    entry.scores[crit] = entry.scores[crit] === val ? 0 : val;
    for (const s of pop.querySelectorAll('.ep-star')) {
      if (s.dataset.crit !== crit) continue;
      const on = Number(s.dataset.val) <= entry.scores[crit];
      s.classList.toggle('active', on);
      s.textContent = on ? '★' : '☆';
    }
    const avg = computeScore(entry, rubric);
    let el = pop.querySelector('.ep-avg');
    if (!el && avg !== null) {
      el = document.createElement('span');
      el.className = 'ep-avg';
      pop.querySelector('.ep-header').append(el);
    }
    if (el) el.textContent = avg !== null ? `${avg.toFixed(1)}/5` : '';
  }

  setTimeout(() => document.addEventListener('mousedown', onOutside), 50);
  pop.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close();
  });
}

async function editRubric() {
  // prompt() takes a single line, so criteria are separated by commas.
  const input = prompt(
    'Rubric criteria (separate with commas, max 6):',
    rubric.map((c) => c.name).join(', ')
  );
  const next = input && core('rubric', input, rubric);
  if (!next) return;
  rubric = next;
  await saveRubric(rubric);
  render();
  setStatus('Rubric updated.');
}

// ─── Auto-decide from Vee ─────────────────────────────────────────────────────

async function applyVeeSuggestions() {
  const picks = core('suggestions', slimRows, tables().decisions);
  if (!picks.length) {
    setStatus('All rated repos already have a decision.');
    return;
  }
  setStatus(`Applying Vee's suggestions to ${plural(picks.length, 'repo')}…`);
  const now = nowIso();
  for (const { repoId, decision } of picks) await decide(repoId, decision, now);
  renderDecisionFilter();
  renderStats();
  render();
  if (picks.some((p) => p.decision === 'adopt')) celebrateAdopt(); // one restrained burst when Vee adopts anything
  setStatus(`Vee auto-decided ${plural(picks.length, 'repo')}.`);
}

// ─── Saved filters ────────────────────────────────────────────────────────────

async function setSavedFilters(list) {
  savedFilters = list;
  await chrome.storage.local.set({ [SAVED_FILTERS_KEY]: list });
}

async function saveCurrentFilter() {
  const name = prompt('Name this filter:')?.trim();
  if (!name) return;
  const { query, sort, capability, collection, decision, lang } = state;
  await setSavedFilters([
    ...savedFilters.filter((f) => f.name !== name),
    { name, snapshot: { query, sort, capability, collection, decision, lang } },
  ]);
  setStatus(`Filter saved: "${name}"`);
}

function applySavedFilter(name) {
  Object.assign(state, savedFilters.find((f) => f.name === name)?.snapshot);
  $('sort').value = state.sort || 'fit';
  $('lang-filter').value = state.lang || '';
  $('search').value = state.query || '';
  nlFilter = null;
  renderAll();
}

function setSort(by) {
  state.sort = by;
  $('sort').value = by;
  chrome.storage.local.set({ librarySort: by }).catch(() => {});
  render();
}

// ─── Library palette ─────────────────────────────────────────────────────────

// What each palette entry runs; the entries themselves are in core/library_tables.blood.
const COMMANDS = {
  decision: showDecision,
  quickWins: showQuickWins,
  preset: (kind) => showOnly(preset(kind)),
  sort: setSort,
  evaluate: () => {
    const el = visibleCards()[jkIdx];
    if (el) showEvalPanel(el.dataset.repo, el.querySelector('[data-act="eval"]') || el);
    else setStatus('Focus a card first (j/k) then press e, or use the ▣ button on a card.');
  },
  rubric: editRubric,
  view: setView,
  unpin: async () => {
    pinned.clear();
    await chrome.storage.local.set({ repolens_pinned: [] });
    render();
  },
  organize: autoOrganize,
  refreshStale,
  batch: () => page('batch.html'),
  exportVisible,
  digest: exportDigest,
  matrix: exportDecisionMatrix,
  backup: exportLibrary,
  discover: openDiscovery,
  import: pickImportFile,
  saveFilter: saveCurrentFilter,
  applyFilter: applySavedFilter,
  deleteFilter: async (name) => {
    await setSavedFilters(savedFilters.filter((f) => f.name !== name));
    setStatus(`Deleted filter "${name}"`);
  },
  select: () => setSelectionMode(!selectionMode),
  suggest: applyVeeSuggestions,
  tour: startIntro,
  settings: () => chrome.runtime.openOptionsPage(),
};

function initLibraryPalette() {
  initPalette(() =>
    core('commands', savedFilters).map((c) => ({ ...c, action: () => COMMANDS[c.run](c.arg) }))
  );
  $('open-palette')?.addEventListener('click', () => {
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', metaKey: true, bubbles: true }));
  });
}

// ─── Search box ──────────────────────────────────────────────────────────────

function wireSearch() {
  const box = $('search');
  let timer = null;
  const reset = () => {
    clearTimeout(timer);
    box.value = '';
    state.query = '';
  };

  box.addEventListener('input', () => {
    state.query = box.value;
    if (nlFilter) {
      nlFilter = null;
      renderNlFilterBanner();
    }
    clearTimeout(timer);
    timer = setTimeout(render, 180); // debounce: don't re-render the whole grid on every keystroke
  });
  box.addEventListener('keydown', async (e) => {
    const val = box.value.trim();
    if (e.key === 'Escape' && box.value) {
      e.preventDefault();
      reset();
      render();
      box.blur();
    }
    if (e.key !== 'Enter' || !val) return;
    // If the user typed a URL, open it to trigger analysis instead of searching
    const url = core('openUrl', val);
    if (url) {
      e.preventDefault();
      chrome.tabs.create({ url });
      reset();
      render();
      return;
    }
    // NL filter: "?" prefix routes to AI ranking
    const question = val.startsWith('?') && val.slice(1).trim();
    if (!question) return;
    e.preventDefault();
    clearTimeout(timer);
    nlFilter = { question, ids: null }; // loading state
    renderNlFilterBanner();
    try {
      const resp = await chrome.runtime.sendMessage({
        type: 'FILTER_LIBRARY',
        question,
        docs: buildAskDocs(),
      });
      nlFilter = { question, ids: resp?.ok ? resp.ids || [] : [], error: resp?.error };
    } catch (err) {
      nlFilter = { question, ids: [], error: err?.message || 'Filter failed' };
    }
    reset();
    showOnly(nlFilter);
  });
  // '/' focuses search from anywhere on the page.
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || inField(e.target)) return;
    e.preventDefault();
    box.focus();
    box.select();
  });
}

function wireSelects() {
  $('sort').value = state.sort; // reflect the restored preference in the dropdown
  $('sort').addEventListener('change', (e) => setSort(e.target.value));
  const lang = $('lang-filter');
  for (const name of core('languages', slimRows)) lang.append(new Option(name, name));
  lang.addEventListener('change', () => {
    state.lang = lang.value;
    render();
  });
  $('mastery-filter')?.addEventListener('change', (e) => {
    state.mastery = e.target.value;
    render();
  });
}

/** Tell the user when the background worker found repos that need a fresh scan. */
async function showDrift() {
  const { repolens_drift: drift } = await chrome.storage.local.get('repolens_drift').catch(() => ({}));
  const banner = $('drift-banner');
  if (!banner || !drift?.staleCount || sessionStorage.getItem('drift_dismissed')) return;
  const n = drift.staleCount;
  banner.querySelector('.drift-msg').textContent =
    `${plural(n, 'repo')} ${n === 1 ? "hasn't" : "haven't"} been scanned in 14+ days.`;
  banner.classList.remove('hidden');
}

/** Saved rows win (richer capabilities); the local cache fills the gaps (repos scanned with
 * auto-save off) and supplies a blurb for older payloads. Returns how many came from the cache. */
function loadRows(saved, cached, sparks) {
  const scans = new Map([...cached, ...saved].map((p) => [p.repoId, p]));
  const merged = mergeRows(libraryRows(saved), libraryRows(cached));
  setRows(
    merged.map((r) => {
      const full = cacheByRepo.get(r.repoId);
      return {
        ...r,
        license: scans.get(r.repoId)?.license,
        language: scans.get(r.repoId)?.language,
        hasCache: !!full,
        blurb: r.blurb || full?.description || '',
        searchText: [full?.eli5, full?.technical, (full?.use_cases || []).join(' ')]
          .filter(Boolean)
          .join(' '),
        masteryLevel: masteryMap[r.repoId]?.level || 'new',
        spark: sparks[r.repoId] || '',
      };
    })
  );
  return merged.length - saved.length;
}

// ─── Vee onboarding: first-run intro + milestone offer ────────────────────────
// The tour needs the demo repo to exist as a real card, so we seed it, mark the
// run pending, and reload — init then loads the demo as an ordinary row and
// checkOnboarding() resumes the coachmark. (See the empty-state branch in init.)
const INTRO_PENDING = 'rl_intro_pending';

async function seedDemo() {
  // Never clobber a real scan that happens to share the demo's id (honojs/hono).
  if (allRows.some((r) => r.repoId === DEMO_REPO.repoId && !isDemo(r))) return false;
  try {
    await saveRepo(DEMO_REPO);
    await saveScene(demoScene());
    return true;
  } catch {
    return false; // store failure → caller shows the normal empty state instead of a dead blank page
  }
}

// Explicit replay (empty-state chip / palette): seed + reload into the tour.
// seedDemo() no-ops if a real honojs/hono exists or the store fails; either way
// we reload — the tour runs against whatever grid is present.
async function startIntro() {
  if (sessionStorage.getItem(INTRO_PENDING)) return; // a run is already queued
  await seedDemo();
  sessionStorage.setItem(INTRO_PENDING, '1');
  location.reload();
}

function runIntroTour() {
  startCoachmark({
    steps: introStageA(),
    copy: COPY,
    onExit: async () => {
      // Stage B picks up in the output tab (Task 7) — hand it the demo + a marker.
      try {
        await chrome.storage.local.set({ onboardingSeen: true, onboardingStage: 'verdict' });
      } catch {
        /* storage best-effort */
      }
      // openCachedAnalysis writes the demo payload into chrome.storage.session and opens
      // output-tab.html?key=… (the path Stage B reads). openRow would miss — the demo lives
      // in the IndexedDB repos/scenes stores, not the listCached() cache that backs cacheByRepo.
      await openCachedAnalysis(DEMO_REPO);
    },
  });
}

/** Ask whether to run the milestone tour: Show me / Maybe later / Don't ask. */
function offerMilestone(realCount) {
  const veil = document.createElement('div');
  veil.className = 'cm-veil';
  veil.innerHTML = core('milestone', (COPY.milestoneOffer || '').replace('{N}', String(realCount)));
  const buttons = [...veil.querySelectorAll('button')]; // DOM/tab order
  const [never, later, show] = buttons;
  // Remember where focus was so we can hand it back on close (a11y: no focus loss).
  const prevFocus = document.activeElement;
  const close = (patch) => {
    document.removeEventListener('keydown', onKeydown);
    veil.remove();
    prevFocus?.focus?.();
    chrome.storage.local.set(patch).catch(() => {});
  };
  const onKeydown = (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      later.click();
      return;
    }
    if (e.key !== 'Tab') return;
    // Trap Tab/Shift+Tab so focus cycles the three buttons (wrap first↔last).
    const [from, to] = e.shiftKey ? [never, show] : [show, never];
    if (document.activeElement !== from) return;
    e.preventDefault();
    to.focus();
  };
  show.onclick = () => {
    close({ milestoneTourSeen: true });
    startCoachmark({ steps: milestoneSteps(), copy: COPY });
  };
  later.onclick = () => close({ milestoneSnoozeAt10: true }); // Escape maps here (snooze)
  never.onclick = () => close({ milestoneTourSeen: true });
  document.addEventListener('keydown', onKeydown);
  document.body.append(veil);
  show.focus(); // move focus to the primary action on mount
}

// Run after the grid is rendered (init's non-empty path). Resumes a pending intro
// first, otherwise gates the milestone offer on real (non-demo) repo count.
async function checkOnboarding() {
  if (sessionStorage.getItem(INTRO_PENDING)) {
    sessionStorage.removeItem(INTRO_PENDING);
    runIntroTour();
    return;
  }
  let prefs = {};
  try {
    prefs = await chrome.storage.local.get(['onboardingSeen', 'milestoneTourSeen', 'milestoneSnoozeAt10']);
  } catch {
    return;
  }
  const real = withoutDemo(allRows);
  // A returning user who never saw the intro: mark it seen silently (no demo seed).
  if (!prefs.onboardingSeen) {
    try {
      await chrome.storage.local.set({ onboardingSeen: true });
    } catch {
      /* best-effort */
    }
  }
  // Snooze: "Maybe later" defers the offer until the library reaches ≥10 real repos.
  let snoozed = !!prefs.milestoneSnoozeAt10;
  if (snoozed && real.length >= 10) {
    snoozed = false;
    try {
      await chrome.storage.local.set({ milestoneSnoozeAt10: false });
    } catch {
      /* best-effort */
    }
  }
  if (snoozed) return;
  if (
    shouldOfferMilestone({
      realCount: real.length,
      milestoneTourSeen: prefs.milestoneTourSeen,
      onboardingSeen: true,
    })
  ) {
    offerMilestone(real.length);
  }
}

/** Brand-new user, no run queued: seed the demo and reload into the tour. */
async function firstRun() {
  const { onboardingSeen } = await chrome.storage.local.get('onboardingSeen').catch(() => ({}));
  if (onboardingSeen || sessionStorage.getItem(INTRO_PENDING)) return false;
  // Only queue the tour if the demo actually seeded; otherwise the normal empty state shows.
  if (!(await seedDemo())) return false;
  sessionStorage.setItem(INTRO_PENDING, '1');
  location.reload();
  return true;
}

/** Returning user: sweep any demo rows left behind by an interrupted tour. */
async function sweepDemo() {
  const real = withoutDemo(allRows);
  if (real.length === allRows.length) return;
  const { onboardingSeen } = await chrome.storage.local.get('onboardingSeen').catch(() => ({}));
  if (!onboardingSeen || sessionStorage.getItem(INTRO_PENDING)) return;
  for (const { repoId } of allRows.filter(isDemo)) {
    await deleteRepo(repoId);
    await deleteSnapshots(repoId);
  }
  await Promise.resolve(deleteScene(demoScene().id)).catch(() => {}); // the scene may not exist
  setRows(real);
}

async function init() {
  $('settings')?.addEventListener('click', () => chrome.runtime.openOptionsPage());
  $('lib-whats-new')?.addEventListener('click', () => page('whats-new.html'));
  $('lib-btn-grid')?.addEventListener('click', () => setView('list'));
  $('lib-btn-radar')?.addEventListener('click', () => toggleView('radar'));
  $('lib-btn-corkboard')?.addEventListener('click', () => toggleView('corkboard'));
  wireToolbar(); // before the empty-state return, so Import works on an empty library

  const [
    points,
    cachedList,
    local,
    savedCollections,
    savedDecisions,
    savedRubric,
    savedEvals,
    mastery,
    snapshots,
  ] = await Promise.all([
    scrollPoints(),
    listCached().catch(() => []),
    chrome.storage.local.get(null).catch(() => ({})),
    listCollections().catch(() => []),
    listDecisions().catch(() => []),
    loadRubric(),
    listEvals(),
    getAllMastery(),
    listAllSnapshots(),
  ]);
  // The Verdict tab stamps its decisions `timestamp`; this page reads `savedAt`.
  decisionMap = new Map(savedDecisions.map((d) => [d.repoId, { ...d, savedAt: d.savedAt || d.timestamp }]));
  pinned = new Set(Array.isArray(local.repolens_pinned) ? local.repolens_pinned : []);
  savedFilters = Array.isArray(local[SAVED_FILTERS_KEY]) ? local[SAVED_FILTERS_KEY] : [];
  rubric = savedRubric;
  evalMap = savedEvals;
  collections = savedCollections;
  masteryMap = mastery || {};
  for (const [k, v] of Object.entries(local)) {
    if (k.startsWith(NOTE_PREFIX) && typeof v === 'string' && v.trim())
      notesMap.set(k.slice(NOTE_PREFIX.length), v.trim());
  }
  if (local.librarySort) state.sort = local.librarySort;
  if (local.libraryDensity === 'compact') setDensity(true);
  showDrift();

  const cached = cachedList.filter((c) => c?.repoId);
  cacheByRepo = new Map(cached.map((c) => [c.repoId, c]));
  const extra = loadRows(
    points.map((p) => p.payload),
    cached,
    core('sparks', Object.fromEntries(snapshots))
  );
  if (extra) {
    $('note').classList.remove('hidden');
    $('note').textContent =
      `${plural(extra, 'repo')} shown from local scan history (not saved to your library).`;
  }

  if (allRows.length) {
    await sweepDemo();
    if (!allRows.length) return location.reload(); // back to the clean empty state
  } else {
    if (await firstRun()) return;
    $('grid').classList.add('hidden');
    $('caps').classList.add('hidden');
    fill($('empty'), core('empty', local.mascotEnabled === false ? null : veeSvg()));
    $('lib-tour-chip')?.addEventListener('click', startIntro);
    return;
  }
  // Pre-fill search from URL hash (e.g., library.html#search=owner/repo)
  state.query = new URLSearchParams(location.hash.slice(1)).get('search') || '';
  $('search').value = state.query;

  renderAll();
  initLibraryPalette();
  // The ask bar is a <form>; MV3 CSP blocks inline handlers, so stop implicit submit here.
  $('ask-bar')?.addEventListener('submit', (e) => e.preventDefault());
  $('ask-btn')?.addEventListener('click', submitAsk);
  $('ask-input')?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submitAsk();
  });
  wireSearch();
  wireSelects();
  await checkOnboarding();
}

init().catch((err) => {
  setStatus(`Library could not load: ${err?.message || 'unknown error'}`);
  $('grid')?.classList.add('hidden');
  const empty = $('empty');
  if (!empty) return;
  empty.classList.remove('hidden');
  empty.textContent =
    'Library could not load. Close other RepoLens tabs, reload the extension, then reopen Library.';
});
