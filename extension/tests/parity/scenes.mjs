// The saved data and the clicks and keys that pages.mjs replays.
import { rng, analysis, str, strs } from './gen.mjs';
import { outputPage } from './output-scenes.mjs';
import { hostileLibrary } from './hostile-scenes.mjs';
import { smallPages } from './small-scenes.mjs';
import { extraStores, keyOf, libraryScenes } from './library-scenes.mjs';

const DAY = 864e5;
const NAMES = ['acme/api', 'acme/web', 'zed/zed', 'tokio-rs/tokio', 'vuejs/vue', 'left-pad', 'numpy', 'group/lab', 'b/Core', 'x/agent', 'y/cli', 'solo/<i>'];
const PLATFORM = { 'left-pad': 'npm', numpy: 'pypi', 'group/lab': 'gitlab' };
const LANGS = ['Rust', 'Go', 'TypeScript', 'Zig', 'C++'];

/** One analysis with the shape a real scan has, plus the odd missing field. */
function scan(r, repoId, now) {
  const a = analysis(r);
  const when = now - r.pick([0.2, 3, 12, 45, 400]) * DAY - r.int(0, 1e6);
  return {
    ...a, repoId, platform: PLATFORM[repoId] ?? 'github', name: repoId.split('/').pop(), description: r.pick([`About ${str(r, 6)}`, '', 'R & D <tools>']),
    language: r.pick(LANGS), license: r.pick(['MIT', 'GPL-3.0', 'Unknown']), stars: r.pick([0, 7, 999, 1234, 15234, 250000]), category: r.pick(['database', 'cli', '']),
    capabilities: a.capabilities ?? [], health: r.pick([{ score: r.int(20, 98) }, { score: 0 }]), red_flags: a.red_flags ?? [], pros: strs(r), cons: strs(r), use_cases: strs(r),
    languages: r.pick([[], [{ name: 'Rust', code: 900 }, { name: 'C', code: 20 }], [{ name: 'Go', code: 5 }], [{ name: 'TypeScript', code: 5 }, { name: 'CSS', code: 2 }]]),
    eli5: `It is a ${str(r, 12)}. Really.`, technical: str(r, 20), prevFitLevel: r.pick([undefined, 'strong', 'solid', 'care', 'risky']), cachedAt: when, saved_at: new Date(when).toISOString(),
  };
}

export function library(s, now) {
  const r = rng(977 * (s + 1));
  const scans = NAMES.map(id => scan(r, id, now));
  const saved = scans.slice(0, 10), cached = scans.filter((_, i) => i > 9 || i % 2 === 0);
  const iso = d => new Date(now - d * DAY).toISOString();
  return {
    stores: {
      repos: saved.map(({ cachedAt: _, ...payload }) => ({ id: keyOf(payload.repoId), payload })),
      ...extraStores(rng(s + 5), saved, NAMES, iso, s),
      collections: [['c1', 'Vectors', '#22c55e', ['acme/api', 'zed/zed']], ['c2', 'älter & <b>', 'red;x', ['numpy']]].map(([cid, name, color, repoIds]) => ({ id: cid, payload: { id: cid, name, color, repoIds, createdAt: iso(9), updatedAt: iso(9) } })),
      decisions: [['acme/api', 'adopt', 2], ['zed/zed', 'trial', 40], ['numpy', 'reject', 0.1], ['gone/repo', 'hold', 1]].map(([repoId, decision, d]) => ({ id: repoId, payload: { repoId, decision, savedAt: iso(d), note: decision === 'trial' ? 'nice <one>' : '' } })),
    },
    local: {
      ...Object.fromEntries(cached.map(a => [`rlcache:${a.platform}:${a.repoId}`, a])),
      repolens_pinned: ['vuejs/vue'], 'repolens_note_acme/web': `my note ${'long '.repeat(30)}`, 'repolens_note_zed/zed': 'two\nlines | pipe',
      repolens_evaluations: { 'acme/api': { scores: { docs: 4, types: 5 }, note: 'good', savedAt: iso(1) }, numpy: { scores: { docs: 0 }, note: '' } },
      repolens_drift: { staleCount: 2, checkedAt: iso(0) },
      repolens_saved_filters: [{ name: 'Mine <x>', snapshot: { query: '', sort: 'stars', capability: '', collection: '', decision: 'adopt', lang: '' } }],
      ...(s === 1 ? { librarySort: 'recent', mascotEnabled: false } : {}),
      onboardingSeen: true, milestoneTourSeen: true,
    },
  };
}

// v3's stats bar shows its own markup as text; turn it back into elements before comparing.
const STATS = `const h = document.querySelector('#stats'); if (h) h.innerHTML = h.innerHTML.replace(/&lt;/g, '<').replace(/&gt;/g, '>');`;
// v3 leaves the stats and decision counts stale after a delete or a decision.
const COUNTS = ['#stats', '#decision-filter'];
// v3 takes the k of ⌘K for "previous card".
const NO_FOCUS = `document.querySelectorAll('.jk-active').forEach(e => e.classList.remove('jk-active'))`;
// v3 links every repo to github.com, whatever its platform.
const LINKS = `for (const a of document.querySelectorAll('.cmp2-name')) { const p = { 'left-pad': 'https://www.npmjs.com/package/left-pad', numpy: 'https://pypi.org/project/numpy/', 'group/lab': 'https://gitlab.com/group/lab' }[a.getAttribute('href').slice(19)]; if (p) a.setAttribute('href', p); }`;
// v3's digest leaves language and license blank.
const DIGEST = t => t.replace(/("(?:language|license)": ).*/g, '$1null,').replace(/^([^,\n]*,(?:strong|solid|care|risky|unrated),\d*),[^,\n]*,[^,\n]*,/gm, '$1,,,')
  .replace(/https:\/\/(?:github\.com|www\.npmjs\.com\/package|pypi\.org\/project|gitlab\.com)\/(left-pad|numpy|group\/lab)\/?/g, 'link:$1');
// ⌘K, because v3's own palette button does nothing (see the check below)
const OPEN = `document.activeElement.blur(); key('k', document.body, { metaKey: true })`;
const palette = q => [`${OPEN}; await new Promise(r => setTimeout(r, 40)); type('#palette-input', ${JSON.stringify(q)}); await new Promise(r => setTimeout(r, 40)); $$('.pl-item').find(x => x.textContent.includes(${JSON.stringify(q)})).click()`, 120];
const github = 'const git = c => !["left-pad", "numpy", "group/lab"].includes(c.dataset.repo);';

export const PAGES = {
  ...smallPages,
  output: outputPage,
  library: {
    url: () => 'library.html',
    data: library,
    v3: [STATS, LINKS],
    scenes: [
      { name: 'sort and filter', steps: [
        ...['health', 'recent', 'stars', 'name', 'decided', 'delta', 'eval', 'fit'].map(v => `pick('#sort', '${v}')`),
        `pick('#lang-filter', $('#lang-filter').options[1].value)`, `pick('#lang-filter', '')`, `$('#caps [data-cap]')?.click()`, `$('#caps [data-cap]')?.click()`, `$('[data-toggle-caps]')?.click()`,
        `$('#grid .lc-tag')?.click()`, `$('#grid .lc-tag')?.click()`,
        ...['adopt', 'undecided', ''].map(d => `$('#decision-filter [data-dec="${d}"]').click()`),
        `$('[data-coll="c1"]').click()`, `$('[data-coll=""]').click()`,
      ] },
      { name: 'search', steps: [
        [`type('#search', 'Zed')`, 260], [`type('#search', 'a c')`, 260], [`type('#search', 'nothing like it')`, 260], [`$('#search').focus(); key('Escape')`, 60],
        [`$('#search').value = '? agents'; key('Enter', $('#search'))`, 120], `$('#nlf-clear').click()`, [`$('#search').value = '?'; key('Enter', $('#search'))`, 60],
        `$('#ask-input').value = 'which database'; $('#ask-btn').click()`, `$('.ask-dismiss').click()`, `$('#ask-input').value = 'fail please'; key('Enter', $('#ask-input'))`, `$('.ask-dismiss').click()`,
      ] },
      { name: 'cards', skip: COUNTS, steps: [
        `$$('#grid [data-act="pin"]')[2].click()`, `$$('#grid [data-act="pin"]')[0].click()`,
        `$('#grid [data-act="quick-ask"]').click()`, `$('.lc-quick-ask:not(.hidden) input').value = 'Why?'; key('Enter', $('.lc-quick-ask:not(.hidden) input'))`,
        `$$('#grid .lc-act[data-act="note"]')[3].click()`, `$('.lc-note-panel:not(.hidden) textarea').value = ' fresh <note> '; key('Enter', $('.lc-note-panel:not(.hidden) textarea'), { ctrlKey: true })`,
        `$$('#grid .lc-act[data-act="note"]')[3].click()`, `key('Escape', $('.lc-note-panel:not(.hidden) textarea'))`,
        [`card(1).dispatchEvent(new MouseEvent('mouseover', { bubbles: true }))`, 420], [`card(1).dispatchEvent(new MouseEvent('mouseout', { bubbles: true }))`, 160],
        `$$('#grid [data-act="source"]')[1].click()`, `$$('#grid .lc-act[data-act="rescan"]')[1].click()`, [`${github} $$('#grid .lib-card').filter(c => git(c) && c.querySelector('[data-act="copy-md"]')).forEach(c => c.querySelector('[data-act="copy-md"]').click())`, 60],
        `$('#grid .lc-stale')?.click()`, `card(0).click()`, `card(5).click()`,
        `$$('#grid [data-act="remove"]')[0].click()`, `$$('#grid [data-act="remove"]')[0].click()`,
      ] },
      { name: 'compare', steps: [
        `$$('#grid [data-act="compare"]')[0].click()`, `$$('#grid [data-act="compare"]')[3].click()`, `$('#cmp-ai').click()`, `$$('#grid [data-act="compare"]')[5].click()`, `$('#cmp-close').click()`,
      ] },
      { name: 'collections', steps: [
        `$$('#grid [data-act="boards"]')[1].click()`, `$('.boards-pop .bp-row').click()`, `key('Escape', document.body)`, `$('[data-coll-new]').click()`,
        `$('.coll-inline-input').value = 'New <one>'; key('Enter', $('.coll-inline-input'))`, `$('[data-coll-new]').click(); $('.coll-inline-input').value = 'vectors'; key('Enter', $('.coll-inline-input'))`,
        `$$('#grid [data-act="boards"]')[2].click()`, `$('.bp-new').click()`, `$('.coll-inline-input').value = 'With repo'; key('Enter', $('.coll-inline-input'))`,
        `$('[data-coll="c2"]').click()`, `$('[data-coll-del]').click()`, `$('[data-coll-del]').click()`,
      ] },
      { name: 'select', skip: COUNTS, steps: [
        `$('#select').click()`, `card(1).click()`, `card(2).querySelector('.lc-check').click()`, `$('#sel-all').click()`, `$('#sel-all').click()`, `card(0).click(); card(3).click()`,
        `pick('#sel-decide', 'hold')`, `$('#select').click()`, `card(0).click(); card(4).click()`, `$('#sel-stack').click()`, `$('#select').click()`, `key('Escape', document.body)`,
      ] },
      { name: 'keys', skip: COUNTS, steps: [
        `key('j', document.body)`, `key('j', document.body)`, `key('k', document.body)`, `key('c', document.body)`, `key('j', document.body); key('p', document.body)`,
        `key('j', document.body); key('e', document.body)`, `$$('.ep-star')[2].click()`, `$$('.ep-star')[2].click(); $$('.ep-star')[8].click()`, `$('.ep-note').value = 'ok'; $('.ep-save').click()`,
        `key('j', document.body); key('d', document.body)`, `key('t', document.body)`, `key('j', document.body); key('j', document.body); key('d', document.body)`, `$('.qdec-vee, .qdec-btn').click()`,
        `key('j', document.body); key('r', document.body)`, `key('Escape', document.body)`, `key('/', document.body)`,
      ] },
      { name: 'radar and palette', skip: COUNTS, v3: [NO_FOCUS], steps: [
        `$('#lib-btn-radar').click()`, `$('.radar-chip').click()`, `$('#lib-btn-radar').click()`, OPEN, `type('#palette-input', 'sort')`, `key('ArrowDown', $('#palette-input'))`, `key('Enter', $('#palette-input'))`, OPEN, `key('Escape', $('#palette-input'))`,
        palette('Sort: Stars'), palette('Tech Radar'), palette('List view'), palette('Unpin all'), palette('Show: Trial only'), palette('Show: All decisions'), palette('Quick wins'), palette('Mine <x>'),
        palette('Auto-decide'), palette('Open Settings'), palette('Delete saved filter'),
      ] },
      { name: 'other panels', steps: [
        [`$('#discover-btn').click()`, 120], [`$('#discover-input').value = 'rust async'; $('#discover-form').requestSubmit()`, 120], `$('.dc-open').click()`, [`$('#discover-input').value = 'broken'; $('#discover-form').requestSubmit()`, 120],
        `$('#discover-btn').click()`, `$('#density-toggle').click()`, `$('#density-toggle').click()`, `$('#drift-dismiss').click()`, [`$('#export').click()`, 100],
        `$('#clear').click()`,
      ] },
      { name: 'exports', skip: COUNTS, v3: [NO_FOCUS], files: DIGEST, steps: [
        `$('#digest-json').click()`, `$('#digest-csv').click()`, palette('Export visible'), palette('Decision Matrix (CSV)'), palette('Decision Matrix (Markdown)'), palette('Export Library (Markdown)'),
      ] },
      ...libraryScenes({ palette, COUNTS, NO_FOCUS }),
    ],
    fixed: [
      ...hostileLibrary,
      { name: 'Select all leaves filtered-out repos alone', steps: [`$('#decision-filter [data-dec="adopt"]').click()`, `$('#select').click()`, `$('#sel-all').click()`, `$('#decision-filter [data-dec=""]').click()`],
        see: `return [document.querySelector('#sel-count').textContent, [...document.querySelectorAll('.lib-card.is-selected')].map(c => c.dataset.repo)];`, want: ['1 selected', ['acme/api']] },
      { name: 'Auto-organize groups by language', steps: [[`$('#auto-organize').click()`, 150]],
        see: `return [/^Auto-organized: [1-9]/.test(document.querySelector('#status').textContent), document.querySelectorAll('[data-coll]').length > 3];`, want: [true, true] },
      { name: 'Stats bar buttons filter', steps: [`$('#stats [data-filter-dec="trial"]').click()`], see: `return [document.querySelector('#count').textContent, document.querySelector('#stats').textContent.includes('<')];`, want: ['1 of 12', false] },
      { name: 'Stale repos go to Batch Scan', steps: [`$('#refresh-stale').click()`], see: `return [__log.at(-1)[1].url, (await chrome.storage.session.get('repolens_batch_prefill')).repolens_batch_prefill.length > 0];`, want: ['ext:/batch.html', true] },
      { name: 'Counts follow a decision', steps: [`key('j', document.body); key('j', document.body); key('d', document.body)`, `key('h', document.body)`],
        see: `return [document.querySelector('.ls-triage-pct').textContent, document.querySelector('[data-dec="hold"] .coll-n').textContent];`, want: ['42% triaged', '2'] },
      { name: 'Copying with ⌘C is not a compare click', steps: [`key('j', document.body); key('c', document.body, { metaKey: true })`], see: `return document.querySelector('#compare-btn').className;`, want: 'lib-btn hidden' },
      { name: 'o opens the source', steps: [`key('j', document.body); key('o', document.body)`],
        see: `return __log.filter(e => e[0] === 'tab').map(e => e[1].url);`, want: ['https://github.com/vuejs/vue'] },
      { name: 'The score badge opens the panel', steps: [`$('#grid .lc-eval-badge').click()`], see: `return [!!document.querySelector('#rl-eval-panel'), __log.length];`, want: [true, 0] },
      { name: 'Typing in a card stays in the card', steps: [`$('#grid [data-act="quick-ask"]').click(); $('.lc-quick-ask:not(.hidden) input').click()`], see: `return __log.length;`, want: 0 },
      { name: 'The digest has languages, licenses and whole CSV cells', data: d => { d.stores.repos[0].payload.description = 'x'.repeat(199) + '""z'; }, steps: [`$('#digest-csv').click()`],
        see: `const t = await __files[0].text(); const row = t.split('\\n').find(l => l.startsWith('acme/api,')); return [row.split(',').slice(3, 5).join(), (row.match(/"/g) || []).length % 2];`, want: ['Zig,GPL-3.0', 0] },
      { name: 'Compact view is remembered', data: d => { d.local.libraryDensity = 'compact'; }, steps: [], see: `return document.querySelector('#grid').className;`, want: 'density-compact' },
      { name: 'Decisions from the Verdict tab have a date', data: d => { for (const x of d.stores.decisions) { x.payload.timestamp = x.payload.savedAt; delete x.payload.savedAt; } }, steps: [],
        see: `return document.querySelector('[data-repo="acme/api"] .lc-dec-when').textContent;`, want: ' · 2d ago' },
      { name: 'Comparing repos whose fit changed', steps: [`$('#select').click()`, `$('#sel-all').click()`, `$('#sel-compare').click()`],
        see: `return [document.querySelectorAll('.cmp2-table thead th a').length, !!document.querySelector('.cmp2-table .lc-fit-delta'), document.querySelector('.cmp2-name[href*="npmjs"]').getAttribute('href')];`, want: [12, true, 'https://www.npmjs.com/package/left-pad'] },
      { name: 'The ⌘K button opens the palette', steps: [`$('#open-palette').click()`], see: `return document.querySelector('#palette-overlay').className;`, want: 'visible' },
      { name: 'Ready-made filters show their banner', steps: [palette('Stale only')], see: `return document.querySelector('#nl-filter-banner').textContent.includes('Stale');`, want: true },
      { name: 'Bulk delete updates collections', steps: [`$('[data-coll="c1"]').click()`, `$('#select').click()`, `$('#sel-all').click()`, `$('#sel-del').click()`, [`$('#sel-del').click()`, 200]],
        see: `return [document.querySelector('#status').textContent, document.querySelector('[data-coll="c1"] .coll-n').textContent];`, want: ['Removed 2 repos.', '0'] },
      { name: 'Rubric criteria can be edited', steps: [`globalThis.__typed = 'Documentation, Speed'`, palette('Edit rubric')],
        see: `return (await chrome.storage.local.get('repolens_rubric')).repolens_rubric.map(c => c.id);`, want: ['docs', 'speed'] },
    ],
  },
};
