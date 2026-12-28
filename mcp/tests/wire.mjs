// Runs the original MCP server and the Blood one side by side with the same pretend internet and
// compares every answer, every question to the model and every report.
// usage: node mcp/tests/wire.mjs     (MCP_ORACLE: see extension/tests/parity/upstream.mjs; ROUNDS, SEED)
import { mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { rng, str, word, strs, analysis, reply as messy, odd } from '../../extension/tests/parity/gen.mjs';
import { unfenced } from '../../extension/tests/parity/intended.mjs';
import { UPSTREAM } from '../../extension/tests/parity/upstream.mjs';
import { SERVER, client, relay } from './rig.mjs';

const ORACLE = join(UPSTREAM, 'mcp');
const PRELOAD = fileURLToPath(new URL('original.mjs', import.meta.url));
const ROUNDS = Number(process.env.ROUNDS ?? 400);
const SEED = Number(process.env.SEED ?? 1);
const LANES = Number(process.env.LANES ?? 4);

const json = (v, status = 200) => ({ status, text: async () => JSON.stringify(v) });
const text = (t, status = 200, type = 'application/json') => ({ status, text: async () => t, headers: new Headers({ 'content-type': type }) });
const b64 = (t) => Buffer.from(t).toString('base64').replace(/(.{60})/g, '$1\n');
/** The original decodes GitHub files byte by byte, which garbles anything but ASCII; server.test.js covers the rest. */
const plainText = (t) => t.replace(/[^\x00-\x7f]/g, '*');
/** A model's reply: usually sound, sometimes fenced, chatty, cut off or empty. */
const reply = (r, v) => (r.next() < 0.85 ? r.pick([JSON.stringify(v), JSON.stringify(v, null, 2), '```json\n' + JSON.stringify(v) + '\n```']) : messy(r, v));
const ascii = (r) => word(r).replaceAll('É', 'E');

/** One made-up internet: the same address always gives the same answer. */
function world(seed, tool) {
  const r = rng(seed);
  const broken = r.next();
  const repoAnswer = () => ({
    full_name: 'o/r', description: r.pick([null, str(r)]), stargazers_count: r.pick([0, 12, 15234, null]), forks_count: r.int(0, 50), language: r.pick(['Rust', null]),
    license: r.pick([null, { spdx_id: 'MIT' }, { spdx_id: 'NOASSERTION' }]), default_branch: r.pick(['main', 'dev/next', undefined]), topics: r.pick([undefined, ['cli', 'fast']]),
    archived: r.next() < 0.1, pushed_at: '2026-12-01T00:00:00Z', created_at: '2020-01-01T00:00:00Z', open_issues_count: r.int(0, 9), star_count: 5, last_activity_at: '2026-11-01T00:00:00Z', path_with_namespace: 'g/s', homepage: r.pick([null, '', 'https://x.test']),
  });
  const metas = r.list(6, 6, repoAnswer);
  const readme = plainText(str(r, 60));
  const files = r.list(0, 14, () => `${r.pick(['src/', '', 'lib/a b/', 'docs/'])}${r.pick(['index.ts', 'main.rs', 'README.md', 'package.json', 'server.py', 'Cargo.toml', 'x.min.js', 'été.go'])}`);
  const status = broken < 0.08 ? r.pick([404, 403, 500, 429]) : 200;
  const treeStatus = r.next() < 0.1 ? 404 : 200;
  const badJson = r.next() < 0.04;
  const noReadme = r.next() < 0.2;
  const declined = seed % 23 === 0;
  const modelStatus = r.next() < 0.06 ? r.pick([500, 401, 529]) : 200;
  const parts = r.list(0, 6, () => 0).map((_, i) => ({ id: `p${i}`, name: str(r, 2) || 'n', kind: r.pick(['module', 'config', 'data', 'odd']), purpose: str(r), files: ['src/index.ts'], layer: r.pick(['ui', 'core', undefined]) }));
  const scan = reply(r, analysis(r));
  const scans = r.list(6, 6, () => reply(r, analysis(r)));
  const atoms = reply(r, { atoms: r.next() < 0.9 ? parts : odd(r) });
  const lineage = reply(r, { links: r.list(0, 8, () => ({ from: `p${r.int(0, 6)}`, to: `p${r.int(0, 6)}`, relation: str(r, 2), rel: word(r) })), roots: ['p0'], leaves: ['p1'] });
  const feynman = reply(r, { explanation: r.pick(['', str(r, 30)]), gaps: strs(r), assumptions: strs(r), questions: r.list(0, 4, () => ({ q: str(r), a: str(r) })), confidence: r.list(0, 4, () => ({ claim: str(r), level: r.pick(['high', 'odd']), note: str(r) })) });
  const verdict = reply(r, { decision: r.pick(['adopt', 'nope']), fit_score: r.int(-10, 120), confidence: 'high', bottom_line: str(r), blockers: strs(r), evidence: [{ claim: str(r), source: 'readme', verified: true }], trial_plan: strs(r) });
  const versus = reply(r, { bottom_line: str(r), winner: { repoId: 'github:o/r1', rationale: str(r) }, ranking: r.list(0, 4, (_, i) => ({ repoId: `github:o/r${i}`, rank: 4 - i, score: r.int(0, 100), why: str(r) })), matrix: [], choose_if: [], risks: [] });
  const product = reply(r, { product_model: str(r), core_loop: strs(r), claims: [{ claim: str(r) }], verdict: str(r), confidence: 'medium' });
  const html = `<html><title>${str(r, 3)}</title><script>x()</script><body><h1>${str(r)}</h1>${str(r, 40)}</body>`;
  const kind = r.pick(['text/html; charset=utf-8', 'text/html', 'text/html', 'text/plain', 'text/html', 'application/pdf', '']);
  const hop = r.pick([null, null, '/next', 'https://b.example/x', 'http://127.0.0.1/x', 'https://in.private.test/', 'ftp://x.example/']);

  return (url, init) => {
    const u = new URL(url);
    if (init.method === 'POST' && !u.host.includes('osv')) {
      const body = JSON.parse(init.body);
      const p = body.messages?.[0].content ?? body.contents[0].parts[0].text;
      if (modelStatus !== 200) return text(`{"error":"overloaded ${'x'.repeat(400)}"}`, modelStatus);
      const say = p.includes('RepoLens scan summaries') ? versus : p.includes('should adopt a repository for a specific goal') ? verdict : p.includes('deployed software product') ? product
        : p.includes('"atoms"') && !p.includes('"links"') ? atoms : p.includes('"links"') && !p.includes('"explanation"') ? lineage : p.includes('"explanation"') ? feynman
        : tool === 'compare_repos' ? scans[Number(/o\/r(\d)/.exec(p)?.[1] ?? 0)] : scan;
      if (body.contents) return json({ candidates: [{ content: { parts: [{ text: say.slice(0, 5) }, { text: say.slice(5) }] } }] });
      if (u.host.includes('anthropic')) return json(declined ? { content: [], stop_reason: 'refusal', stop_details: { category: 'cyber' } } : { content: [{ type: 'thinking', thinking: '', signature: 's' }, { type: 'text', text: say }], stop_reason: 'end_turn' });
      return json({ choices: [{ message: { content: say } }] });
    }
    if (u.host.includes('osv')) return json({});
    const at = u.pathname;
    if (u.host === 'api.github.com') {
      if (/^\/repos\/[^/]+\/[^/]+$/.test(at)) return badJson ? text('{"oops"') : json(metas[Number(/r(\d)$/.exec(at)?.[1] ?? 0)], status);
      if (at.endsWith('/readme')) return noReadme ? json({}, 404) : json({ encoding: 'base64', content: b64(readme) });
      if (at.endsWith('/languages')) return json({ Rust: 900, C: 100 });
      if (at.includes('/git/trees/')) return json({ tree: files.map((path) => ({ path, type: 'blob', size: 10 })).concat({ path: 'src', type: 'tree' }) }, treeStatus);
      if (at.includes('/contents/')) return at.includes('min.js') ? json({}, 404) : json({ encoding: 'base64', content: b64(`file ${plainText(decodeURIComponent(at))} ${readme}`.repeat(40)) });
      return json([], 200);
    }
    if (u.host === 'gitlab.com') return at.endsWith('/raw') ? text(readme, noReadme ? 404 : 200, 'text/plain') : at.endsWith('/languages') ? json({ Go: 61.5, C: 38.5 }) : json(metas[0], status);
    if (u.host === 'registry.npmjs.org') {
      const one = { name: 'p', version: '1.2.3', description: metas[0].description ?? undefined, license: 'MIT', dependencies: { a: '1', b: '2' }, keywords: ['k'], ...(metas[1].archived ? { deprecated: 'old' } : {}) };
      return at.endsWith('/latest') ? json(one) : json({ description: 'npm thing', readme, 'dist-tags': { latest: '1.2.3' }, versions: { '1.2.3': one, '1.0.0': {} } }, status);
    }
    if (u.host === 'pypi.org') return json({ info: { name: 'p', summary: metas[0].description, version: '2.0', license: r.pick(['MIT', '']), description: readme, requires_dist: ['a', 'b>1'], keywords: 'x,y', classifiers: ['License :: OSI Approved :: MIT License'] }, releases: {} }, status);
    if (u.host.endsWith('example') || u.host.endsWith('.test')) {
      if (hop && at === '/start') return { status: 302, headers: new Headers({ location: hop }) };
      return text(html, status, kind);
    }
    return json({}, 404);
  };
}

function request(seed) {
  const r = rng(seed ^ 0x5eed);
  const repo = r.next() < 0.06 ? r.pick(['nonsense', undefined, '', 'https://example.com/a']) : r.pick([`o/${ascii(r)}`, `o/${ascii(r)}`, 'https://github.com/o/r', 'npm:left-pad', 'npm:@scope/pkg', 'pypi:requests', 'gitlab:g/s', 'gitlab:g/s/t']);
  const tool = r.pick(['scan_repo', 'scan_repo', 'blueprint_scene', 'deep_dive', 'compare_repos', 'evaluate_for_goal', 'analyze_product']);
  const args = tool === 'compare_repos' ? { repos: r.next() < 0.15 ? r.pick([['o/r0'], [], undefined, ['o/r'], ['o/r0', 'nope']]) : r.pick([['o/r0', 'o/r1'], ['o/r0', 'o/r1', 'o/r2'], ['github:o/r1', ' o/r0 ']]), useCase: r.pick([undefined, str(r), 'speed']) }
    : tool === 'evaluate_for_goal' ? { repo, goal: r.pick(['ship it', 'ship it', str(r)]), constraints: r.pick([undefined, strs(r), ['x']]) }
    : tool === 'analyze_product' ? { url: r.next() < 0.6 ? r.pick(['https://shop.example/start', 'http://shop.example', 'https://shop.example/a?b=c#d']) : r.pick(['https://shop.example/start', 'http://shop.example/start', 'https://shop.example', 'http://10.0.0.1/', 'http://localhost/', 'https://u:p@shop.example/', 'ftp://shop.example/', 'junk', undefined, 'https://in.private.test/', 'http://[::1]/', 'http://169.254.169.254/latest', 'http://2130706433/', 'https://shop.example/start?q=a b']), goal: r.pick([undefined, 'trust it?']) }
    : { repo };
  const provider = r.pick([{ ANTHROPIC_API_KEY: 'k1' }, { ANTHROPIC_API_KEY: 'k1' }, { OPENAI_API_KEY: 'k2' }, { OPENROUTER_API_KEY: 'k3', OPENROUTER_MODEL: 'm/x' }, { GOOGLE_API_KEY: 'k4' }, { ANTHROPIC_API_KEY: 'k1', ANTHROPIC_MODEL: 'm' }, { OPENAI_API_KEY: 'k2' }, { REPOLENS_MCP_PROVIDER: ' Google ', ANTHROPIC_API_KEY: 'k1', GOOGLE_API_KEY: 'k4' }, r.pick([{ REPOLENS_MCP_PROVIDER: 'openai', ANTHROPIC_API_KEY: 'k1' }, { REPOLENS_MCP_PROVIDER: 'hal', ANTHROPIC_API_KEY: 'k1' }])]);
  return { tool, args: { ...args, report: r.next() < 0.5, openReport: false }, provider };
}

const EXTRA = 'evidence_verdict';
/** Drops the evidence verdict, the one intended addition. */
const bare = (v) => (Array.isArray(v) ? v.map(bare) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).filter(([k]) => k !== EXTRA).map(([k, x]) => [k, bare(x)])) : v);
const untimed = (s) => s.replace(/"(generatedAt|createdAt|updatedAt)":"[^"]*"/g, '"$1":"T"');
const whole = (s) => s.replace(/[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]|\ufffd/g, '');
/** A prompt without the evidence that only the Blood server adds to the scans it quotes. */
function barePrompt(p) {
  p = unfenced(p);
  for (const [from, to] of [['RepoLens base scan evidence:\n', '\n\nTreat the base'], ['RepoLens scan summaries:\n', '\n\nReturn ONLY']]) {
    const a = p.indexOf(from), b = p.indexOf(to, a);
    if (a >= 0 && b > a) p = p.slice(0, a) + JSON.stringify(bare(JSON.parse(p.slice(a + from.length, b))), null, 2) + p.slice(b);
  }
  return whole(p);
}
const asked = (seen) => seen.filter((q) => q.method === 'POST' && !q.url.includes('osv')).map((q) => {
  const b = JSON.parse(q.body);
  const m = b.messages?.[0].content ?? b.contents[0].parts[0].text;
  return JSON.stringify({ url: q.url.replace(/\?key=.*/, ''), model: b.model, max: b.max_tokens, newMax: b.max_completion_tokens, effort: b.output_config, fallbacks: b.fallbacks, prompt: barePrompt(m) });
}).sort();
/** A report without its time, its evidence section and its raw JSON (compared as the answer itself). */
const page = (h) => whole(h).replace(/MCP local report · [^<]*/, '').replace(/<section class="card"><h2>Evidence check<\/h2>[\s\S]*?<\/section>(?=<details)/, '').replace(/<details class="card">[\s\S]*<\/details>/, '');

/** Everything one server did with one request. */
async function play(which, { tool, args, provider }, seed) {
  const net = await relay(world(seed, tool));
  const dir = mkdtempSync(join(tmpdir(), 'rl-wire-'));
  const env = { PATH: process.env.PATH, HOME: process.env.HOME, RELAY_URL: net.url, REPOLENS_MCP_OPEN_REPORT: '0', REPOLEN_NO_JEV: '1', REPOLENS_MCP_REPORT_DIR: dir, ...provider };
  const c = which === 'port' ? client(SERVER, ['mcp'], env) : client(process.execPath, ['--import', PRELOAD, join(ORACLE, 'server.js')], env);
  try {
    await c.hello();
    const res = await c.call(tool, args);
    const data = res?.structuredContent;
    const file = readdirSync(dir)[0];
    if (data?.report) data.report = { ...data.report, path: data.report.path.replace(/\d{13}/, 'T').replace(dir, ''), url: data.report.url.replace(/\d{13}/, 'T').replace(dir, '') };
    // The Blood server puts what the evidence says first, and marks no claim of a model as verified.
    const say = res.content[0].text.replace(/file:\S+/, 'FILE').replace(which === 'port' ? /^(Evidence check: .*\n)+\n/ : /$^/, '');
    if (tool === 'evaluate_for_goal') for (const e of data?.evidence ?? []) if (e && 'verified' in e) e.verified = which === 'port' ? e.verified : false;
    return { error: !!res.isError, say: whole(say), data: JSON.parse(untimed(whole(JSON.stringify(bare(data) ?? null)))), asked: asked(net.seen), page: file ? page(readFileSync(join(dir, file), 'utf8')) : null, verdict: data?.[EXTRA] ?? data?.repos?.[0]?.[EXTRA] };
  } finally {
    await c.end();
    net.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The original's messages for broken input quote V8's JSON parser and undici; compare their kind. A single word instead of a
 * repo gets another answer on purpose: it may be a package. Without any key the servers aren't alike at all, also on purpose
 * (server.test.js), so every request here has one.
 */
const kindOf = (s) => /Could not parse repo "[^"/ :]+"|could be a package or a project/.test(s) ? `${s.split(' failed: ')[0]} failed: <no repo>` : (/(JSON|token|property name|Expected|Unterminated|Bad control|Bad escaped|end of data|after)/.test(s) && / failed: /.test(s) ? `${s.split(' failed: ')[0]} failed: <bad JSON>` : s.replace(/ \(GitHub's hourly limit[^)]*\)/, ''));

let bad = 0, errors = 0;
const tally = {};
const shown = {};
async function lane(n) {
  for (let i = n; i < ROUNDS; i += LANES) {
    const seed = SEED * 1e6 + i;
    const req = request(seed);
    const [want, got] = await Promise.all([play('original', req, seed), play('port', req, seed)]);
    const t = (tally[req.tool] ??= { ok: 0, failed: 0 });
    want.error ? (t.failed++, errors++) : t.ok++;
    const pageKnown = ['evaluate_for_goal', 'analyze_product'].includes(req.tool);
    const diffs = [];
    if (want.error !== got.error || kindOf(want.say) !== kindOf(got.say)) diffs.push(['text', want.say, got.say]);
    // When one of several parallel scans fails, how far the others got is a matter of luck.
    const raced = want.error && req.tool === 'compare_repos';
    for (const k of ['data', ...(raced ? [] : ['asked']), ...(pageKnown ? [] : ['page'])]) if (!isDeepStrictEqual(want[k], got[k])) diffs.push([k, JSON.stringify(want[k]), JSON.stringify(got[k])]);
    if (!got.error && req.tool !== 'blueprint_scene' && req.tool !== 'deep_dive' && req.tool !== 'analyze_product' && !got.verdict?.call) diffs.push(['verdict', 'present', 'missing']);
    if (diffs.length) {
      bad++;
      if ((shown[req.tool] = (shown[req.tool] ?? 0) + 1) <= 2) for (const [k, w = '', g = ''] of diffs) {
        let x = 0; while (x < w.length && w[x] === g[x]) x++;
        console.log(`✗ seed ${i} ${req.tool} ${JSON.stringify(req.args).slice(0, 160)} ${k}\n  original ${w.slice(Math.max(0, x - 80), x + 140)}\n  port     ${g.slice(Math.max(0, x - 80), x + 140)}`);
      }
    }
  }
}
await Promise.all(Array.from({ length: LANES }, (_, n) => lane(n)));
console.log(Object.entries(tally).map(([k, t]) => `  ${k}: ${t.ok} answered, ${t.failed} refused or failed`).join('\n'));
console.log(`${bad ? '✗' : '✓'} ${ROUNDS} requests to both servers, ${errors} of them failures, ${bad} different`);
process.exit(bad ? 1 : 0);
