// Fuzzes the MCP server's pure functions against the original JavaScript.
// usage: node mcp/tests/fuzz.mjs [name ...]     (V3_DIR: see extension/tests/parity/upstream.mjs; ROUNDS, SEED)
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { rng, str, word, id, odd, loose, opt, strs, analysis, reply } from '../../extension/tests/parity/gen.mjs';
import { unfenced } from '../../extension/tests/parity/intended.mjs';
import { UPSTREAM as V3 } from '../../extension/tests/parity/upstream.mjs';
import { call } from './.build/bridge.js';

const ROUNDS = Number(process.env.ROUNDS ?? 3000);
const SEED = Number(process.env.SEED ?? 1);
const only = process.argv.slice(2);
const STAMP = '12/23/2026, 5:04:11 PM';
Date.prototype.toLocaleString = () => STAMP;

const load = (f) => import(join(V3, 'mcp', f));
/** The original's private helpers, exported from a copy. */
async function opened(file, ...names) {
  const dir = fileURLToPath(new URL('.build/oracle/', import.meta.url));
  mkdirSync(dir, { recursive: true });
  let code = readFileSync(join(V3, 'mcp', file), 'utf8').replaceAll(`from './`, `from '${join(V3, 'mcp')}/`);
  for (const n of names) code = code.replace(new RegExp(`\\n(function|const) ${n}\\b`), `\nexport $1 ${n}`);
  writeFileSync(join(dir, file.replace('.js', '.mjs')), code);
  return import(join(dir, file.replace('.js', '.mjs')));
}

const [scan, dive, compare, goal, product, model, input, report] = await Promise.all([
  load('scan-repo.js'), load('deep-dive.js'), load('compare-repos.js'), load('evaluate-for-goal.js'),
  opened('analyze-product.js', 'cleanText', 'extractTitle'), load('model.js'), load('repo-input.js'), opened('report.js', 'slug'),
]);

const PLATFORMS = ['github', 'gitlab', 'npm', 'pypi'];
const scanned = (r) => ({ ...analysis(r), repoId: id(r), platform: r.pick(PLATFORMS), fit: { level: r.pick(['strong', 'risky']), label: str(r, 2), why: str(r, 3) } });
const scansOf = (r) => r.list(2, 5, () => scanned(r));
const named = (r, scans) => { const s = r.pick(scans); return r.next() < 0.85 ? `${s.platform}:${s.repoId}` : id(r); };
const comparison = (r, scans) => ({
  bottom_line: loose(r, () => str(r)),
  winner: opt(r, () => ({ repoId: loose(r, () => named(r, scans)), rationale: loose(r, () => str(r)) })),
  ranking: opt(r, () => r.list(0, 6, () => ({ repoId: loose(r, () => named(r, scans)), rank: loose(r, () => r.int(1, 5)), fit: loose(r, () => r.pick(['best', 'strong', 'risky'])), score: loose(r, () => r.int(-20, 130)), why: loose(r, () => str(r)) }))),
  matrix: opt(r, () => r.list(0, 10, () => ({ criterion: str(r, 2), winner: named(r, scans), notes: str(r), scores: opt(r, () => r.list(0, 3, () => ({ repoId: named(r, scans), score: r.pick([0, 1, 5, null, undefined, 'x']), note: str(r) }))) }))),
  choose_if: opt(r, () => r.list(0, 6, () => ({ repoId: loose(r, () => named(r, scans)), reasons: opt(r, () => strs(r)) }))),
  risks: opt(r, () => r.list(0, 12, () => ({ repoId: loose(r, () => named(r, scans)), risk: loose(r, () => str(r)), mitigation: loose(r, () => str(r)) }))),
  trial_plan: opt(r, () => ({ goal: loose(r, () => str(r)), steps: opt(r, () => strs(r)), decision_rule: loose(r, () => str(r)) })),
});
const goalReply = (r) => ({
  decision: loose(r, () => r.pick(['adopt', 'trial', 'hold', 'reject', 'Adopt'])), fit_score: loose(r, () => r.pick([0, 55, 101, -4, '70', 'high', 66.5])),
  confidence: loose(r, () => r.pick(['high', 'low'])), bottom_line: loose(r, () => str(r)), blockers: loose(r, () => r.list(0, 12, () => loose(r, () => str(r)))),
  integration_cost: loose(r, () => r.pick(['low', 'huge'])), replacement_cost: loose(r, () => 'medium'), dependency_risk: loose(r, () => 'high'),
  evidence: loose(r, () => r.list(0, 14, () => ({ claim: str(r), source: 'readme', verified: r.next() < 0.5 }))), trial_plan: loose(r, () => strs(r)),
});
const productReply = (r) => ({
  product_model: loose(r, () => str(r)), core_loop: loose(r, () => r.list(0, 15, () => loose(r, () => str(r)))), dependencies: loose(r, () => strs(r)), strengths: loose(r, () => strs(r)),
  critical_systems: loose(r, () => strs(r)), failure_modes: loose(r, () => strs(r)), claims: loose(r, () => r.list(0, 24, () => ({ claim: str(r), needs: ['code'], verification_status: r.pick(['verified', 'partial', undefined]) }))), verdict: loose(r, () => str(r)), confidence: loose(r, () => r.pick(['high', 'medium', 'sure'])),
});
const HTML = ['<script>', '</script>', '<SCRIPT src=x>', '</Script >', '<style>', '</style>', '<svg/>', '<svg>', '</svg>', '<noscript>', '</noscript>', '<b', '>', '<', '<>', '<p>', '</p>', '<title>', '</title>', '<title lang=en>', '<titlebar>', '&nbsp;', '&NBSP;', '&amp;lt;', '&amp;', '&lt;b&gt;', '&quot;', '&#39;', '&copy;', '<!-- a > b -->', '<a href="x>y">', '<scripty>', '\u00a0', '\ufeff', '\u2028', '\r\n'];
const page = (r) => r.list(0, 24, () => (r.next() < 0.6 ? r.pick(HTML) : str(r, 3))).join('');
const REPO_BITS = ['github', 'gitlab', 'npm', 'pypi', 'GitHub', ':', '/', '//', 'owner', 'name', '.git', '.GIT', '@scope', ' ', 'https://', 'http://', 'HTTPS://', 'github.com', 'gitlab.com', 'www.github.com', 'www.npmjs.com', 'npmjs.com', 'pypi.org', 'package', 'project', 'tree/main', '#readme', '?tab=readme', 'git@github.com:', 'git@gitlab.com:', '..', '%20', '\n', '-', 'é', 'a.b', '_x'];
const REPOS = ['facebook/react', 'npm:@scope/pkg', 'pypi:requests', 'https://github.com/o/r/tree/x', 'git@github.com:o/r.git', 'gitlab:group/sub/repo', 'https://www.npmjs.com/package/@a/b', 'https://pypi.org/project/x/', '  o/r  ', 'o/r.git', 'github.com/o/r', 'https://gitlab.com/g/s/r', 'npm:/x/', 'a', '', '/', 'a/b/c', 'https://example.com/a/b', null, undefined, 5, {}, ['a/b']];
const repoText = (r) => (r.next() < 0.4 ? r.pick(REPOS) : r.list(1, 7, () => r.pick(REPO_BITS)).join(''));
const part = (r, i) => ({ id: `n${i}`, label: opt(r, () => str(r, 2)), kind: opt(r, () => word(r)), layer: opt(r, () => word(r)), x: opt(r, () => r.pick([0, 12.5, -80, 900, 1200])), y: opt(r, () => r.pick([0, 33.25, -10, 700])), ref: opt(r, () => ({ purpose: opt(r, () => str(r)) })) });
const scene = (r) => { const nodes = r.list(0, 8, () => 0).map((_, i) => part(r, i)); return { repoId: opt(r, () => id(r)), title: opt(r, () => id(r)), nodes, edges: r.list(0, 10, () => ({ from: `n${r.int(0, 8)}`, to: `n${r.int(0, 8)}`, rel: opt(r, () => word(r)) })) }; };
const diveData = (r) => ({
  repoId: id(r), degraded: r.next() < 0.3, explanation: loose(r, () => str(r, 30)), gaps: loose(r, () => strs(r)), assumptions: opt(r, () => strs(r)),
  atoms: opt(r, () => r.list(0, 14, () => ({ id: word(r), name: opt(r, () => str(r, 2)), kind: opt(r, () => word(r)), purpose: opt(r, () => str(r)), files: opt(r, () => r.list(0, 5, () => `src/${word(r)}`)) }))),
  lineage: opt(r, () => ({ links: opt(r, () => r.list(0, 20, () => ({ from: word(r), to: word(r), relation: opt(r, () => word(r)), rel: opt(r, () => word(r)) }))) })),
  questions: opt(r, () => r.list(0, 4, () => ({ q: opt(r, () => str(r)), a: opt(r, () => str(r)) }))),
});
const reportOf = (r) => {
  const kind = r.pick(['scan_repo', 'deep_dive', 'blueprint_scene', 'compare_repos', 'other', undefined]);
  const scans = scansOf(r);
  const data = kind === 'deep_dive' ? diveData(r) : kind === 'blueprint_scene' ? scene(r)
    : kind === 'compare_repos' ? { ...comparison(r, scans), useCase: loose(r, () => str(r)), repos: opt(r, () => scans) }
    : { ...scanned(r), evidence: opt(r, () => r.list(0, 7, () => ({ claim: opt(r, () => str(r)), why: opt(r, () => str(r)) }))), risk_register: opt(r, () => r.list(0, 4, () => ({ risk: str(r), evidence: opt(r, () => str(r)), mitigation: str(r) }))), action_plan: opt(r, () => ({ steps: opt(r, () => r.list(0, 4, () => ({ time: opt(r, () => '5 min'), title: opt(r, () => str(r)), action: str(r), success: opt(r, () => str(r)) }))) })) };
  return { kind, title: opt(r, () => str(r, 3)), data };
};
const envOf = (r) => Object.fromEntries(['ANTHROPIC', 'OPENAI', 'OPENROUTER', 'GOOGLE'].flatMap((p) => [[`${p}_API_KEY`, r.pick([undefined, '', 'k', 'k'])], [`${p}_MODEL`, r.pick([undefined, '', 'm-1'])]]).concat([['REPOLENS_MCP_PROVIDER', r.pick([undefined, undefined, '', 'openai', ' Google ', 'ANTHROPIC', 'mistral'])]]).filter(([, v]) => v !== undefined));

/** What a model reply can hold: JSON has no `undefined`. */
const json = (v) => JSON.parse(JSON.stringify(v));

const cases = {
  parseRepoInput: [input.parseRepoInput, (r) => [repoText(r)]],
  buildScanResult: [scan.buildScanResult, (r) => [r.pick(PLATFORMS), json(analysis(r)), json(analysis(r))]],
  buildDeepDiveResult: [dive.buildDeepDiveResult, (r) => { const d = json(diveData(r)); return [id(r), d.atoms ?? [], d.lineage ?? { links: [] }, d, r.pick([null, undefined, { degraded: true }, {}])]; }],
  buildGoalPrompt: [goal.buildGoalPrompt, (r) => [scanned(r), str(r), strs(r)]],
  parseGoalResponse: [goal.parseGoalResponse, (r) => [reply(r, goalReply(r))]],
  validateCompareArgs: [compare.validateCompareArgs, (r) => [r.next() < 0.1 ? odd(r) || {} : { repos: loose(r, () => r.list(0, 7, () => loose(r, () => id(r)))), useCase: loose(r, () => str(r)) }]],
  buildComparePrompt: [compare.buildComparePrompt, (r) => [scansOf(r), r.pick(['', str(r)])]],
  parseComparisonResponse: [compare.parseComparisonResponse, (r) => { const s = scansOf(r); return [reply(r, comparison(r, s)), s, r.pick(['', str(r)])]; }],
  buildProductPrompt: [product.buildProductPrompt, (r) => [{ finalUrl: 'https://x.test/', title: str(r), text: str(r, 40) }, r.pick(['', str(r)])]],
  parseProductResponse: [product.parseProductResponse, (r) => [reply(r, productReply(r))]],
  pageText: [product.cleanText, (r) => [page(r)]],
  pageTitle: [product.extractTitle, (r) => [page(r), 'x.test']],
  pickModelProvider: [model.pickModelProvider, (r) => [envOf(r)]],
  buildReportHtml: [(a) => report.buildReportHtml(a), (r) => [reportOf(r)], [STAMP]],
  slug: [report.slug, (r) => [r.pick([id(r), str(r), `${id(r)}-vs-${id(r)}`, 'É/É', '', 'x'.repeat(100), 'a'.repeat(79) + '/b'])]],
};

/** What the Blood server changes on purpose (docs/FULL-PARITY.md, "Intentional differences"). */
const changed = {
  // A model can't verify a claim, so none is passed on as verified.
  parseGoalResponse: (want) => ({ ...want, evidence: want.evidence.map((e) => (e && typeof e === 'object' && 'verified' in e ? { ...e, verified: false } : e)) }),
  parseProductResponse: (want) => ({ ...want, claims: want.claims.map((e) => (e?.verification_status === 'verified' ? { ...e, verification_status: 'website_only' } : e)) }),
  // Only compared repos can win, be recommended or carry a risk. Leaving others out can make room for more.
  parseComparisonResponse: (want, got, [, scans]) => {
    const ids = new Set(scans.map((s) => `${s.platform}:${s.repoId}`));
    const only = (key, max) => {
      const kept = want[key].filter((x) => ids.has(x.repoId));
      const more = got[key].slice(kept.length);
      return more.every((x) => ids.has(x.repoId)) && got[key].length <= max ? [...kept, ...more] : kept;
    };
    const [top] = want.ranking;
    return { ...want, winner: ids.has(want.winner.repoId) ? want.winner : { repoId: top.repoId, rationale: String(top.why || '') }, choose_if: only('choose_if', scans.length), risks: only('risks', 10) };
  },
};

const whole = (v) => (typeof v === 'string' ? v.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '') : v);
const plain = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v), (_, x) => whole(x)));
const run = (f, a) => { try { return { value: plain(f(...structuredClone(a))) }; } catch (e) { return { threw: e }; } };
let bad = 0, done = 0, crashed = 0;
for (const [name, [theirs, make, extra = []]] of Object.entries(cases)) {
  if (only.length && !only.includes(name)) continue;
  let shown = 0, n = 0, wrong = 0;
  for (let i = 0; i < ROUNDS; i++) {
    const args = make(rng(SEED * 1e6 + i));
    const want = run(theirs, args);
    const got = run((...a) => (name.endsWith('Prompt') ? unfenced(call(name, ...a)) : call(name, ...a)), [...args, ...extra]);
    if (changed[name] && !want.threw && !got.threw) want.value = plain(changed[name](want.value, got.value, args));
    // The original crashes on some malformed replies; the port only has to stay on its feet.
    if (want.threw instanceof TypeError) { crashed++; if (/unreachable|memory/.test(got.threw?.message)) { wrong++; } continue; }
    n++;
    const same = want.threw ? got.threw && (want.threw instanceof SyntaxError || got.threw.message === want.threw.message) : !got.threw && isDeepStrictEqual(got.value, want.value);
    if (!same) {
      wrong++;
      if (shown++ < 3) {
        const [w, g] = [want, got].map((x) => (x.threw ? `threw ${x.threw.message}` : typeof x.value === 'string' ? x.value : JSON.stringify(x.value)));
        let k = 0; while (k < w?.length && w[k] === g?.[k]) k++;
        console.log(`✗ ${name}\n  args ${JSON.stringify(args).slice(0, 300)}\n  v3   ${JSON.stringify(w?.slice(Math.max(0, k - 70), k + 110))}\n  port ${JSON.stringify(g?.slice(Math.max(0, k - 70), k + 110))}`);
      }
    }
  }
  bad += wrong; done += n;
  console.log(`${wrong ? '✗' : '✓'} ${name}: ${n} compared, ${wrong} different`);
}
console.log(`${done} comparisons, ${bad} different, ${crashed} where the original crashes`);
process.exit(bad ? 1 : 0);
