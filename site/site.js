import { open, fitCanvas } from './gl.js';
import { cloth } from './cloth.js';
import { film } from './film.js';
import { world } from './world.js';
import { high, wide, write } from './type.js';
import { WORDS, pick } from './words.js';

const $ = id => document.getElementById(id), root = document.documentElement, canvas = $('world'), less = matchMedia('(prefers-reduced-motion: reduce)').matches, wish = new URLSearchParams(location.search).get('motion') || (() => { try { return localStorage.getItem('motion'); } catch {} })(), calm = less && wish !== 'on';
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), part = (t, a, b) => clamp((t - a) / (b - a)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t), out = t => 1 - (1 - t) ** 3, any = (a, b) => a + Math.random() * (b - a), hash = (a, b) => { const x = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return x - Math.floor(x); };
const HOW = 1.85, LONG = 9.7 + HOW; // the whole story, in screens

await Promise.race([Promise.all(['700 16px Commit', '400 16px Commit'].map(f => document.fonts.load(f))), new Promise(r => setTimeout(r, 1500))]);
const names = (await fetch('img/names.json').then(r => r.json()).catch(() => ['ReapoLens'])).filter(n => n !== 'ExponentialBackoff');
let gl, hood, blood, view; try { gl = open(canvas); if (gl) { hood = cloth(gl); blood = film(gl); view = world(gl); } } catch (e) { console.error(e.message); gl = null; }

// The words: put in the visitor's language, and the line that installs the app from wherever this page lives.
let lang = pick(), say = WORDS[lang], splashAt = () => {}, again = () => {};
const LINE = `curl -fsSL ${new URL('install', location.href.split(/[?#]/)[0]).href} | sh`, menu = $('lang');
function speak() {
  say = WORDS[lang]; root.lang = lang === 'zh' ? 'zh-Hans' : lang === 'pt' ? 'pt-BR' : lang; const gap = lang === 'zh' || lang === 'ja' ? '' : ' ';
  for (const e of document.querySelectorAll('[data-t]')) { const w = e.dataset.t.split('.').reduce((o, k) => o[k], say); e.textContent = Array.isArray(w) ? w.join(gap) : w; }
  document.title = `ReapoLens`; document.querySelector('meta[name=description]').content = say.about; menu.value = lang; $('move').textContent = say.move[calm ? 0 : 1];
}
menu.replaceChildren(...Object.entries(WORDS).map(([k, w]) => { const o = new Option(w.name, k); o.lang = k; return o; }));
menu.onchange = () => { lang = menu.value; try { localStorage.setItem('lang', lang); } catch {} speak(); again(); };
for (const c of document.querySelectorAll('.get code')) c.textContent = LINE; root.style.setProperty('--n', LINE.length);
for (const b of document.querySelectorAll('.get button')) b.onclick = async () => {
  const code = b.previousElementSibling; try { await navigator.clipboard.writeText(LINE); } catch { getSelection().selectAllChildren(code); if (!document.execCommand('copy')) return; }
  b.textContent = $('said').textContent = say.copied; b.classList.add('done'); splashAt(b); clearTimeout(b.wait); b.wait = setTimeout(() => { b.textContent = say.copy; $('said').textContent = ''; b.classList.remove('done'); }, 1800);
};
// A computer that asks for less motion gets a still page, and a button to see it move anyway.
$('move').hidden = !less || !gl; $('move').onclick = () => { try { localStorage.setItem('motion', calm ? 'on' : 'off'); } catch {} const to = new URL(location.href); to.searchParams.set('motion', calm ? 'on' : 'off'); location.replace(to); };
speak(); root.className = gl ? 'live' : 'flat'; if (gl) start();

function start() {
  root.style.setProperty('--long', `calc(${LONG + 1} * 100vh)`);
  let W, H, fine = 2, tall, pad, cw, ch, cols, rows, dot, T, home, last_, code, find, frame_, lines = {}, most = 2.3e6;
  const sheet = document.createElement('canvas'), pen = sheet.getContext('2d'), layers = Object.fromEntries(['hero', 'piece', 'cells', 'shelf', 'how', 'written', 'end'].map(k => [k, $(k)])), cells = [...document.querySelectorAll('.cell')], balls = new Float32Array(18);

  function fit() {
    W = innerWidth; H = canvas.clientHeight; tall = W / H < .8; pad = clamp(W * .03, 18, 48); const dpr = fitCanvas(canvas, most); cw = clamp(Math.round(W / 176), 6, 12); ch = cw * 2; cols = Math.ceil(W / cw) + 1; rows = Math.ceil(H / ch) + 1; dot = W < 700 ? 2 : W > 2000 ? 4 : 3;
    fine = W < 700 ? 1 : 2; const even = x => Math.max(2, Math.floor(x / fine) * fine);
    if (tall) { T = even(Math.min((W - pad * 2) / 31, H * .026)); home = { x: W / 2, y: H * .5, unit: Math.min(W * .37, H * .19) }; }
    else { T = even(Math.min((W - pad * 2) / 94, H * .0175)); home = { x: W / 2, y: H * .52, unit: T * 13.4 }; }
    last_ = { x: W / 2, y: H * (tall ? .4 : .42), unit: Math.min(W * (tall ? .36 : .3), H * .22) };
    sheet.width = Math.ceil(W / fine); sheet.height = Math.ceil(H / fine); blood.size(W, H); hood.size(W, H); view.atlas([cw, ch], dpr);
    // Big words, on the grid.
    const line = (text, x, y, d) => ({ text, x: Math.round(x / fine) * fine, y: Math.round(y / fine) * fine, d, h: high(text) * d }), room = W - pad * 2;
    const size = (k, ...t) => even(Math.min(room / Math.max(...t.map(wide)), H * k * 9 / Math.max(...t.map(high)))), join = t => t.join(lang === 'zh' || lang === 'ja' ? '' : ' ');
    // Halves of a heading under each other, from y down, or up from y when `up`.
    const stack = (parts, y, d, { left, up } = {}) => { const gap = Math.round(H * .014), all = parts.reduce((n, t) => n + high(t) * d + gap, -gap); if (up) y -= all; return parts.map(t => { const l = line(t, left ? pad : (W - wide(t) * d) / 2, y, d); y += l.h + gap; return l; }); };
    const h = 9 * T, two = p => tall ? p : [join(p)], full = high(say.take[0]) > 14 ? .85 : 1, a = size((tall ? .013 : .021) * full, ...two(say.take), ...two(say.leave)), s = tall ? size(.013, ...say.shelf) : even(Math.min(room * .78 / wide(join(say.shelf)), H * .125 / high(join(say.shelf)))), b = size(.036, ...say.written), c = size(tall ? .017 : .021, ...say.one);
    lines = {
      title: tall ? [line('REAP', (W - 31 * T) / 2, home.y - home.unit * 1.32 - h, T), line('LENS', (W - 31 * T) / 2, home.y + home.unit * 1.02, T)] : [line('REAP', pad, home.y - h / 2, T), line('LENS', W - pad - 31 * T, home.y - h / 2, T)],
      take: stack(two(say.take), H * (tall ? .13 : .15), a), leave: stack(two(say.leave), H * (tall ? .87 : .85), a, { up: true }), shelf: stack(two(say.shelf), H * (tall ? .1 : .085), s, { left: tall }),
      written: stack(say.written, H * .47 + (high(say.written[0]) - high(say.written[1])) * b / 2 - high(say.written[0]) * b - H * .007, b), end: stack(say.one, $('end').querySelector('.last').getBoundingClientRect().top - H * .035, c, { up: true }),
      how: [...document.querySelectorAll('#how i')].map((e, i) => { const r = e.getBoundingClientRect(), d = even(r.height / 9); return line(String(i + 1), r.left, r.bottom - 9 * d, d); }),
    };
    const fw = tall && calm ? W - pad * 2 : tall ? Math.min(W * 2.2, H * .62 * 2000 / 1264) : Math.min(W * .8, (H * .955 - lines.shelf[0].y - lines.shelf[0].h - H * .045) * 2000 / 1264), fy = lines.shelf.at(-1).y + lines.shelf.at(-1).h + H * (tall ? .05 : .045); frame_ = [tall ? pad : (W - fw) / 2, fy, fw, fw * 1264 / 2000];
    // A project, written out in the names of its parts.
    const wall = new Uint8Array(cols * rows).fill(32); find = [Math.floor((W / cw - 18) / 2), Math.floor(H * .5 / ch)]; let n = 0;
    for (let y = 0; y < rows; y++) for (let x = -Math.floor(hash(y, 1) * 12); x < cols;) { if (y === find[1] && x < find[0] + 19 && x + 14 > find[0]) { put(wall, 'ExponentialBackoff', find[0], y); x = find[0] + 20; continue; } const w = names[(n += 1 + Math.floor(hash(n, 2) * 5)) % names.length]; if (y === find[1] && x < find[0] && x + w.length > find[0] - 1) { x = find[0]; continue; } put(wall, w, x, y); x += w.length + 1; }
    view.letters('wall', cols, rows, wall); code = new Uint8Array(cols * rows); key = '';
  }
  const put = (to, w, x, y) => { for (let i = 0; i < w.length; i++) if (x + i >= 0 && x + i < cols) to[y * cols + x + i] = w.charCodeAt(i); };

  // The names stream past and wrap around whatever is in the way: the hood, the title, your pointer.
  const about = y => { const v = (home.y - y) / home.unit; return v > 1.55 ? 0 : v > -.8 ? 1.27 * Math.sqrt(Math.max(0, 1 - ((v - .1) / 1.46) ** 2)) + .06 : Math.min(3.2, 1.12 + (-.8 - v) * 1.35); };
  function stream(time, at, words) {
    code.fill(32); const step = Math.floor(time * 7);
    for (let y = 0; y < rows; y++) {
      const py = (y + .5) * ch, gaps = [], q = about(py + (home.y - at.y) * home.unit / at.unit) * at.unit; if (q) gaps.push([at.x - q, at.x + q]);
      for (const l of words) if (py > l.y - ch * .7 && py < l.y + l.h + ch * .7) gaps.push([l.x - cw, l.x + wide(l.text) * l.d + cw * 1.5]);
      const r = 84 ** 2 - (py - hand[1]) ** 2; if (r > 0) gaps.push([hand[0] - Math.sqrt(r), hand[0] + Math.sqrt(r)]);
      const walls = gaps.map(([a, b]) => [Math.floor(a / cw), Math.ceil(b / cw)]).sort((a, b) => a[0] - b[0]);
      const speed = .35 + hash(y, 5) * .9, gone = step * speed; let i = Math.floor(hash(y, 9) * names.length), x = -Math.floor(gone) % 4000; while (x < -40) { x += names[i % names.length].length + 2; i++; }
      while (x < cols) { const w = names[i++ % names.length]; for (const [a, b] of walls) if (x < b && x + w.length > a) x = b; put(code, w, x, y); x += w.length + 2; }
    }
    view.letters('code', cols, rows, code);
  }

  // The scythe and the big words are drawn small, dot by dot.
  const BLADE = new Path2D('M652 84 C 470 -40, 150 10, -60 330 C 130 150, 420 112, 640 168 Z'), EDGE = new Path2D('M-60 330 C 130 150, 420 112, 640 168'), POLE = new Path2D('M742 1120 C 700 800, 668 520, 640 60'); let key = '';
  function masks(show, swing) {
    const k = JSON.stringify([show.map(([n, r]) => [n, Math.round(r * 60)]), swing?.map(x => Math.round(x * 500))]); if (k === key) return; key = k;
    pen.setTransform(1, 0, 0, 1, 0, 0); pen.globalCompositeOperation = 'source-over'; pen.fillStyle = '#000'; pen.fillRect(0, 0, sheet.width, sheet.height); pen.globalCompositeOperation = 'lighter'; pen.setTransform(1 / fine, 0, 0, 1 / fine, 0, 0);
    if (swing) { const m = tall ? W * 1.5 : Math.min(W, H) * 1.18, s = m / 1000; pen.save(); pen.translate(W / 2 - m * (tall ? .507 : .525), home.y - m * (tall ? .613 : .55)); pen.scale(s, s); pen.translate(740, 1080); pen.rotate(-swing[0]); pen.translate(-740, -1080); pen.fillStyle = pen.strokeStyle = '#0f0'; pen.fill(BLADE); pen.lineCap = 'round'; pen.lineWidth = 19; pen.stroke(POLE); pen.strokeStyle = '#00f'; pen.lineWidth = Math.max(4, 5 / s); pen.stroke(EDGE); pen.restore(); }
    pen.fillStyle = '#f00'; for (const [name, r] of show) if (r > 0) for (const l of lines[name]) write(pen, l.text, l.x, l.y, l.d, r >= 1 ? null : (i, j) => hash(i + l.y, j) * .55 + i / wide(l.text) * .45 < r);
    view.mask(sheet);
  }

  // ---- You ----
  const look = [0, 0], aim = [0, 0], hand = [-999, -999], push = [0, 0]; let moved = -9e9, prev = null;
  const splash = (x, y, dx, dy, n, k = 1) => { const s = clamp(W / 1200, .55, 1.1) * k; for (let i = 0; i < n; i++) { const f = Math.random() ** 2 * 170 * s, a = Math.atan2(dy, dx) + any(-.9, .9), r = (2.5 + Math.random() ** 4 * 15) * s, px = x + Math.cos(a) * f, py = y + Math.sin(a) * f; blood.put(px, py, px + Math.cos(a) * r * 2, py + Math.sin(a) * r * 2, r, any(.35, 1)); } };
  addEventListener('pointermove', e => {
    const now = performance.now(); aim[0] = clamp((e.clientX - W / 2) / (W * .42), -1, 1); aim[1] = clamp(-(e.clientY - H / 2) / (H * .42), -1, 1); moved = now; hand[0] = e.clientX; hand[1] = e.clientY; if (calm) return;
    if (prev) { const dx = e.clientX - prev[0], dy = e.clientY - prev[1], l = Math.hypot(dx, dy), v = l / Math.max(1, now - prev[2]); push[0] += dx; push[1] += dy; if (v > .7 && l > 4) { blood.put(prev[0], prev[1], e.clientX, e.clientY, clamp(3 + v * 2.2, 4, 12) * clamp(W / 1200, .6, 1.1), .75); if (v > 3) splash(e.clientX, e.clientY, dx, dy, 4, .7); } } prev = [e.clientX, e.clientY, now];
  }, { passive: true });
  addEventListener('pointerdown', e => { if (calm) return; prev = null; blood.put(e.clientX, e.clientY, e.clientX, e.clientY, 26 * clamp(W / 1200, .6, 1.1), 1.2); for (let i = 0; i < 4; i++) splash(e.clientX, e.clientY, any(-1, 1), any(-1, 1), 6, .8); }, { passive: true });
  document.addEventListener('pointerleave', () => { hand[0] = hand[1] = -999; prev = null; });

  const steps = [...document.querySelectorAll('#how li')], past = {}, once = (name, now, at, f) => { if (now >= at && past[name] !== 1) { if (past[name] === 0) f(); past[name] = 1; } else if (now < at - .03) past[name] = 0; };
  const layer = (name, a) => { layers[name].style.opacity = a; layers[name].classList.toggle('on', a > .5); };
  const SPOTS = () => tall ? [[.34, .15, .23], [.62, .34, .27], [.33, .52, .24], [.68, .68, .22], [.36, .85, .22]] : [[.2, .3, .098], [.5, .27, .125], [.8, .33, .108], [.34, .74, .102], [.67, .75, .096]];

  fit(); again = fit; splashAt = e => { if (calm) return; const r = e.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2; for (let i = 0; i < 5; i++) splash(x, y, any(-1, 1), any(-1, .4), 5, .9); };
  // Links and the keyboard land where the words are, not where the page would put them.
  const go = (to, smooth = true) => scrollTo({ top: to * innerHeight, behavior: calm || !smooth ? 'instant' : 'smooth' }), WHERE = { how: 8.05, end: LONG };
  for (const l of document.querySelectorAll('nav a[href^="#"]')) l.onclick = e => { e.preventDefault(); go(WHERE[l.hash.slice(1)]); };
  document.addEventListener('focusin', e => { if (e.target.closest('#end') && !layers.end.classList.contains('on')) go(WHERE.end, false); else if (e.target.closest('#hero') && !layers.hero.classList.contains('on')) go(0, false); });
  if (WHERE[location.hash.slice(1)]) requestAnimationFrame(() => go(WHERE[location.hash.slice(1)], false));
  const img = $('shot'); const ready = () => view.shot(img); img.complete && img.naturalWidth ? ready() : img.addEventListener('load', ready);
  let wait; addEventListener('resize', () => { clearTimeout(wait); wait = setTimeout(() => { if (innerWidth === W && Math.abs(canvas.clientHeight - H) < 2) return; fit(); }, 120); });

  let before = performance.now(), soft = scrollY / innerHeight, t0 = before - (soft > .1 || calm ? 6000 : 0), blink = 6, drip = 2.5, tick = -1, slow = 0;
  function frame(now) {
    requestAnimationFrame(frame); if (document.hidden) { before = now; return; }
    const real = (now - before) / 1000, dt = Math.min(.04, real), time = (now - t0) / 1000, still = calm ? 8 : time; before = now;
    // A weak computer gets a softer picture, not a jerky one.
    if (real > .024 && real < .2) slow++; else if (slow) slow -= .5; if (slow > 50 && most > 7e5) { most *= .7; slow = 0; fit(); if (most < 1.3e6) hood.coarser(); }
    const goal = scrollY / innerHeight, was = soft; soft = calm ? goal : mix(soft, goal, 1 - Math.exp(-dt * 10)); const raw = soft, how = raw > 6.45 && raw < 6.45 + HOW, p = how ? 6.45 : raw > 6.45 ? raw - HOW : raw, speed = (soft - was) / Math.max(dt, .001);
    if (now - moved > 2600 && !calm) { aim[0] = Math.sin(time * .45) * .55; aim[1] = Math.sin(time * .31 + 1) * .3; } for (const i of [0, 1]) look[i] = mix(look[i], aim[i], 1 - Math.exp(-dt * 5));
    const end = p > 8.68, at = end ? last_ : home, show = [], swing = p < 1.3 || end ? [end ? .02 : -.13 * ease(part(p, .03, .3)) * (1 - part(p, .32, .5)) + 1.9 * part(p, .32, .62) ** 2.2 + (calm ? 0 : .006 * Math.sin(time * .9))] : null;

    // The story, by how far you have scrolled.
    const v = { from: 0, to: 0, uMix: 0, uWound: part(p, .5, 1.2), uFall: part(p, 1.95, 2.55), uKeep: 1 - part(p, 2.02, 2.1), uSharp: ease(part(p, 5.25, 5.95)), uPool: end ? 1.12 * (1 - ease(part(p, 8.75, 9.35))) : 1.12 * ease(part(p, 8.02, 8.62)), uBalls: 0, uLock: part(p, 1.72, 1.82), uStain: 1 - (p < 3.1 ? part(p, 1.2, 1.6) : p > 5.3 && p < 6.5 ? part(p, 5.35, 5.8) : 0), uClear: p < 6.9 || end ? 1 : 0, uWritten: p > 6.98 && !end ? 1 : 0 };
    if (p >= 1.2) { v.uWound = 0; v.from = v.to = 1; } if (p > 3) { v.to = 2; v.uMix = part(p, 3, 3.5); if (p >= 3.5) v.from = 2; } if (p > 4.75) { v.to = 3; v.uMix = part(p, 4.75, 5.25); if (p >= 5.25) v.from = 3; } if (p > 6.45) { v.to = 4; v.uMix = part(p, 6.45, 6.95); if (p >= 6.95) v.from = 4; } if (end) v.from = v.to = 0;
    if (how) { v.from = 3; v.to = 2; v.uMix = part(raw, 6.45, 6.95); if (raw >= 6.95) v.from = 2; v.uStain = 1 - part(raw, 6.95, 7.35); } else if (p > 6.45 && p < 6.95) v.from = 2;
    v.uMarks = raw >= 6.95 && p < 6.95 ? 1 : 0;
    const melting = v.from !== v.to && v.uMix > .02 && v.uMix < .5, light = calm ? 1 : clamp(part(time, .9, 1) * .4 * (.7 + .3 * Math.sin(time * 60)) + part(time, 1.15, 1.9));
    if (p < 1.2) show.push(['title', calm ? 1 : part(time, 1.2, 2)]); if (p > 2 && p < 3.55) show.push(['take', part(p, 2.1, 2.45)], ['leave', part(p, 2.4, 2.75)]); if (p > 4.9 && raw < 6.95) show.push(['shelf', part(p, 5.05, 5.45)]); if (v.uMarks) show.push(['how', part(raw, 7, 7.75)]); if (p > 6.98 && !end) show.push(['written', part(p, 7, 7.5)]); if (end) show.push(['end', 1]);
    masks(show, swing); const hot = p < 1.25 || end; if (hot && Math.floor(time * 20) !== tick) { tick = Math.floor(time * 20); stream(still, at, end ? lines.end : lines.title); }

    layer('hero', (calm ? 1 : part(time, 1.6, 2.2)) * (1 - part(p, .3, .5))); layer('piece', part(p, 2.02, 2.1) * (1 - part(p, 2.95, 3.12))); layers.piece.style.setProperty('--late', part(p, 2.42, 2.6)); layer('cells', part(p, 3.5, 3.68) * (1 - part(p, 4.62, 4.75))); layer('written', part(p, 7.4, 7.6) * (1 - part(p, 8.02, 8.12))); layer('end', part(p, 9.2, 9.4)); layer('shelf', p > 5.2 && raw < 6.6 ? 1 : 0); layer('how', part(raw, 7, 7.1) * (1 - part(p, 6.45, 6.62))); steps.forEach((e, i) => e.style.setProperty('--on', part(raw, 7.05 + i * .22, 7.25 + i * .22)));
    const eye = out(part(p, .75, 1.05)), go = ease(part(p, 1.1, 1.8)), cx = (find[0] + 9) * cw, cy = (find[1] + .5) * ch, R = Math.min(W * (tall ? .3 : .17), H * .19) * (tall ? 1 : 1.25), uEye = [mix(W * .78, cx, go) - Math.sin(go * Math.PI) * W * .33, mix(H * .28, cy, go) + Math.sin(go * Math.PI * 2) * H * .2, R * eye * (1 - ease(part(p, 1.92, 2.08))), 1];
    if (p > 3.15 && p < 5.1) { v.uBalls = 1; SPOTS().forEach(([x, y, r], i) => { const g = out(part(p, 3.2 + i * .05, 3.6 + i * .05)) * (1 - ease(part(p, 4.65, 5))), dx = x * W - hand[0], dy = y * H - hand[1], l = Math.hypot(dx, dy) || 1, off = 26 * Math.exp(-l * l / 5e4), bx = x * W + dx / l * off + (calm ? 0 : Math.sin(time * .5 + i * 2) * 9), by = y * H + dy / l * off + (calm ? 0 : Math.cos(time * .43 + i * 1.7) * 11) + (1 - out(part(p, 3.2, 3.7))) * H * .3; const rad = tall ? Math.min(r * W, r * H * .5) : r * W; balls.set([bx, by, rad * g], i * 3); const s = cells[i].style; s.setProperty('--w', rad * 1.66 + 'px'); s.setProperty('--f', clamp(rad * .095, 11, 21) * (i === 1 ? .92 : 1) + 'px'); s.transform = `translate(${bx}px, ${by}px) translateY(-50%)`; }); }

    hood.draw({ x: at.x, y: at.y, unit: at.unit, look, time: still, bow: end ? 0 : .14 * ease(part(p, .05, .3)) * (1 - part(p, .34, .5)) - .3 * part(p, .34, .6) });
    if (!calm) {
      if (soft < .4 && time < 2.4) once('pour', time, 1.05, () => { pouring = .55; });
      if (time > drip && (p < .5 || p > 9.3)) { drip = time + any(.5, 1.8); const l = (end ? lines.end : lines.title)[Math.random() * (end ? 1 : 2) | 0], x = l.x + any(0, wide(l.text) * l.d), y = Math.random() < .45 ? 0 : l.y + l.h; blood.put(x, y, x, y + 6, any(4, 9) * clamp(W / 1200, .7, 1.2), any(.7, 1.2)); }
      once('strike', p, .5, () => { const L = Math.hypot(1.24 * W, .8 * H); let q = null; for (let i = 0; i <= 14; i++) { const s = i / 14, b = Math.sin(Math.PI * s) * H * .2, x = W * 1.12 - 1.24 * W * s + .8 * H / L * b, y = H * -.06 + .8 * H * s + 1.24 * W / L * b; if (q) blood.put(q[0], q[1], x, y, any(5, 13), any(.6, 1.1)); if (i % 2) splash(x, y, -1, any(-.5, .9), 9); q = [x, y]; } });
      once('flood', p, 8.64, () => blood.clear());
      once('lock', p, 1.95, () => { for (let i = 0; i < 9; i++) splash(cx + any(-R, R), cy + any(-.4, .4) * R, any(-1, 1), any(-1, .2), 4, .8); });
      pouring = Math.max(0, pouring - dt); blood.run(dt, { mask: view.tex.mask, fillWith: p > 6.99 && p < 8.3 ? .62 : 0, pour: pouring > 0 ? 1 : melting && Math.abs(speed) > .02 ? .9 : 0, hand: [hand[0], hand[1], clamp(push[0], -40, 40), clamp(push[1], -40, 40)], pull: (p > 6.99 && p < 8.6 ? .34 : 1) * clamp(1 + speed * .5, .1, 2), dry: p > 2.05 && p < 3 || p > 5.45 && p < 6.4 || raw > 7 && how ? 16 : p > 3.5 && p < 3.7 ? 4 : 1 }); push[0] = push[1] = 0;
    } else if ((settle = p === settled ? settle - 1 : 14, settled = p, settle > 0)) blood.run(.016, { mask: view.tex.mask, fillWith: p > 6.99 && p < 8.6 ? .62 : 0, pull: 0, dry: p > 6.99 && p < 8.6 ? 0 : 60, steps: 1 });

    let lid = calm ? 1 : out(part(time, .25, .8)); if (time > blink && !calm) { const k = (time - blink) / .2; lid *= Math.abs(clamp(k) * 2 - 1); if (k > 1) blink = time + any(2.5, 6.5); }
    view.draw(canvas, blood, hood, { ...v, uCss: [W, H], uCell: [cw, ch], uDot: dot, uT: still, uLook: look, uHand: hand, uHood: [at.x, at.y, at.unit, 0], uFind: find, uEye, uFrame: tall ? [frame_[0] - part(p, 5.93, 6.42) * Math.max(0, frame_[2] + pad * 2 - W), ...frame_.slice(1)] : frame_, uOpen: lid, uLight: light, uFront: tall || end ? 1 : 0, uGlow: tall ? 3.1 : 3.7, uEdge: Math.min(dot, lines.written[0].d * .3) }, balls);
  }
  let pouring = 0, settle = 14, settled = -1; requestAnimationFrame(frame);
}
