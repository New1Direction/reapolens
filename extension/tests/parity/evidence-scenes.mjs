// The evidence check on the analysis page. The original has no such card, so these check the port alone.
const EVIL = '<img src=x onerror=alert(1)>';

/** A made-up internet. `left` is GitHub's remaining request budget; `repo` changes the repository's entry. */
const web = (left, repo = '{}') => `(u) => {
  if (/rate_limit/.test(u)) return { resources: { core: { remaining: ${left} } } };
  if (/osv/.test(u)) return { vulns: [] , ok: 1 };
  if (/contributors/.test(u)) return ['a', 'b', 'c'].map((login) => ({ login, type: 'User', contributions: 30 }));
  if (/commits/.test(u)) return ['a', 'b', 'c'].map((login) => ({ author: { login, type: 'User' }, commit: { author: { name: login, date: '2025-06-10T00:00:00Z' } } }));
  if (/releases/.test(u)) return [{ published_at: '2025-06-01T00:00:00Z' }];
  if (/HEAD.package.json/.test(u)) return { name: 'tool' };
  if (/registry.npmjs.org/.test(u)) return { version: '1.0.0', repository: 'github:acme/tool', homepage: 'https://github.com/acme/tool' };
  if (/readme/.test(u)) return 'word '.repeat(200);
  if (/repos.acme.tool$/.test(u)) return { full_name: 'acme/tool', stargazers_count: 9000, forks_count: 400, license: { spdx_id: 'MIT' }, archived: false, pushed_at: '2025-06-10T00:00:00Z', created_at: '2019-01-01T00:00:00Z', ...(${repo}) };
  return null;
}`;
const repo = (more = {}) => (d) => { Object.assign(d.session.k, { platform: 'github', repoId: 'acme/tool' }, more); };
const card = `const c = document.querySelector('#evidence-check'); const asked = __log.filter(e => e[0] === 'fetch').map(e => e[1]);`;

export const evidenceFixes = [
  { name: 'The evidence check judges the repo by itself', web: web(60), data: repo(), steps: [['', 500]],
    see: `${card} return [c.dataset.state, c.querySelector('.v-chip').textContent, c.nextElementSibling?.className.split(' ')[0], c.querySelectorAll('.ec-hazard').length, asked.filter(u => /api.github/.test(u)).length, !!(await chrome.storage.session.get('evidence_github:acme/tool'))['evidence_github:acme/tool'].prototype];`,
    want: ['done', 'Use it', 'v-action', 5, 6, true] },
  { name: 'It judges for a prototype on request, and keeps focus and open details', web: web(60, `{ archived: true }`), data: repo(),
    steps: [['', 500], `globalThis.__first = $('#evidence-check .v-chip').textContent; $('.ec-more').open = true; $('[data-mode="prototype"]').click()`],
    see: `${card} return [__first, c.querySelector('.v-chip').textContent, [...c.querySelectorAll('.ec-why li')].at(-1).textContent, c.querySelector('details').open, document.activeElement.dataset.mode, c.querySelector('[aria-pressed="true"]').textContent];`,
    want: ['Avoid', 'Use it', 'But: Archived: the owner has stopped maintaining it', true, 'prototype', 'Prototype'] },
  { name: 'It leaves a small GitHub budget to scans until asked', web: web(7), data: repo(),
    steps: [['', 300], `const c = $('#evidence-check'); globalThis.__was = [c.dataset.state, /7 are left/.test(c.textContent), __log.filter(e => e[0] === 'fetch').length]`, [`$('[data-check]').click()`, 500]],
    see: `${card} return [...__was, c.dataset.state];`, want: ['idle', true, 1, 'done'] },
  { name: 'It asks nothing for the demo repo until told to', web: web(60), data: repo({ repoId: 'honojs/hono', __demo__: true }), steps: [['', 300]],
    see: `${card} return [c.dataset.state, asked.length];`, want: ['idle', 0] },
  { name: 'It stays away from GitLab projects', web: web(60), data: repo({ platform: 'gitlab', repoId: 'g/p' }), steps: [['', 300]],
    see: `${card} return [c.innerHTML, asked.length];`, want: ['', 0] },
  { name: 'It shows a verdict when the scan failed', web: web(60), data: (d) => { d.session = { k: { loading: false, platform: 'github', repoId: 'acme/tool', error: 'No API key', errorKind: 'no-key' } }; }, steps: [['', 500]],
    see: `${card} return [c.parentElement.id, getComputedStyle(c).display, c.querySelector('.v-chip').textContent];`, want: ['error-state', 'block', 'Use it'] },
  { name: 'It shows a verdict while the model thinks', web: web(60), data: (d) => { d.session = { k: { loading: true, status: 'thinking', platform: 'github', repoId: 'acme/tool', provider: 'X', heartbeatAt: 9e15 } }; }, steps: [['', 700]],
    see: `${card} return [c.parentElement.id, getComputedStyle(c).display, c.querySelector('.v-chip').textContent];`, want: ['loading-state', 'block', 'Use it'] },
  { name: 'Hostile text from a repo or registry stays text', web: web(60, `{ license: { spdx_id: ${JSON.stringify(EVIL)} } }`).replace(`version: '1.0.0'`, `version: ${JSON.stringify(EVIL)}, deprecated: ${JSON.stringify(EVIL)}`), data: repo(), steps: [['', 500]],
    see: `${card} return [c.querySelectorAll('img').length, c.textContent.includes(${JSON.stringify(EVIL)})];`, want: [0, true] },
  { name: 'A second visit reuses the answer', web: web(60), data: repo(), steps: [['', 500], [`location.reload()`, 700]],
    see: `${card} return [c.dataset.state, asked.length];`, want: ['done', 0] },
];
