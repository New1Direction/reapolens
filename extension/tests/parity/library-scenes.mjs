// Library scenes for what 3.3.0 added: views, mastery, restore, the tours and the sample repo.

/** The number a repo's rows are stored under. */
export const keyOf = repoId => Math.abs([...repoId].reduce((h, c) => ((h << 5) + h + c.charCodeAt(0)) | 0, 5381)) || 1;

/** Stored rows behind sparklines, mastery dots and the Corkboard. */
export function extraStores(r, saved, names, iso, s) {
  const key = i => String(keyOf(names[i]));
  const snap = (i, k) => ({ ts: iso(40 - k * 6), health: r.pick([null, 40, 55 + k, 90]), fit: r.pick(['strong', 'solid', 'care', 'risky']), stars: 10 * k, flags: r.pick([[], ['Few <tests>']]) });
  const levels = [['acme/api', 'understood', 40], ['zed/zed', 'explored', 3], ['numpy', 'understood', 0], ['gone/repo', 'new', 9]];
  const links = [[key(0), key(1), 'SYNERGIZES_WITH'], [key(0), key(2), 'COMPARED_TO'], [key(3), key(4), 'ALTERNATIVE_TO'], [key(0), '77', 'ALTERNATIVE_TO'], ['78', key(1), 'COMBINES']];
  return {
    snapshots: saved.slice(0, 7).map(({ repoId }, i) => ({ id: keyOf(repoId), repoId, snaps: Array.from({ length: i }, (_, k) => snap(i, k)) })),
    mastery: levels.map(([repoId, level, days]) => ({ id: repoId, payload: { level, updatedAt: iso(days), checkScore: 1 } })),
    nodes: [
      ...saved.slice(0, 5).map(a => ({ id: String(keyOf(a.repoId)), payload: { repoId: a.repoId, name: a.name, category: a.category, analyzed: true } })),
      { id: '77', payload: { name: 'other/<tool>', analyzed: false } },
      { id: '78', payload: { title: 'An idea / two', kind: 'idea' } },
    ],
    edges: links.map(([source, target, label], i) => ({ id: `e${i}`, source, target, label, properties: { why: 'both <fast>' } })),
    scenes: s === 2 ? [] : [{ id: 'library', kind: 'library', nodes: [{ id: names[0], x: 12, y: -30, pinned: true }, { id: names[3], x: 400, y: 250 }], edges: [], viewport: { x: 0, y: 0, zoom: 1 } }],
  };
}

const BACKUP = JSON.stringify({
  format: 'repolens-backup', version: 2, exportedAt: '2025-06-01T00:00:00.000Z',
  repos: [{ id: keyOf('new/one'), payload: { repoId: 'new/one', platform: 'github', name: 'one', health: { score: 70 } } }, { id: 'x' }],
  nodes: [],
  edges: [{ id: 'z1', source: '1', target: '2', label: 'L' }],
  collections: [{ id: 'c9', payload: { id: 'c9', name: 'From <file>', repoIds: ['new/one'] } }],
  decisions: [{ id: 'new/one', payload: { repoId: 'new/one', decision: 'adopt', savedAt: '2025-05-01T00:00:00.000Z' } }],
  snapshots: [{ id: keyOf('acme/web'), repoId: 'acme/web', snaps: [{ ts: '2025-01-01T00:00:00.000Z', health: 5, fit: 'care', stars: 1, flags: [] }] }],
  scenes: [],
  cache: [{ repoId: 'new/one', platform: 'github', cachedAt: 1.7e12, name: 'one' }],
});

/** Picks a backup file and waits for the question about it. */
const restore = text => [`const t = new DataTransfer(); t.items.add(new File([${JSON.stringify(text)}], 'b.json')); const f = $('#file-input'); f.files = t.files; f.dispatchEvent(new Event('change', { bubbles: true }))`, 150];

/** Presses the tour's main button. */
const next = [`$$('.cm-ctl button:not(.cm-skip)').at(-1)?.click()`, 350];
const times = (n, step) => Array.from({ length: n }, () => step);

const fresh = d => { d.stores = {}; d.local = {}; };
const offered = d => { d.local.milestoneTourSeen = false; };

export const libraryScenes = ({ palette, COUNTS, NO_FOCUS }) => [
  { name: 'mastery, review and views', shows: ['corkboard-panel', 'rl-kind-repo', 'Reviewing', 'lib-mastery m-understood', 'whats-new.html'], skip: COUNTS, v3: [NO_FOCUS], steps: [
    ...['understood', 'explored', 'new', ''].map(v => `pick('#mastery-filter', '${v}')`), `$('#review-queue').click()`, `$('#review-queue').click()`,
    [`$('#lib-btn-corkboard').click()`, 120], [`$('#corkboard-panel svg [data-node="acme/api"]')?.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))`, 100],
    [`$('#lib-btn-radar').click()`, 60], [`$('#lib-btn-corkboard').click()`, 120], `$('#lib-btn-grid').click()`,
    `$('[data-coll="c1"]').click()`, [palette('Corkboard')[0], 200], palette('List view'), `$('#lib-whats-new').click()`,
  ] },
  { name: 'restore', shows: ['This backup has', 'new/one', 'From <file>'], steps: [
    restore('no'), restore('{"app":"other"}'), restore(BACKUP), `$('#imp-cancel').click()`,
    restore(BACKUP), [`$('#imp-merge').click()`, 1300], restore(BACKUP), [`$('#imp-replace').click()`, 1300],
  ] },
  { name: 'first run', shows: ['cm-badge-demo', 'cm-card'], data: fresh, settle: 700, skip: COUNTS, steps: times(9, next) },
  { name: 'first run, skipped', shows: ['cm-card', '"onboardingSeen": true'], data: fresh, settle: 700, skip: COUNTS, steps: [[`$('.cm-skip').click()`, 200]] },
  { name: 'emptied', shows: ['lib-tour-chip', 'cm-card'], data: d => { fresh(d); d.local.onboardingSeen = true; }, steps: [[`$('#lib-tour-chip').click()`, 900], [`key('Escape', document.body)`, 200]] },
  { name: 'second tour', shows: ['Show me', 'cm-spotlight'], data: offered, skip: COUNTS, steps: [
    `key('Tab', document.activeElement)`, `key('Tab', document.activeElement, { shiftKey: true })`, `$$('.cm-ctl button')[2].click()`, ...times(6, next),
  ] },
  { name: 'second tour, later', shows: ['"milestoneSnoozeAt10": true'], data: offered, steps: [`key('Escape', document.body)`] },
  { name: 'second tour, never', shows: ['"milestoneTourSeen": true'], data: d => { offered(d); d.local.milestoneSnoozeAt10 = true; }, steps: [`$('.cm-ctl .cm-skip').click()`] },
  { name: 'left-over sample', steps: [], data: d => {
    d.stores.repos.push({ id: keyOf('honojs/hono'), payload: { ...d.stores.repos[0].payload, repoId: 'honojs/hono', name: 'hono', __demo__: true } });
  } },
];
