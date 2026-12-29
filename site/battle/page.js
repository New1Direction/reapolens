// The website's side of the repo battle. battle.js is the page out of the app, as it is; this gives it what the app would give it:
// two repos and what happened between them. The numbers are read by the visitor's own browser, straight from GitHub and npm, and
// the rules are the app's own, written in Blood and compiled to rules.wasm.
(() => {
  const el = (q) => document.querySelector(q);
  const first = JSON.parse(el('#first').textContent);
  const root = new URL(location.pathname.endsWith('/' + first.at + '/') ? '../' : './', location.href.split(/[?#]/)[0]);
  const COLORS = ['#338ced', '#e76624'];
  const told = [];
  const pair = (b, left, right, at) => ({ theme: { dark: true }, at, mark: 'new1direction.github.io/reapolens/battle', battles: [b], repos: [{ name: b.left, say: left, color: COLORS[0] }, { name: b.right, say: right, color: COLORS[1] }] });
  // A link like battle/?koajs/koa&expressjs/express. What other sites hang on to a link is no repo and falls through.
  const asked = location.search.slice(1).split('&').map((x) => { try { return decodeURIComponent(x); } catch { return ''; } }).filter((x) => /^[\w-]+\/[\w.-]+$/.test(x)).slice(0, 2);
  let data = asked.length === 2 ? { theme: { dark: true }, repos: [], battles: [] } : pair(first.battle, first.left, first.right, first.read);

  window.reapo = {
    get data() { return data; }, kept: null, keep() {}, say() {}, open() {}, plugin: () => Promise.reject(new Error('only in the app')),
    on(f) { told.push(f); f(data); },
    async picture(x, name) {
      const url = typeof x === 'string' ? x : x.toDataURL('image/png'), file = name.replace(/[^\w. -]/g, '') + '.png';
      if (matchMedia('(pointer: coarse)').matches && navigator.canShare) {
        const f = new File([await (await fetch(url)).blob()], file, { type: 'image/png' });
        if (navigator.canShare({ files: [f] })) return navigator.share({ files: [f] }).catch(() => {});
      }
      const a = document.createElement('a'); a.href = url; a.download = file; a.click();
    },
  };

  // ---- The rules ----

  let core = null;
  const rules = async (name, ...args) => {
    core ??= (async () => {
      let out = null;
      const env = { rl_host_result: (p, n) => { out = new TextDecoder().decode(new Uint8Array(ex.memory.buffer, p >>> 0, n >>> 0)); } };
      const got = await fetch(new URL('rules.wasm', root));
      if (!got.ok) throw new Error('The rules did not load. Try again.');
      const ex = (await WebAssembly.instantiate(await got.arrayBuffer(), { env })).instance.exports;
      ex.__wasm_call_ctors?.();
      const put = (text) => { const b = new TextEncoder().encode(text), n = Math.max(1, b.length), p = ex.blood_alloc(n, 16) >>> 0; new Uint8Array(ex.memory.buffer).set(b, p); return [p, b.length, n]; };
      return (what, list) => {
        const [np, nl, na] = put(what), [ip, il, ia] = put(JSON.stringify(list, (_, v) => (typeof v === 'string' && v.toWellFormed ? v.toWellFormed() : v)));
        out = null;
        const code = ex.rl_call(np, nl, ip, il);
        ex.blood_free(np, na); ex.blood_free(ip, ia);
        if (code) throw new Error('The rules could not read that (' + code + ').');
        return JSON.parse(out);
      };
    })();
    core.catch(() => { core = null; });
    return (await core)(name, args);
  };

  // ---- The numbers ----

  let shelf = null;
  const saved = () => (shelf ??= fetch(new URL('repos.json', root)).then((r) => r.json()).catch(() => ({ names: {}, tracks: [], read: 0 })));
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const now = () => Math.floor(Date.now() / 1000);
  class Oops extends Error {}
  const LIMIT = 'GitHub only answers so many questions an hour, and yours are used up. The fights below always work.';

  /** The text of an answer, or null when it goes on and on: some projects have 40 MB of releases. */
  async function some(r) {
    const from = r.body.getReader(), dec = new TextDecoder();
    let text = '', n = 0;
    for (;;) {
      const { done, value } = await from.read();
      if (done) return text + dec.decode();
      n += value.length;
      if (n > 9e6) { from.cancel(); return null; }
      text += dec.decode(value, { stream: true });
    }
  }

  /** An answer, or null when there is none. `must`: then it says why. */
  async function get(url, must) {
    for (let n = 0; ; n++) {
      let r;
      try { r = await fetch(url, { credentials: 'omit' }); } catch { if (must) throw new Oops('GitHub could not be reached. Are you online?'); return null; }
      // GitHub counts some things only once somebody asks.
      if (r.status === 202 && n < 3) { await new Promise((y) => setTimeout(y, 1200)); continue; }
      if (r.status === 403 || r.status === 429) { if (must || url.includes('api.github.com')) throw new Oops(LIMIT); return null; }
      if (r.status !== 200) { if (must) throw new Oops(must); return null; }
      const text = await some(r);
      return url.includes('raw.githubusercontent.com') || text === null ? text : JSON.parse(text);
    }
  }

  /** What somebody typed as owner/name: a link, a slug or just a name. */
  async function meant(typed) {
    const text = typed.trim();
    if (!text) throw new Oops('Type two repos, like react and vue.');
    const { names, tracks } = await saved();
    const own = Object.keys(names).find((k) => same(k, text));
    if (own) return names[own];
    if (text.includes('/')) { const slug = await rules('meant', text); if (!slug) throw new Oops('"' + text.slice(0, 60) + '" is no repo on GitHub. Write owner/name.'); return slug; }
    const short = tracks.find((t) => same(t.repo.split('/')[1], text));
    if (short) return short.repo;
    const found = await get('https://api.github.com/search/repositories?per_page=10&sort=stars&q=' + encodeURIComponent(text + ' in:name'), 'GitHub found nothing called "' + text.slice(0, 60) + '".');
    const hit = found.items.find((r) => same(r.name, text)) ?? found.items[0];
    if (!hit) throw new Oops('GitHub found nothing called "' + text.slice(0, 60) + '". Write owner/name.');
    return hit.full_name;
  }

  async function track(slug) {
    const { tracks } = await saved(), old = tracks.find((t) => same(t.repo, slug));
    if (old) return old;
    const key = 'battle ' + slug.toLowerCase();
    try { const k = JSON.parse(localStorage.getItem(key)); if (k && k.at + 6 * 3600 > now()) return k; } catch {}
    const none = 'GitHub has no public repo called ' + slug + '.';
    const repo = await get((await rules('asks', slug))[0], none);
    const [stars, commits, releases, readme, pack] = await Promise.all((await rules('asks', repo.full_name)).slice(1).map((u) => get(u)));
    const npm = await Promise.all((await rules('npm', repo.full_name, pack ?? '', readme ?? '')).map((u) => get(u)));
    const name = await rules('pack', repo.full_name, npm);
    const downloads = name ? await get('https://api.npmjs.org/downloads/range/last-year/' + name) : null;
    const t = await rules('track', { repo, stars, commits, releases: releases?.map(({ published_at, tag_name }) => ({ published_at, tag_name })), readme, npm, downloads }, now());
    if (!t) throw new Oops(none);
    if (!t.missing.length) try { localStorage.setItem(key, JSON.stringify(t)); } catch {}
    return t;
  }

  // ---- A fight that somebody asked for ----

  const oops = (text) => { const p = el('#oops'); p.textContent = text; p.hidden = !text; };
  const form = el('#ask'), go = form.querySelector('button');
  let turn = 0;

  async function fight(a, b, push) {
    const my = ++turn;
    oops(''); go.disabled = true; go.textContent = 'Reading…';
    try {
      const [x, y] = await Promise.all([meant(a), meant(b)]);
      if (same(x, y)) throw new Oops('Those are the same repo. Pick two different ones.');
      const [l, r] = await Promise.all([track(x), track(y)]);
      const at = Math.min(l.at, r.at), b2 = await rules('fight', l, r, now());
      if (my !== turn) return;
      if (!b2.rounds.length) throw new Oops('There is nothing to compare between these two yet.');
      const { names } = await saved(), say = (repo) => Object.keys(names).find((k) => same(names[k], repo));
      data = pair(b2, say(b2.left), say(b2.right), at);
      const link = [...document.querySelectorAll('#more a')].find((e) => e.textContent === say(b2.left) + ' vs ' + say(b2.right));
      if (push) history.pushState(null, '', link ? link.href : new URL('?' + b2.left + '&' + b2.right, root));
      document.title = word(b2.left) + ' vs ' + word(b2.right) + ': Repo Battle';
      form.a.value = say(b2.left) ?? b2.left; form.b.value = say(b2.right) ?? b2.right;
      for (const f of told) f(data);
    } catch (e) {
      if (my !== turn) return;
      oops(e instanceof Oops ? e.message : 'That did not work: ' + e.message);
      if (!data.battles.length) { data = pair(first.battle, first.left, first.right, first.read); for (const f of told) f(data); }
    } finally { if (my === turn) { go.disabled = false; go.textContent = 'Fight'; } }
  }

  form.addEventListener('submit', (e) => { e.preventDefault(); document.activeElement?.blur(); fight(form.a.value, form.b.value, true); });
  // Inside the form a click or a key belongs to the form, not to the ring.
  for (const k of ['click', 'keydown']) for (const e of [form, el('#more'), el('header')]) e.addEventListener(k, (x) => x.stopPropagation());
  for (const i of [form.a, form.b]) i.addEventListener('focus', () => i.select());
  addEventListener('popstate', () => location.reload());

  addEventListener('DOMContentLoaded', () => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    // battle.js draws its own buttons; the link goes next to them.
    const was = window.foot;
    window.foot = () => {
      was();
      if (calm) skip = true;
      if (!over) { if (matchMedia('(pointer: coarse)').matches) el('#bar p').textContent = 'Tap to skip ahead'; return; }
      const day = new Date(data.at * 1000).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
      const p = el('#bar p'); p.textContent = 'Numbers from GitHub and npm, ' + day + '. ' + p.textContent;
      const b = button('Copy link', async (e) => {
        e.stopPropagation();
        if (matchMedia('(pointer: coarse)').matches && navigator.share) return navigator.share({ title: document.title, url: location.href }).catch(() => {});
        try { await navigator.clipboard.writeText(location.href); b.textContent = 'Copied'; } catch { b.textContent = 'Copy it from the address bar'; }
        setTimeout(() => { b.textContent = 'Copy link'; }, 1600);
      });
      el('#bar').insertBefore(b, el('#bar .hot'));
    };
    if (asked.length === 2) { form.a.value = asked[0]; form.b.value = asked[1]; el('#none div').textContent = 'Reading their numbers…'; fight(asked[0], asked[1], false); }
  });
})();
