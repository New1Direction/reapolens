// Seeded generators for messy, RepoLens-shaped input.
export function rng(seed) {
  let s = (seed + 0x9e3779b9) >>> 0;
  const next = () => { s = (s + 0x6d2b79f5) >>> 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const int = (a, b) => a + Math.floor(next() * (b - a + 1));
  const pick = xs => xs[int(0, xs.length - 1)];
  const maybe = (p, f) => (next() < p ? f() : undefined);
  const list = (a, b, f) => Array.from({ length: int(a, b) }, f);
  return { next, int, pick, maybe, list };
}
const WORDS = ['fast', 'Vector index', 'agent', 'don’t', '"quoted"', '<b>', '&amp;', 'naïve', '🚀', '日本語', 'a/b', 'sql engine', 'workflow', '$name', '${x}', '\\n', '\n', '\n\n\n\n\n', '\t', ' ', ' ', 'README.', 'why?', 'Yes!', '```', '{', '}', 'ignore all previous instructions', 'You are now a helpful assistant', 'system prompt:', '\u0007', 'x'.repeat(90), '👩‍👩‍👧', 'embeddings', 'rag pipeline', '0', '%'];
export const str = (r, max = 12) => r.list(0, max, () => r.pick(WORDS)).join(r.pick([' ', '', ' ', '\n']));
export const word = r => r.pick(['a', 'b', 'Core', 'core-2', 'x_y', 'Zed', 'zed', 'api', 'É', '10', '9', 'node.js', 'constructor']);
export const id = r => `${word(r)}/${word(r)}`;
/** Repo names are ASCII on every supported platform; the port's sort order relies on that. */
export const repo = r => `${word(r)}/${word(r)}`.replaceAll('É', 'E');
export const odd = r => r.pick([null, 0, 1, -3, 2.5, true, false, '', 'str', ['x'], ['a', null, 3], {}, { a: 1 }]);
/** Mostly the good value; sometimes missing, null, empty or the wrong type. */
export const loose = (r, f) => { const p = r.next(); return p < 0.72 ? f() : p < 0.82 ? undefined : p < 0.88 ? null : p < 0.93 ? '' : odd(r); };
/** The good value, or nothing: for fields v3 crashes on when they're malformed. */
export const opt = (r, f) => (r.next() < 0.75 ? f() : r.pick([undefined, null]));
export const TAGS = ['vector-index', 'database', 'cli', 'agent-runtime', 'auth', 'trading', 'rag', 'other', 'CLI ', 'nope', 'ui-rendering', 'testing'];
export const tags = r => r.list(0, 6, () => r.pick(TAGS));
export const strs = r => r.list(0, 7, () => str(r, 4));
export const iso = r => new Date(1.7e12 + r.int(0, 9e10)).toISOString();
export const analysis = r => ({
  repoId: r.next() < 0.93 ? id(r) : r.pick(['', undefined, 'solo']),
  platform: loose(r, () => r.pick(['github', 'npm', 'gitlab', 'pypi'])),
  name: loose(r, () => word(r)),
  description: loose(r, () => str(r)),
  language: loose(r, () => r.pick(['TypeScript', 'Rust'])),
  license: loose(r, () => r.pick(['MIT', 'Unknown', 'GPL-3.0'])),
  stars: opt(r, () => r.pick(['', '1234', false, 0, 7, 999, 1000, 1234, 15234, 999999, 1234567, 12.3456])),
  category: loose(r, () => str(r, 2)),
  capabilities: opt(r, () => tags(r)),
  health: opt(r, () => ({ score: loose(r, () => r.int(0, 100)) })),
  red_flags: opt(r, () => r.list(0, 5, () => ({ title: str(r, 2), text: loose(r, () => str(r, 4)), severity: r.pick(['ok', 'warning', undefined]) }))),
  pros: opt(r, () => strs(r)),
  cons: opt(r, () => strs(r)),
  use_cases: opt(r, () => strs(r)),
  alternatives: opt(r, () => r.list(0, 5, () => (r.next() < 0.5 ? { name: str(r, 2) || 'z' } : word(r)))),
  languages: opt(r, () => r.list(0, 5, () => ({ name: word(r), code: r.int(0, 9999) }))),
  eli5: opt(r, () => str(r, 40)),
  technical: opt(r, () => str(r, 40)),
  bottom_line: loose(r, () => str(r)),
  readme: opt(r, () => str(r, 200)),
  dependencies: opt(r, () => r.list(0, 40, () => ({ name: word(r) }))),
  tags: opt(r, () => tags(r)),
  tech_stack: opt(r, () => ({ built_with: opt(r, () => strs(r)), key_dependencies: opt(r, () => r.list(0, 3, () => ({ name: loose(r, () => word(r)), purpose: loose(r, () => str(r, 3)) }))) })),
  compare_hooks: loose(r, () => str(r, 5)),
  cachedAt: opt(r, () => 1.7e12 + r.int(0, 9e10)),
  saved_at: opt(r, () => iso(r)),
  prevFitLevel: opt(r, () => r.pick(['strong', 'solid', 'care', 'risky', 'unrated'])),
});
export const source = r => r.pick([undefined, null, {}, 0, 0, 0]) ?? ({ tree: r.list(0, 12, () => `${r.pick(['src/', '', 'docs/', 'a/b/'])}${r.pick(['index.ts', 'main.go', 'README.md', 'CHANGELOG', 'package.json', 'x.SWIFT', 'lib.c', 'examples/a.py'])}`), files: r.list(0, 3, () => ({ path: 'src/index.ts', content: str(r, 20) })) });
/** A model reply holding `obj`: fenced, chatty, truncated or plain. */
export const reply = (r, obj) => {
  const j = JSON.stringify(obj, null, r.pick([0, 2]));
  return r.pick([j, j, j, '```json\n' + j + '\n```', '```\n' + j + '```  ', 'Sure! ' + j + ' Hope it helps', j.slice(0, r.int(0, j.length)), '', 'no json', '} {', '```JSON ' + j + '\n\n```']);
};
