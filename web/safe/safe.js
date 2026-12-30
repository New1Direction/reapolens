const WORDS = { password: 'password', passwd: 'password', passwort: 'password', pwd: 'password', pass: 'password', passphrase: 'password', passcode: 'password', secret: 'secret', secrets: 'secret', token: 'token', jwt: 'token', apikey: 'key', signature: 'signature', sig: 'signature', credential: 'secret', credentials: 'secret', cookie: 'cookie', authorization: 'token', otp: 'password' };
const KEYS = new Set(['api', 'access', 'private', 'secret', 'account', 'encryption', 'signing', 'client', 'license', 'service', 'master', 'auth', 'ssh', 'deploy', 'role', 'anon', 'storage', 'shared', 'subscription']);
const HARMLESS_END = new Set(['count', 'counts', 'type', 'limit', 'limits', 'length', 'url', 'uri', 'name', 'field', 'label', 'expiry', 'expires', 'expiration', 'at', 'path', 'file', 'budget', 'usage', 'size', 'index', 'policy', 'required', 'enabled', 'endpoint', 'ttl', 'age', 'format', 'scope', 'scopes', 'provider', 'manager', 'hint', 'version', 'method', 'algorithm', 'start', 'end']);
const kindOf = (name, url) => {
  const w = name.replace(/%5B|%5D/gi, '_').replace(/([a-z0-9])([A-Z])/g, '$1_$2').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  if (!w.length || HARMLESS_END.has(w[w.length - 1])) return '';
  for (const x of w) if (Object.hasOwn(WORDS, x)) return WORDS[x];
  for (let i = 1; i < w.length; i++) if (w[i] === 'key' && KEYS.has(w[i - 1])) return 'key';
  if (url && w.length === 1 && ['key', 'code', 'auth', 'sid', 'session', 'state', 'ticket'].includes(w[0])) return w[0] === 'key' ? 'key' : 'token';
  return '';
};
const NOTHING = /^(?:null|none|nil|undefined|true|false|yes|no|string|str|bytes|number|int|integer|bool|boolean|any|unknown|object|required|optional|void|empty|\*+|x{3,}|\.{3,}|…|your[-_ ].*|<[^>]*>|\$\{[^}]*\}|\$[A-Za-z_]\w*|%\w+%|\{\{[^}]*\}\}|\[hidden [a-z]+\])?$/i;
const CODE = /^(?:process\.env|os\.environ|os\.getenv|import\.meta|(?:await|new|typeof|return)\b|\$[({]|[({[<|]|[A-Za-z_$][\w$.]*[([]|[A-Za-z_$][A-Za-z_$]*(?:\??\.[A-Za-z_$]+)+[;,)]*$|=)/;
const SHAPES = [
  [/\beyJ[\w-]{8,}\.[\w-]{8,}(?:\.[\w-]*)?/g, 'token'],
  [/\bAIza[\w-]{30,}/g, 'key'], [/\bya29\.[\w-]{20,}/g, 'token'], [/\b(?:sk|rk)_(?:live|test)_\w{10,}/g, 'key'], [/\bwhsec_[\w+/=]{16,}/g, 'key'],
  [/\b(?:ASIA|ABIA|ACCA)[0-9A-Z]{16}\b/g, 'key'], [/\bnpm_[A-Za-z0-9]{30,}/g, 'key'], [/\bpypi-[\w-]{40,}/g, 'key'], [/\bhf_[A-Za-z0-9]{20,}/g, 'key'], [/\bgsk_[A-Za-z0-9]{20,}/g, 'key'], [/\bxai-[A-Za-z0-9]{20,}/g, 'key'], [/\br8_[A-Za-z0-9]{20,}/g, 'key'],
  [/\bdop_v1_[a-f0-9]{30,}/g, 'key'], [/\bshp(?:at|ss|ca|pa)_[a-fA-F0-9]{20,}/g, 'key'], [/\bSG\.[\w-]{16,}\.[\w-]{16,}/g, 'key'], [/\bAGE-SECRET-KEY-1[0-9A-Z]{20,}/gi, 'key'], [/\b\d{8,10}:AA[\w-]{30,}/g, 'token'], [/\bxapp-[\w-]{20,}/g, 'token'],
  [/(\bhooks\.slack\.com\/(?:services|workflows|triggers)\/)[\w/-]+/g, 'token'], [/(\bdiscord(?:app)?\.com\/api\/(?:v\d+\/)?webhooks\/)[\w/-]+/g, 'token'],
];
const NOBODY = new Set(['shared', 'runner', 'ubuntu', 'you', 'user', 'users', 'username', 'name', 'yourname', 'root', 'admin', 'guest', 'public', 'default', 'vscode', 'node', 'app', 'home', 'code', 'src', 'dev', 'test', 'linuxbrew', 'claude', 'codex', 'git', 'staff', 'local', 'library', 'the', 'and', 'example', 'someone', 'xxx']);

// A long text in pieces that end where a line or a word does: the parts read some texts again from every word on.
const pieces = (t) => { const out = []; for (let i = 0; i < t.length; ) { let e = i + 6000; if (e < t.length) { const n = Math.max(t.lastIndexOf('\n', e), i), w = Math.max(t.lastIndexOf(' ', e), i); e = n > i ? n + 1 : w > i ? w + 1 : e; } out.push(t.slice(i, e)); i = e; } return out; };

export default (text, also, keys, paths) => {
  const raw = String(text ?? '').replace(/[\uE000-\uE002]/g, ''), kept = [];
  const put = (s) => '\uE000' + (kept.push(s) - 1) + '\uE001', hid = (what) => '[hidden ' + what + ']';
  // Whose folders these are. That name also stands alone in other places, such as a list of files.
  const names = new Set();
  for (const m of raw.matchAll(/(?:[\\/]|\b[A-Za-z]:\\{1,2})(?:Users|home)[\\/]{1,4}([A-Za-z0-9][\w.-]*)|-Users-([A-Za-z0-9]+)(?=-|\b)/g)) { const n = (m[1] ?? m[2]).replace(/\.+$/, ''); if (n.length > 2 && !NOBODY.has(n.toLowerCase())) names.add(n); }

  for (const m of raw.matchAll(/^[-dlbcps][rwxsStT-]{9}[@+]?[ \t]+\d+[ \t]+([A-Za-z][\w.-]*)[ \t]/gm)) if (m[1].length > 2 && !NOBODY.has(m[1].toLowerCase())) names.add(m[1]);

  // What was hidden before stays as it is. A line break that is written out (\n) ends a word too, or the key behind it would look like nghp_….
  let t = raw.replace(/\b[A-Za-z]:(?:(?:\\\\[^\\\s"'<>|*?]+)+|\\(?!\\)[^\s"'<>|*?]*)|\\[nrt]/g, (x) => x[0] === '\\' ? x + '\uE002' : x).replace(/\[hidden [a-z]+\]/g, put).replace(/-----BEGIN [A-Z ]{0,30}PRIVATE KEY(?: BLOCK)?-----(?:(?:(?!-----)[\w+/=:,.;()@<> \t\r\n\\\uE002-])*-----END [A-Z ]{0,30}PRIVATE KEY(?: BLOCK)?-----|(?:(?:\s|\\[rn]\uE002?)*[A-Za-z0-9+/=]{16,})*)/g, () => put(hid('key')));
  for (const [shape, what] of SHAPES) t = t.replace(shape, (all, ahead) => (typeof ahead === 'string' ? ahead : '') + put(hid(what)));
  // Logins in links: a password can have any sign in it, so it goes up to the last @.
  t = t.replace(/\b([a-z][a-z0-9+.-]{1,30}:\/\/)([^\s"'`<>/@:]{0,200}):([^\s"'`<>]{1,300})@(?=[\w[\uE000])/gi, (all, to, who, pass) => /^\d+(?:[/?#]|$)/.test(pass) && who.includes('.') ? all : to + put(hid('password')) + '@');
  t = t.replace(/\b(https?:\/\/)([^\s"'`<>/@:]{16,300})@/gi, (all, to) => to + put(hid('token')) + '@');
  t = t.replace(/([?&#;](?:amp;)?)([\w.%[\]-]{1,60})=([^&\s"'`<>#\\]+)/g, (all, sign, name, value) => { const k = kindOf(name, true); return k && !NOTHING.test(value) ? sign + put(name + '=' + hid(k)) : all; });
  // Headers. A cookie is a login for as long as it lasts.
  t = t.replace(/\b((?:set-)?cookie)((?:\\?["'])?\s*:\s*(?:\\?["'])?)([^\n"'\\]+)/gi, (all, name, sign, value) => value.includes('=') ? put(name + sign + hid('cookie')) : all);
  t = t.replace(/\b((?:proxy-)?authorization)((?:\\?["'])?\s*[:=]\s*(?:\\?["'])?)((?:[A-Za-z][\w-]*[ \t]+)?)([^\s"'\\,]+)/gi, (all, name, sign, way, value) => NOTHING.test(value) || CODE.test(value) ? put(name) + sign + way + value : put(name + sign + way + hid('token')));
  t = t.replace(/\b(bearer|basic)([ \t]+)([A-Za-z0-9._~+/=-]{8,})/gi, (all, way, gap, value) => /\d/.test(value) || /[a-z][A-Z]|=$/.test(value) ? way + gap + put(hid('token')) : all);
  // Lines of an .env file: everything up to the next space.
  t = t.replace(/^([ \t]*(?:export[ \t]+|set[ \t]+)?)([A-Za-z_]\w{0,80})=((?:(?!&[\w.%[\]-]{1,60}=)[^\s"'`])*(?!&[\w.%[\]-]{1,60}=)[^\s"'`\\])/gm, (all, ahead, name, value) => { const k = kindOf(name); return k && !NOTHING.test(value) && !CODE.test(value) ? ahead + put(name + '=' + hid(k)) : all; });
  // `password: …` in any of its spellings. What stands behind other names is looked through, too.
  const NAME = /(?<![\w.-])([A-Za-z_][\w.-]{0,80})(\\*["'`]?\s{0,20}(?::=|=>|[:=])\s{0,20})/g, VALUE = /(\\+")(?:(?!\1)[^\n])*\1|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'"\\\n])*'|`[^`"\n]*`|(?:(?!&[\w.%[\]-]{1,60}=)[^\s"'`\\])+/y;
  let out = '', at = 0;
  for (let m; (m = NAME.exec(t)); ) {
    const [all, name, sign] = m, k = kindOf(name);
    if (!k) { NAME.lastIndex = m.index + name.length; continue; }
    VALUE.lastIndex = m.index + all.length;
    const v = VALUE.exec(t);
    if (!v) continue;
    const value = v[0], q = /^(\\+"|["'`])/.exec(value)?.[1] ?? '', inner = q ? value.slice(q.length, -q.length) : value.replace(/[,;)\]}]+$/, ''), nothing = NOTHING.test(inner) || !q && CODE.test(value) || /^\d{1,5}$/.test(inner) && k !== 'password';
    out += t.slice(at, m.index) + (nothing ? put(name) + sign : put(name + sign + q + hid(k) + q));
    at = NAME.lastIndex = nothing ? m.index + all.length : m.index + all.length + (q ? value.length : inner.length);
  }
  t = out + t.slice(at);
  t = t.replace(/(^|\s)(--?)([a-z][\w-]{1,40})([ \t]+)("[^"\n]*"|'[^'\n]*'|[^\s"'\\-][^\s"'\\]*)/gi, (all, gap, dash, name, space, value) => { const k = kindOf(name); return k && !NOTHING.test(value) && !/^\$/.test(value) ? gap + put(dash + name + space + hid(k)) : all; });
  t = t.replace(/(\s(?:-u|--user)[ \t]+["']?)([^\s:"'\\]+):([^\s"'\\]+)/g, (all, ahead) => ahead + put(hid('password')));
  t = t.replace(/\b(password|passcode|passphrase|passwort|pin|token|secret|api key)([ \t]+(?:is|was|ist)[ \t]*:?[ \t]*["'`]?)([^\s"'`,\\]+)/gi, (all, name, is, value) => /\d|[^\w.!?]/.test(value) ? put(name + is + hid(kindOf(name) || 'key')) : all);
  t = t.replace(/(?<![\w.%+-])[A-Za-z0-9][\w.%+-]{0,64}@(?:[A-Za-z0-9-]{1,63}\.){1,8}([A-Za-z]{2,24})\b/g, (all, end) => /^(?:git|noreply|no-reply)@/i.test(all) ? put(all) : /^(?:png|jpe?g|gif|svg|webp|js|ts|css)$/i.test(end) ? all : put(hid('email')));

  t = pieces(t).map(keys).join('').replace(/\[redacted-credential\]/g, hid('password')).replace(/\[redacted(?:-secret)?\]/g, hid('key'));
  // To the part that shortens folders, a written line break would look like one more folder.
  t = pieces(t.replace(/(\\+)([nrt])\uE002/g, (all, b, c) => ' \uE002' + b.length + c + ' ')).map(paths).join('').replace(/ \uE002(\d+)([nrt]) /g, (all, n, c) => '\\'.repeat(+n) + c + '\uE002');
  for (let i = 0; i < 6 && t.includes('\uE000'); i++) t = t.replace(/\uE000(\d+)\uE001/g, (all, n) => kept[+n] ?? '');
  t = t.replace(/\uE002/g, '');
  const own = [...names, ...(Array.isArray(also) ? also : String(also ?? '').split(/[,\n]/)).map((x) => String(x).trim()).filter((x) => x.length > 1)].sort((a, b) => b.length - a.length);
  if (!own.length) return t;
  const any = new RegExp('(?:(?<![\\p{L}\\p{N}])|(?<=\\\\[nrt]))(?:' + own.map((x) => x.replace(/[.*+?^${}()|[\]\\/-]/g, '\\$&')).join('|') + ')(?![\\p{L}\\p{N}])', 'giu');
  return t.split(/(\[hidden [a-z]+\])/).map((x, i) => i % 2 ? x : x.replace(any, hid('name'))).join('');
};
