// The analysis page (output-tab.html): its saved data, clicks and keys for pages.mjs.
import { diffAnalyses } from '../../src/diff-analysis.js';
import { hashRepoId } from '../../src/store.js';
import { actForTab } from '../../src/output-acts.js';
import { evidenceFixes } from './evidence-scenes.mjs';
import { hostileOutput } from './hostile-scenes.mjs';
import { rng, str, strs } from './gen.mjs';
import { flatScaffold } from './intended.mjs';

const DAY = 864e5;
const FRAMEWORKS = {
  systems: ['toc', 'loops', 'pdca', 'dmaic'], ideate: ['triz', 'scamper', 'lateral', 'morph'], prioritize: ['pareto', 'eisenhower'],
};

/** Finished reports, one per lens, with the shapes the lens parsers return. */
function reports(r) {
  const t = (n = 6) => str(r, n).trim() || 'plain';
  const some = (a, b, f = () => t()) => r.list(a, b, f);
  const level = () => r.pick(['Confirmed', 'Likely', 'Speculative', 'Unknown']);
  return {
    toc: { bottleneck: { name: t(2), why: t() }, exploit: some(0, 3), next_bottleneck: { name: t(2), why: t() } },
    loops: { loops: some(0, 3, () => ({ name: t(2), type: r.pick(['reinforcing', 'balancing']), cycle: some(0, 5, () => t(2)), effect: t() })) },
    pdca: { plan: t(), do: t(), check: t(), act: t() },
    dmaic: { define: t(), measure: some(0, 3), analyze: t(), improve: some(0, 3), control: some(0, 3) },
    triz: { contradiction: { improving: t(2), worsening: t(2) }, principles: some(0, 3, () => ({ number: r.int(1, 40), name: t(2), application: t() })), idea: r.pick(['', t()]) },
    scamper: { items: some(1, 7, () => ({ lens: r.pick(['Substitute', 'Combine', 'Adapt', 'Put to another use']), idea: t() })) },
    lateral: { provocation: t(), leap: t(), ideas: some(0, 4) },
    morph: { dimensions: some(1, 4, () => ({ name: t(2), options: some(1, 4, () => t(1)) })), combinations: some(0, 3, () => ({ picks: some(1, 3, () => t(1)), idea: t() })) },
    pareto: { vital_few: some(0, 4, () => ({ factor: t(2), share: r.pick(['~80% of bugs', '35%', 'most', '']), impact: t() })), trivial_many: r.pick(['', t()]) },
    eisenhower: { do: some(0, 3), schedule: some(0, 3), delegate: some(0, 3), eliminate: some(0, 3) },
    deepDive: {
      atoms: some(1, 6).map((x, i) => ({ id: `a${i}`, name: `${x} ${i}`, kind: r.pick(['module', 'service']), purpose: t(), files: some(0, 3, () => `src/${t(1)}.ts`) })),
      lineage: { links: some(0, 6, () => ({ from: `a${r.int(0, 6)}`, to: `a${r.int(0, 6)}`, relation: 'feeds', why: r.pick(['', t()]) })), roots: [], leaves: [] },
      feynman: { explanation: t(20), gaps: some(0, 3), assumptions: some(0, 3), questions: some(0, 3, () => ({ q: t(), a: t() })), confidence: some(0, 3, () => ({ claim: t(), level: r.pick(['high', 'medium', 'low']), note: r.pick(['', t()]) })) },
      facts: r.pick([undefined, {
        fileCount: r.int(1, 900), languages: some(0, 8, () => ({ name: r.pick(['Rust', 'Go', 'Zig', 'Scala']), code: r.int(0, 9000) })), license: r.pick([null, { spdx: 'MIT' }]), manifests: some(0, 2, () => 'package.json'),
        dependencies: { npm: some(0, 3), cargo: [] }, depGraph: r.pick([undefined, { npm: { total: 120 } }]), tests: { present: true }, ci: { present: false }, architecture: { monorepo: r.next() < 0.5, containerized: true }, secrets: some(0, 2),
        ...r.pick([{}, { codeGraph: { nodes: 40, edgeCount: 90, symbols: { functions: 12, classes: 0, types: 3 }, hotspots: ['main', { qualified_name: 'a::<b>' }, {}], deadCode: ['x'] } }, { graph: { nodeCount: 3 } }]),
      }]),
    },
    sktpg: {
      thesis: { becoming: t(), forced_next: t(), opportunity: r.pick(['', t()]), before_consensus: t(), wrong_if: t() }, score: { value: r.int(0, 100), band: r.pick(['Noise', 'Interesting', 'Watchlist', 'Actionable', 'Urgent']) },
      base_rate: { reference_class: t(), rate: t(1), cause_of_death: t(), prior: 'low', evidence: level() }, weak_signals: some(0, 3, () => ({ signal: t(), why: t(), evidence: level(), forces_next: r.pick(['', t()]) })),
      hype_vs_motion: some(0, 3, () => ({ claim: t(), verdict: 'Mixed', evidence: t() })), bottleneck: { current: t(), weakening: t(), next: t(), who_profits: t() }, forecast: { base: t(), bull: t(), bear: t(), wildcard: t() },
      becomes_obvious: some(0, 3), actions: some(0, 3, () => ({ action: t(), timeframe: 'now', why_now: t() })), premortem: some(0, 3, () => ({ kill_path: t(), likelihood: 'high', survives: r.next() < 0.5 })), tracking: some(0, 3, () => ({ signal: t(), flag: r.pick(['red', 'green', 'yellow']), why: t() })),
    },
    docsQuality: { score: r.int(0, 100), grade: r.pick(['A', 'B', 'C', 'D', 'F']), summary: r.pick(['', t()]), overall_verdict: r.pick(['yes', 'partially', 'no']), sections: some(0, 5, () => ({ name: t(2), score: r.int(0, 100), verdict: r.pick(['', t()]), missing: [] })), strengths: some(0, 3), gaps: some(0, 3) },
    maintenance: { band: r.pick(['active', 'slowing', 'stale', 'abandoned']), bus_factor: r.pick(['safe', 'concentrated', 'solo', 'unknown']), days_since_push: r.pick([null, 0, 40]), summary: r.pick(['', t()]), watch_list: some(0, 3) },
    fitsStack: { verdict: r.pick(['slots-in', 'new-paradigm', 'conflict']), summary: t(), integrations: some(0, 3), risks: some(0, 3), recommendation: r.pick(['', t()]) },
    synergies: { synergies: some(0, 4, () => ({ repoId: `x/${r.int(1, 9)}`, category: r.pick(['', 'cli']), synergy: t(), in_library: r.next() < 0.5 })) },
    versus: { summary_a: t(), summary_b: t(), dimensions: some(0, 4, () => ({ label: t(2), a: t(), b: t(), winner: r.pick(['a', 'b', 'tie']) })), pick_a_when: some(0, 3), pick_b_when: some(0, 3), verdict: r.pick(['', t()]) },
    combos: some(1, 4, () => ({ title: r.pick(['', t(3)]), pitch: t(), repoIds: ['acme/api', 'zed/zed'], contributions: [{ repoId: 'acme/api', role: t() }], novelty: r.int(0, 5), feasibility: r.int(0, 5), first_step: r.pick(['', t()]) })),
  };
}

/** The advice and models newer scans carry. Each may be missing or empty, as in an older scan. */
function advice(r) {
  const t = (n = 6) => str(r, n).trim() || 'plain';
  const some = (n, f = () => t()) => r.list(0, n, f);
  const maybe = full => r.pick([undefined, {}, full, full]);
  const list = full => r.pick([undefined, [], full, full]);
  const level = () => r.pick(['low', 'medium', 'high']);
  return {
    recommendation: maybe({ action: r.pick(['adopt', 'trial', 'compare', 'hold', 'avoid', 'odd <x>', '']), title: r.pick(['', t()]), rationale: r.pick(['', t()]), next: r.pick(['', t()]) }),
    confidence: maybe({ level: r.pick(['', 'high', 'low']), reason: r.pick(['', t()]) }),
    evidence: list(some(4, () => ({ claim: t(), why: r.pick(['', t()]), type: r.pick(['health', 'risk', 'strength']) }))),
    action_plan: maybe({ goal: r.pick(['', t()]), steps: some(3, () => ({ time: r.pick(['', '5 min']), title: r.pick(['', t(2)]), action: t(), success: r.pick(['', t()]) })), validation_checklist: some(3), questions: some(2) }),
    mental_model: maybe({ kind: r.pick(['', 'library']), stack_role: r.pick(['', t()]), inputs: some(3), outputs: some(3), core_abstractions: some(3), extension_points: some(2), hidden_assumptions: some(2), failure_boundaries: some(2) }),
    risk_register: list(some(4, () => ({ risk: t(), probability: level(), impact: level(), evidence: t(), mitigation: r.pick(['', t()]), validate: r.pick(['', t()]) }))),
    adoption_simulation: maybe({ day_1: t(), week_1: r.pick(['', t()]), month_1: t(), exit_cost: r.pick(['', t()]) }),
    learning_path: list(some(4, () => ({ concept: t(2), why: r.pick(['', t()]), exercise: r.pick(['', t()]) }))),
  };
}

/** The lens slots of a session with every lens finished ('done'), failed ('error') or untouched. */
function lenses(r, state, id) {
  if (state === 'none') return {};
  const out = reports(r);
  const slot = result => (state === 'error' ? { status: 'error', error: r.pick(['Model <x> said no', '']) } : { status: 'done', result });
  return {
    ...Object.fromEntries(Object.entries(FRAMEWORKS).map(([lens, keys]) => [lens, { active: keys[0], runs: Object.fromEntries(keys.map(k => [k, slot(out[k])])) }])),
    ...Object.fromEntries(['sktpg', 'docsQuality', 'maintenance', 'fitsStack', 'synergies'].map(k => [k, slot(out[k])])),
    deepDive: { ...slot(), ...out.deepDive },
    versus: { ...slot(out.versus), a: id, b: 'zed/zed' },
    combinator: { ...slot(), mode: r.pick(['repo', 'library']), wildness: 0.35, results: out.combos, total: out.combos.length },
    askRepo: { history: [{ question: 'Is it <fast>?', answer: 'Yes & no' }], pending: null },
  };
}

const STATE = ['done', 'error', 'none'];

export function output(s, now) {
  const r = rng(4241 * (s + 1));
  const t = (n = 6) => str(r, n).trim() || 'plain';
  const id = ['acme/api', 'left-pad', 'b/Core'][s % 3];
  const iso = d => new Date(now - d * DAY).toISOString();
  const scan = {
    repoId: id, platform: s % 3 === 1 ? 'npm' : 'github', name: id.split('/').pop(), description: r.pick(['', `About ${t()}`]), language: r.pick(['Rust', 'Go', 'Unknown']), license: r.pick(['MIT', 'GPL-3.0', 'Unknown', '']),
    stars: r.pick([0, 999, 15234, 1234567]), category: 'database', capabilities: r.pick([[], ['vector-index', 'cli']]), version: '1.2.0', eli5: `${t(20)}. And more.\n\n${t(20)}`, technical: `${t(30)}\n\n${t(9)}`, analogies: r.list(0, 3, () => t()), bottom_line: r.pick(['', t()]),
    use_cases: { core_fit: t(), good_fit: t(), works_well: t(), long_term: t() }, skip_if: { overkill: t(), wrong_tool: t(), needs_care: t(), consider: t() }, enables: t(20), pros: strs(r), cons: strs(r),
    alternatives: [{ name: 'zed/zed', when: t() }, { name: 'other/thing', when: t() }, { name: 'a b c', when: t() }], health: { score: r.pick([0, 45, 72, 91]), commit_activity: 80, issue_response: 40, pr_merge_rate: 0, maintainer_count: 12, summary: t() },
    red_flags: r.list(0, 5, () => ({ severity: r.pick(['ok', 'warning']), title: t(2), text: t() })), start_here: r.list(0, 3, () => ({ icon: '📘', title: t(2), desc: t(), tag: 'docs' })),
    tech_stack: { built_with: strs(r), key_dependencies: r.list(0, 3, i => ({ name: `dep${r.int(0, 4)}`, purpose: t(i) })) }, dependencies: r.list(0, 6, () => ({ name: `dep${r.int(0, 9)}`, version: r.pick(['', '^1.0.0']) })),
    languages: r.pick([[], [{ name: 'Rust', pct: 80.5, code: 9 }, { name: 'Scala', pct: 19.5, code: 2 }]]), inputTokensEstimate: r.pick([undefined, 12345]), saved_at: iso(r.pick([0.1, 1.2, 12])),
    highlights: r.list(0, 4, () => ({ tab: r.pick(['health', 'red_flags', 'pros', 'nope', 'tech_stack']), severity: r.pick(['risk', 'opportunity', 'note']), text: t(), why: r.pick(['', t()]) })),
    ...advice(r),
  };
  const before = { ...scan, stars: 900, version: '1.0.0', health: { score: 60 }, red_flags: [{ severity: 'warning', title: 'Old flag' }], cachedAt: now - 3.5 * DAY };
  const repos = [id, 'zed/zed', 'numpy', 'vuejs/vue', 'x/agent'].map((repoId, i) => ({ id: hashRepoId(repoId), payload: { repoId, platform: 'github', description: t(), eli5: t(12), language: i % 2 ? 'Rust' : 'Go', category: 'database', license: ['MIT', 'GPL-3.0', 'AGPL-3.0', '', 'Apache-2.0'][i], stars: 10 * i, capabilities: ['cli'], compare_hooks: r.pick(['', t()]), saved_at: iso(i * 3) } }));
  const center = String(hashRepoId(id));
  const nodes = [['11', { name: 'zed', repoId: 'zed/zed', kind: 'repo', analyzed: true }], ['12', { name: 'some <lib>', kind: 'repo' }], ['13', { title: 'An <idea>', kind: 'idea', pitch: 'Join them' }]];
  const snap = k => ({ ts: iso(30 - k * 7), health: r.pick([null, 40, 60 + k]), fit: r.pick(['strong', 'solid', 'care', 'risky']), stars: k, flags: r.pick([[], ['Few <tests>'], ['Old', 'Slow']]) });
  return {
    stores: {
      repos,
      snapshots: [{ id: hashRepoId(id), repoId: id, snaps: Array.from({ length: [4, 1, 2][s % 3] }, (_, k) => snap(k)) }],
      nodes: s === 1 ? [] : nodes.map(([nid, payload]) => ({ id: nid, payload })),
      edges: s === 1 ? [] : nodes.map(([nid], i) => ({ id: `e${i}`, source: center, target: nid, label: ['similar', 'alternative', 'idea'][i] })),
      collections: s === 2 ? [] : [{ id: 'c1', payload: { id: 'c1', name: 'Vectors <1>', color: '#22c55e', repoIds: [id], createdAt: iso(9), updatedAt: iso(9) } }, { id: 'c2', payload: { id: 'c2', name: 'Later', color: 'red;x', repoIds: [], createdAt: iso(8), updatedAt: iso(8) } }],
      decisions: s === 2 ? [] : [{ id, payload: { repoId: id, decision: ['adopt', 'hold'][s % 2], note: ['nice <one>', ''][s % 2], timestamp: iso([40, 1][s % 2]) } }],
    },
    local: s === 1 ? { sktpgEnabled: false, mascotEnabled: false, theme: 'daylight' } : s === 2 ? { guideSeen: true, seenVersion: '3.0.0' } : {},
    session: { k: { ...scan, loading: false, saved: [true, false, 'skipped'][s % 3], saveError: s === 1 ? 'disk <full>' : undefined, cached: s !== 1, diff: s === 2 ? null : diffAnalyses(before, scan), ...lenses(r, STATE[s % 3], id) } },
  };
}

/** Changes the session the way the background worker does. */
const update = (patch, wait = 90) => [`const k = (await chrome.storage.session.get('k')).k; await chrome.storage.session.set({ k: { ...k, ...(${JSON.stringify(patch)}) } })`, wait];
const act = n => `$('.act-tab[data-act="${actForTab(n)}"]').click()`;
export const tab = n => `${act(n)}; $('.tab-btn[data-tab="${n}"]')?.click()`;
const click = (sel, wait = 60) => [`$('${sel}')?.click()`, wait];
const loading = (patch, more = {}) => d => { d.session = { k: { loading: true, repoId: 'acme/api', platform: 'github', status: 'fetching', ...patch } }; Object.assign(d, more); };
// v3 links an alternative without an owner to github.com/<name>, which is rarely its repo.
const ALTS = `for (const a of document.querySelectorAll('.alt-scan-link')) { const n = a.getAttribute('href').replace('https://github.com/', ''); if (!/\\/|^search/.test(n)) a.setAttribute('href', 'https://github.com/search?q=' + encodeURIComponent(n) + '&type=repositories'); }`;
const OPEN = `document.activeElement.blur(); key('k', document.body, { metaKey: true })`;
// v3 lists the newest repos without their names.
const RECENT = `document.querySelectorAll('.pl-item[data-idx="38"], .pl-item[data-idx="38"] ~ *').forEach(e => e.remove())`;
// v3's current step is marked done instead of active.
// The original's advice names a sign-in this port leaves out.
const HINT = `const h = document.querySelector('#error-hint'); if (h) h.textContent = h.textContent.replace('Claude/ChatGPT subscription', 'ChatGPT or xAI');`;
const DOTS = `[...document.querySelectorAll('.dd-step-track')].filter(t => !t.fixed).forEach(t => { t.fixed = true; const d = [...t.children].filter(x => x.classList.contains('done')).at(-1); if (d) { d.classList.remove('done'); d.classList.add('active'); } });`;
const RUNNING = { status: 'running' };

const ATOMS = {
  atoms: [['main', 'module', ['src/main.ts']], ['core', 'service', ['src/core.ts', 'src/a.ts']], ['store', 'data', ['db/x.ts']], ['idea <x>', 'concept', []]].map(([name, kind, files], i) => ({ id: `a${i}`, name, kind, files, purpose: `Does ${name}` })),
  lineage: { links: [['a0', 'a1'], ['a1', 'a2'], ['a1', 'a3']].map(([from, to]) => ({ from, to, relation: 'feeds', why: 'It <needs> it' })), roots: ['a0'], leaves: ['a2'] },
  feynman: { explanation: 'It works.', gaps: [], assumptions: [], questions: ['One <1>', 'Two', 'Three'].map(q => ({ q, a: `${q}!` })), confidence: [] },
};

export const outputPage = {
  url: () => 'output-tab.html?key=k',
  data: output,
  settle: 450,
  v3: [ALTS, DOTS, HINT],
  // The original deletes the badge before its first use, and loses the dots when it draws a row of tabs.
  // The evidence check exists only in the port; evidence-scenes.mjs covers it.
  skip: ['#decision-badge', '.tab-badge', '#evidence-check'],
  scenes: [
    { name: 'blueprint', shows: ['rl-tour-card', 'canvas-legend', '"type": "excalidraw"', '<svg', '\\"id\\":\\"repo:'], files: t => t.replace(/"(updated|seed|versionNonce|id)":\s*("[^"]*"|\d+)/g, ''), data: d => { d.session.k.deepDive = { status: 'done', ...ATOMS }; }, steps: [
      [tab(27), 200], ...Array.from({ length: 7 }, () => `$$('.rl-tour-ctl button').at(-1)?.click()`), `$('.canvas-export-bar button').click()`, `$$('.rl-tour-ctl button').at(-1).click()`, `$('.rl-tour-ctl button').click()`, `$('.canvas-export-bar button').click()`,
      click('.canvas-export-bar button:nth-child(2)', 100), click('.canvas-export-bar button:nth-child(3)', 100), [act(9), 60], [tab(27), 100],
    ] },
    { name: 'blueprint, later', shows: ['Run', 'canvas-export-bar'], data: d => { delete d.session.k.deepDive; }, steps: [[tab(27), 100], update({ deepDive: { status: 'atoms' } }), update({ deepDive: { status: 'done', ...ATOMS } }, 250)] },
    { name: 'quiz', shows: ['Question 3 of 3', 'One <1>!', 'uc-level', 'Solid on', 'Revisit', 'Saved to your library', '\\"gotIt\\":1'], data: d => { d.session.k.deepDive = { status: 'done', ...ATOMS }; }, steps: [tab(10), ...['gotIt', 'shaky', 'missed'].flatMap(g => [`$('[data-uc="reveal"]').click()`, [`$('[data-uc="${g}"]').click()`, 100]])] },
    { name: 'tour', shows: ['cm-card', 'canvas-export-bar', '"onboardingSeen": true'], data: d => { d.local.onboardingStage = 'verdict'; d.stores.repos.push({ id: hashRepoId('honojs/hono'), payload: { repoId: 'honojs/hono', __demo__: true } }); Object.assign(d.session.k, { repoId: 'honojs/hono', __demo__: true, deepDive: { status: 'done', ...ATOMS } }); }, steps: Array.from({ length: 6 }, () => [`$$('.cm-ctl button:not(.cm-skip)').at(-1)?.click()`, 350]) },
    { name: 'no session', shows: ['Analysis session was not found'], data: d => { d.session = {}; }, steps: [[`const t = Date.now(); Date.now = () => t + 16e3`, 400]] },
    { name: 'worker died', shows: ['stopped responding. Reload the extension'], skip: ['#loading-bar', '#loading-msg'], data: loading({ heartbeatAt: 1, status: 'thinking' }), steps: [[`const t = Date.now(); Date.now = () => t + 91e3`, 900]] },
    { name: 'slow provider', shows: ['Still working'], skip: ['#main-content', '#loading-bar'], data: loading({ heartbeatAt: 9e15, statusMsg: 'Reading', status: 'thinking' }), steps: [[`const t = Date.now(); Date.now = () => t + 91e3`, 1200]] },
    { name: 'tabs', steps: [...Array.from({ length: 28 }, (_, i) => [tab(i), i === 19 || i === 27 ? 150 : 30]), click('#ts-more'), click('#ts-more'), click('.v-jump'), click('.hl-row.clickable')] },
    { name: 'frameworks', steps: [...[11, 12, 13].flatMap(n => [tab(n), ...[1, 2, 3].map(i => `$$('#t${n} .lens-chip')[${i}]?.click()`)]), click('#t11 .runall'), `$('#t12 .lens-body .lens-chip')?.click()`] },
    { name: 'start_lenses', steps: [['#dd-run', 10], ['#sk-run', 14], ['#syn-run', 18], ['#dq-run', 21], ['#maint-run', 22], ['#fs-run', 25]].flatMap(([b, n]) => [tab(n), click(b)]) },
    { name: 'live', steps: [
      ...['fetching', 'atoms', 'lineage', 'feynman'].map(status => update({ deepDive: { status } })), update({ systems: { active: 'toc', runs: { toc: RUNNING, loops: { status: 'error', error: 'no' } } } }), update({ sktpg: RUNNING, docsQuality: RUNNING, maintenance: RUNNING, fitsStack: RUNNING, synergies: RUNNING }),
      update({ versus: { status: 'fetching', a: 'acme/api', b: 'x' } }), update({ combinator: { status: 'running', results: [], total: 3 } }), update({ combinator: { status: 'running', results: [{ title: 'One', repoIds: ['a/b'], novelty: 3, feasibility: 9 }], total: 3, mode: 'library', wildness: 0.5 } }),
      update({ combinator: null, retag: { status: 'running', done: 2, total: 9 } }), update({ retag: { status: 'done', total: 9 } }), update({ askRepo: { history: [], pending: { status: 'thinking', question: 'Why <?>' } } }),
      update({ askRepo: { history: [{ question: 'Why <?>', answer: 'Because' }], pending: { status: 'done', question: 'Why <?>', answer: 'Because' } } }), update({ askRepo: { history: [], pending: { status: 'error', question: 'Why', error: 'No <key>' } } }),
    ] },
    { name: 'sktpg_switch', skip: ['#t14'], steps: [[`await chrome.storage.local.set({ sktpgEnabled: false })`, 90], [`await chrome.storage.local.set({ sktpgEnabled: true })`, 90]] },
    { name: 'versus_and_combine', steps: [
      tab(17), click('#vs-again'), click('#vs-retry'), [`$('#vs-chips .vs-chip')?.click()`, 60], `$('#vs-input').value = ' zed/zed '; $('#vs-run').click()`,
      tab(20), click('.cb-pin'), click('#cb-change'), click('#t20 #cb-run'), `const m = $('input[name="cb-mode"][value="library"]'); if (m) m.checked = true; if ($('#cb-wildness')) $('#cb-wildness').value = 80; $('#cb-run')?.click()`,
    ] },
    { name: 'ask', steps: [tab(26), `$('.ask-sug')?.click()`, `$('#ask-send').click()`, update({ askRepo: { history: [{ question: 'Q1', answer: 'A1' }], pending: null } }), `$('#ask-input').value = 'And then?'; key('Enter', $('#ask-input'))`, update({ askRepo: { history: [{ question: 'Q1', answer: 'A1' }, { question: 'Q2', answer: 'A2' }], pending: null } }), click('#ask-clear', 120)] },
    { name: 'connections', steps: [[tab(19), 150], [`$$('.cn-node').at(-1)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`, 80], [`$$('.cn-node').at(-2)?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`, 80], [`$('.cn-node[data-node="11"]')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))`, 150], click('.cn-crumb', 150)] },
    { name: 'decision', skip: ['#dl-clear'], steps: [`$$('.dl-btn')[1].click()`, `$$('.dl-btn')[1].click()`, `$$('.dl-btn')[1].click()`, click('#dl-save'), `$$('.dl-btn')[0].click(); $('#dl-note').value = 'why <not>'`, [`$('#dl-save').click()`, 100], [`$('.dl-integrate-btn').click()`, 100]] },
    { name: 'header', files: t => t.split('———').map(f => (/_Scaffold generated by/.test(f) ? flatScaffold(f) : f)).join('———').replace(/Generated.*|\d{4}-\d\d-\d\d.*/g, ''), steps: [
      ...['#copy-url', '#copy-md', '#copy-slack', '#export-scaffold', '#export-html', '#open-library', '#whats-new-btn', '#open-guide', '#guide-settings', '#guide-library', '#guide-close'].map(b => click(b, 80)),
      ['', 1600], click('#add-to-board', 100), [`$$('.bp-row')[1]?.click()`, 100], [`$('.bp-row').click()`, 100], `key('Escape', document.body)`, click('#add-to-board', 100), click('#bp-open-lib'),
      `$$('.swatch')[2].click()`, `$('.action-menu summary').click()`, `document.body.click()`, `$('.action-menu summary').click()`, click('#copy-md'), `$('.alt-scan-btn')?.click()`,
    ] },
    { name: 'keys', steps: [...['d', 'ArrowRight', 'ArrowRight', 'ArrowLeft', 'v', 'e', 'h', 'u', 'm', 'o', 'l', '?', '?', '?', 'Escape'].map(k => `key('${k}', document.body)`), [`key('b', document.body)`, 100], `key('Escape', document.body)`, [`key('a', document.body)`, 100], `key('3', $('#ask-input'))`] },
    { name: 'palette', v3: [RECENT], port: [RECENT], steps: [OPEN, `key('ArrowDown', $('#palette-input'))`, `key('Enter', $('#palette-input'))`, OPEN, ...Array.from({ length: 12 }, () => `key('ArrowDown', $('#palette-input'))`), `key('Enter', $('#palette-input'))`, OPEN, `$$('.pl-item')[30].click()`, OPEN, `key('Escape', $('#palette-input'))`] },
    { name: 'tips', steps: [10, 14, 23, 25].flatMap(n => [act(n), `$('.tab-btn[data-tab="${n}"]').dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`, `$('.tab-btn[data-tab="${n}"]').dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))`]) },
    { name: 'loading', skip: ['#main-content', '#loading-bar', '#loading-msg'], data: loading({ quickData: { repoId: 'acme/api', description: 'A <db>', stars: 15234, language: 'Rust', license: 'MIT' } }), steps: [[``, 200], update({ status: 'thinking', provider: 'Gemini' }, 900), [``, 700], update({ statusMsg: 'Trying again…' }, 1100), [``, 700]] },
    { name: 'error', data: d => { d.session = { k: { error: 'Bad key', errorKind: ['auth', 'rate_limit', 'none'][d.session.k.platform === 'npm' ? 1 : 0], platform: 'github', repoId: 'acme/api' } }; }, steps: [`$('#settings-btn').click()`, `$('#paste-url-input').value = 'nope'; $('#paste-url-form').requestSubmit()`] },
  ],
  fixed: [
    ...evidenceFixes,
    ...hostileOutput(tab),
    { name: 'Arrow and number keys reach every tab', steps: ['ArrowRight', '9', 'ArrowRight', 'ArrowLeft', 'ArrowLeft'].map(k => [`key('${k}', document.body); (globalThis.__tabs ??= []).push($('.tab-content.active').id)`, 60]), see: `return __tabs;`, want: ['t0', 't6', 't7', 't6', 't8'] },
    { name: 'Tabs worth noting have a dot', data: d => { d.session.k.highlights = [{ tab: 'health', severity: 'risk', text: 'x' }]; }, steps: [act(7)], see: `return [...document.querySelectorAll('.tab-badge')].map(b => b.parentElement.dataset.tab);`, want: ['7'] },
    { name: 'A graded quiz survives another lens finishing', data: d => { d.session.k.deepDive.feynman.questions = [{ q: 'One', a: '1' }, { q: 'Two', a: '2' }]; }, steps: [tab(10), `$('[data-uc="reveal"]').click()`, `$('[data-uc="gotIt"]').click()`, update({ sktpg: { status: 'running' } })], see: `return document.querySelector('.uc-progress').textContent;`, want: 'Question 2 of 2' },
    { name: 'A verdict with emoji can be shared', data: d => { d.session.k.description = 'Fast 🚀 日本'; }, steps: [`$('#v-share').click()`], see: `const { decodeShareCard } = await import(chrome.runtime.getURL('src/share-card.js')); return decodeShareCard(__log.at(-1)[1].url.split('#')[1]).description;`, want: 'Fast 🚀 日本' },
    { name: 'The palette opens recent repos', steps: [`$('#open-palette').click()`, `type('#palette-input', 'vuejs')`, `key('Enter', $('#palette-input'))`], see: `return __log.at(-1)[1].url;`, want: 'ext:/library.html#search=vuejs%2Fvue' },
    { name: 'The loading text follows the worker', data: d => { d.session = { k: { loading: true, repoId: 'acme/api', platform: 'github', status: 'thinking', provider: 'Gemini' } }; }, steps: [`globalThis.__a = $('#loading-msg').textContent`, [`const k = (await chrome.storage.session.get('k')).k; await chrome.storage.session.set({ k: { ...k, statusMsg: 'Trying again…' } })`, 900]],
      see: `const m = document.querySelector('#loading-msg'); return [__a, m.textContent, m.style.opacity];`, want: ['Asking Gemini to read this…', 'Trying again…', '1'] },
    { name: 'The ⌘K button opens the palette and typing searches', steps: [`$('#open-palette').click()`, `type('#palette-input', 'combine')`], see: `return [document.querySelector('#palette-overlay').className, [...document.querySelectorAll('.pl-name')].map(x => x.textContent)[0]];`, want: ['visible', 'Combine'] },
    { name: 'Copying the verdict says so', steps: [`$('#v-copy').click()`], see: `return [document.querySelector('#v-copy').textContent, __log.at(-1)[0]];`, want: ['✓ Copied', 'copy'] },
    { name: 'A saved decision can be cleared', steps: [`$('#dl-clear').click()`, ['', 80], `$$('.dl-btn')[1].click()`, [`$('#dl-save').click()`, 80], [`$('#dl-clear').click()`, 80]], see: `return [document.querySelector('#decision-badge').className, document.querySelectorAll('.dl-btn[class*=selected]').length, !!document.querySelector('#dl-clear')];`, want: ['decision-badge', 0, false] },
    { name: 'A Library decision has its date', data: d => { const p = d.stores.decisions[0].payload; p.savedAt = p.timestamp; delete p.timestamp; }, steps: [], see: `return document.querySelector('.vd-btime').textContent;`, want: '1 month ago' },
    { name: 'A lens finishing elsewhere leaves a typed question alone', steps: [`${tab(26)}; $('#ask-input').value = 'half a quest'`, [`const k = (await chrome.storage.session.get('k')).k; await chrome.storage.session.set({ k: { ...k, sktpg: { status: 'running' } } })`, 120]], see: `return document.querySelector('#ask-input').value;`, want: 'half a quest' },
    { name: 'Run all lenses counts to the end', data: d => { for (const k of ['deepDive', 'synergies', 'systems', 'ideate', 'prioritize', 'sktpg']) delete d.session.k[k]; }, steps: [act(10), `$('#run-all-lenses').click()`,
      [`const k = (await chrome.storage.session.get('k')).k; const runs = keys => ({ active: keys[0], runs: Object.fromEntries(keys.map(x => [x, { status: 'error', error: 'x' }])) }); await chrome.storage.session.set({ k: { ...k, ...Object.fromEntries(['deepDive', 'synergies', 'sktpg'].map(x => [x, { status: 'error' }])), systems: runs(['toc', 'loops', 'pdca', 'dmaic']), ideate: runs(['triz', 'scamper', 'lateral', 'morph']), prioritize: runs(['pareto']) } })`, 100],
      `globalThis.__mid = $('#lens-progress').textContent`, [`const k = (await chrome.storage.session.get('k')).k; k.prioritize.runs.eisenhower = { status: 'error' }; await chrome.storage.session.set({ k })`, 100]],
      see: `return [__mid, document.querySelector('#lens-progress').textContent];`, want: ['5/6', '✓'] },
    { name: 'A scan that never finishes ends on the error screen', data: d => { d.session = { k: { loading: true, repoId: 'acme/api', platform: 'github', status: 'thinking' } }; }, steps: [[`const t = Date.now(); Date.now = () => t + 361e3`, 900]], see: `return [document.querySelector('#error-state').style.display, document.querySelector('#error-msg').textContent, document.querySelector('#retry-btn').style.display];`, want: ['flex', 'Analysis timed out after 6 minutes — please retry.', ''] },
    { name: 'The loading bar keeps moving while the model thinks', data: d => { d.session = { k: { loading: true, repoId: 'acme/api', platform: 'github', status: 'thinking' } }; }, steps: [['', 500]], see: `return document.querySelector('#loading-bar').style.width;`, want: '92%' },
    { name: 'The header shows the decision', steps: [], see: `const b = document.querySelector('#decision-badge'); return [b.textContent, b.className, document.querySelectorAll('.meta-pills .pill').length > 1];`, want: ['Adopt', 'decision-badge visible', true] },
  ],
};
