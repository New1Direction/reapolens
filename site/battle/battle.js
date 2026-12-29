const $ = (q) => document.querySelector(q), all = (q) => [...document.querySelectorAll(q)];
const cv = $('#stage'), g = cv.getContext('2d');
// A name like "core" says nothing, so then it's the owner's.
const word = (repo) => { const [o, n] = repo.split('/'); return reapo.data.repos.find((r) => r.name === repo)?.say ?? (/^(core|framework|monorepo|app|main)$/i.test(n) ? o : n); }, owner = (repo) => repo.split('/')[0];
let W = 0, H = 0, ink = {}, pair = null, fight = null, at = -1, t0 = 0, over = false, run = 0, shake = 0, picks = [];
const bits = [], marks = [];
const man = (side) => ({ side, x: 0, lean: 0, swing: 0, down: 0, hurt: 0, hp: 1, wins: 0, color: '#fff', phase: side * 2.1 });
let men = [man(0), man(1)];
const css = (k) => getComputedStyle(document.documentElement).getPropertyValue('--' + k).trim();
const size = () => { const d = devicePixelRatio || 1; W = cv.clientWidth; H = cv.clientHeight; cv.width = W * d; cv.height = H * d; g.setTransform(d, 0, 0, d, 0, 0); };
addEventListener('resize', size);

// One fighter: a loose cloak with an empty hood, and a scythe that swings from the shoulder.
function draw(m, t) {
  const s = Math.min(H / 560, W / 900), dir = m.side ? -1 : 1, ground = H - 30;
  const breath = Math.sin(t * 1.9 + m.phase), sway = Math.sin(t * 1.25 + m.phase) * 5;
  g.save();
  g.translate(W / 2 + (m.side ? 1 : -1) * Math.min(W * .235, 260) + m.x * dir * s, ground);
  g.scale(dir * s, s);
  g.rotate(m.lean + m.down * -1.42); g.translate(0, m.down * -18);
  const glow = m.hurt > 0 ? '#fff' : m.color;
  // Its shadow on the ground.
  g.save(); g.rotate(-m.lean - m.down * -1.42); g.globalAlpha = .28 - m.down * .22; g.fillStyle = '#000'; g.beginPath(); g.ellipse(0, 4 + m.down * 18, 92, 11, 0, 0, 7); g.fill(); g.restore();
  const hem = (i) => Math.sin(t * 2.3 + i * 1.3 + m.phase) * 5;
  // The scythe is behind the cloak until it comes around.
  const scythe = () => {
    g.save(); g.translate(26, -196); g.rotate(-.42 + m.swing * 2.35 + breath * .015);
    g.lineCap = 'round'; g.strokeStyle = ink.wood; g.lineWidth = 7; g.beginPath(); g.moveTo(-26, 126); g.quadraticCurveTo(14, 8, 0, -128); g.stroke();
    g.beginPath(); g.moveTo(-6, -126); g.quadraticCurveTo(74, -176, 146, -88); g.quadraticCurveTo(76, -138, 0, -106); g.closePath();
    const b = g.createLinearGradient(0, -160, 140, -90); b.addColorStop(0, ink.steel); b.addColorStop(1, m.color); g.fillStyle = b; g.shadowColor = m.color; g.shadowBlur = 16 + m.swing * 26; g.fill(); g.restore();
  };
  if (m.swing < .35) scythe();
  g.beginPath(); g.moveTo(-34, -236 + breath * 2);
  g.bezierCurveTo(-74, -190, -78, -104, -92 + sway, -4 + hem(0));
  for (let i = 0; i < 6; i++) { const x = -92 + sway + (i + 1) * 30; g.quadraticCurveTo(x - 15, -24 + hem(i), x, -3 + hem(i + 1)); }
  g.bezierCurveTo(72, -96, 70, -186, 38, -232 + breath * 2); g.closePath();
  const c = g.createLinearGradient(-90, -240, 90, 0); c.addColorStop(0, ink.cloak2); c.addColorStop(.55, ink.cloak); c.addColorStop(1, ink.cloak);
  g.fillStyle = c; g.fill();
  g.save(); g.clip(); g.strokeStyle = 'rgba(255,255,255,.055)'; g.lineWidth = 7;
  for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(-22 + i * 13, -226); g.quadraticCurveTo(-46 + i * 25, -120, -74 + i * 38 + sway, 10); g.stroke(); }
  g.restore();
  g.lineWidth = 2.6; g.strokeStyle = glow; g.globalAlpha = .85; g.shadowColor = glow; g.shadowBlur = m.hurt > 0 ? 34 : 13; g.stroke(); g.globalAlpha = 1; g.shadowBlur = 0;
  // The hood: low, loose, and nothing in it but the dark.
  g.save(); g.translate(8, -246 + breath * 2.4); g.rotate(.07 + m.lean * .4);
  g.beginPath(); g.moveTo(-48, 42); g.bezierCurveTo(-66, -14, -42, -70, 6, -72); g.bezierCurveTo(46, -72, 60, -28, 50, 14); g.bezierCurveTo(47, 36, 30, 52, 6, 54); g.bezierCurveTo(-16, 56, -36, 52, -48, 42); g.closePath();
  g.fillStyle = ink.cloak2; g.fill(); g.lineWidth = 2.6; g.strokeStyle = glow; g.shadowColor = glow; g.shadowBlur = 11; g.stroke(); g.shadowBlur = 0;
  g.beginPath(); g.moveTo(-8, 26); g.bezierCurveTo(-20, -10, 0, -46, 24, -44); g.bezierCurveTo(46, -38, 48, 2, 38, 22); g.bezierCurveTo(28, 40, 4, 42, -8, 26); g.closePath(); g.fillStyle = '#040203'; g.fill();
  g.restore();
  if (m.swing >= .35) scythe();
  g.restore();
}
function burst(x, y, color, n, force) { for (let i = 0; i < n; i++) { const a = Math.random() * 6.3, v = (.3 + Math.random()) * force; bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - force * .35, r: 1.4 + Math.random() * 4.2, life: 1, color }); } }
let last = 0;
function frame(ms) {
  requestAnimationFrame(frame);
  if (document.hidden || !pair) return;
  const t = ms / 1000, dt = Math.min(.05, t - last); last = t;
  if (cv.clientWidth !== W || cv.clientHeight !== H) size();
  g.clearRect(0, 0, W, H);
  g.save();
  if (shake > .1) { g.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); shake *= Math.pow(.002, dt); }
  const mist = g.createRadialGradient(W / 2, H, 20, W / 2, H, Math.max(W, H) * .62); mist.addColorStop(0, ink.mist); mist.addColorStop(1, 'transparent'); g.fillStyle = mist; g.fillRect(-20, -20, W + 40, H + 40);
  g.fillStyle = ink.line; g.fillRect(0, H - 30, W, 1);
  for (let i = 0; i < 26; i++) { const p = (t * (.018 + (i % 5) * .006) + i * .173) % 1; g.globalAlpha = Math.sin(p * 3.14) * .5; g.fillStyle = i % 2 ? men[0].color : men[1].color; g.beginPath(); g.arc((i * 97.3 + Math.sin(t * .6 + i) * 24) % W, H - 26 - p * H * .72, 1 + (i % 3) * .7, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  for (const m of men) { m.hurt = Math.max(0, m.hurt - dt * 5); draw(m, t); }
  for (let i = marks.length; i--;) { const k = marks[i]; k.life -= dt * 3.4; if (k.life <= 0) { marks.splice(i, 1); continue; } g.save(); g.translate(k.x, k.y); g.scale(k.dir, 1); g.rotate(-.5); g.globalAlpha = k.life; g.strokeStyle = k.color; g.lineWidth = 15 * k.life; g.lineCap = 'round'; g.shadowColor = k.color; g.shadowBlur = 24; g.beginPath(); g.arc(-70, 0, 128, -1.1, 1.1 - k.life * .6); g.stroke(); g.restore(); }
  for (let i = bits.length; i--;) { const b = bits[i]; b.life -= dt * 1.15; b.vy += 620 * dt; b.x += b.vx * dt; b.y += b.vy * dt; if (b.y > H - 30) { b.y = H - 30; b.vy *= -.3; b.vx *= .6; } if (b.life <= 0) { bits.splice(i, 1); continue; } g.globalAlpha = Math.min(1, b.life * 1.6); g.fillStyle = b.color; g.beginPath(); g.arc(b.x, b.y, b.r, 0, 7); g.fill(); }
  g.restore(); g.globalAlpha = 1;
}
requestAnimationFrame(frame);

const wait = (ms) => new Promise((y) => setTimeout(y, ms));
const ease = (x) => 1 - Math.pow(1 - x, 3);
const move = (ms, f) => new Promise((y) => { const a = performance.now(), my = run; const go = (n) => { if (my !== run) return y(); const p = Math.min(1, (n - a) / ms); f(p); p < 1 ? requestAnimationFrame(go) : y(); }; requestAnimationFrame(go); });
const call = (h, p) => { $('#call h1').textContent = h; $('#call p').textContent = p ?? ''; $('#call').classList.remove('off'); };
const hush = () => $('#call').classList.add('off');
function bars() { all('.side').forEach((e, i) => { e.querySelector('i').style.width = men[i].hp * 100 + '%'; const p = e.querySelector('.pips'); while (p.children.length < men[i].wins) p.append(document.createElement('b')); if (!men[i].wins) p.replaceChildren(); }); $('#mid').innerHTML = '<b>' + men[0].wins + '–' + men[1].wins + '</b>'; }

async function hit(w, power) {
  const a = men[w], b = men[1 - w], far = Math.min(W * .235, 260) * 2 / Math.min(H / 560, W / 900) - 235;
  await move(170, (p) => { a.x = -26 * ease(p); a.lean = -.09 * p; a.swing = -.3 * p; });
  await move(150, (p) => { a.x = -26 + (far + 26) * ease(p); a.lean = -.09 + .27 * p; a.swing = -.3 + 1.3 * p * p; });
  const x = W / 2 + (w ? -1 : 1) * Math.min(W * .235, 260), y = H - 30 - 170 * Math.min(H / 560, W / 900);
  marks.push({ x, y, dir: w ? -1 : 1, life: 1, color: a.color }); burst(x, y, b.color, 14 + power * 7, 190 + power * 26); b.hurt = 1; shake = 7 + power * 2.2;
  move(420, (p) => { b.x = -46 * Math.sin(p * 3.14) * (1 + power * .06); b.lean = -.2 * Math.sin(p * 3.14); });
  await wait(130);
  await move(380, (p) => { a.x = far * (1 - ease(p)); a.lean = .18 * (1 - p); a.swing = 1 - ease(p); });
  a.x = a.lean = a.swing = 0;
}
function rounds() {
  $('#rounds').replaceChildren(...fight.rounds.map((r, i) => { const d = document.createElement('div'); d.title = r.why; const s = document.createElement('span'); s.textContent = r.name; const e = document.createElement('em'); for (const [v, k] of [[r.left, 1], [r.right, 2]]) { const x = document.createElement(r.win === k ? 'b' : 'i'); x.style.fontStyle = 'normal'; x.textContent = v; e.append(x); } d.append(s, e); return d; }));
}
const lit = (i, r) => { const d = $('#rounds').children[i]; all('#rounds .now').forEach((x) => x.classList.remove('now')); d.classList.add('on', 'now'); d.style.borderTopColor = r.win ? men[r.win - 1].color : 'var(--faint)'; };
const score = (r) => { if (!r.win) return; men[r.win - 1].wins += 1; const m = men[2 - r.win], need = fight.rounds.filter((x) => x.win === r.win).length; m.hp = fight.win === r.win ? Math.max(0, m.hp - 1 / need) : Math.max(.12, m.hp - .8 / Math.max(need, 1)); };
function button(text, f, hot) { const b = document.createElement('button'); b.textContent = text; if (hot) b.className = 'hot'; b.onclick = f; return b; }
function foot() {
  const bar = $('#bar'), p = document.createElement('p');
  p.textContent = over ? fight.off.length ? 'Left out: ' + fight.off.join('. ') + '.' : '' : 'Click to skip ahead';
  const names = reapo.data.repos.length > 2 ? reapo.data.repos.map((r) => { const b = button(word(r.name), (e) => { e.stopPropagation(); picks = [picks[1], r.name]; if (picks[0] === picks[1]) picks[0] = reapo.data.repos.find((x) => x.name !== r.name).name; start(); }); if (picks.includes(r.name)) { b.className = 'pick'; b.style.setProperty('--c', r.color); } return b; }) : [];
  bar.replaceChildren(p, ...names, ...(over ? [button('Fight again', (e) => { e.stopPropagation(); start(); }), button('Get the card', (e) => { e.stopPropagation(); card(); }, true)] : []));
}
function finish() {
  over = true; const w = fight.win;
  all('.num').forEach((e) => e.classList.remove('on')); all('#rounds .now').forEach((x) => x.classList.remove('now'));
  if (w) { call(word(w === 1 ? fight.left : fight.right) + ' wins', fight.close || men[w - 1].wins + ' of ' + fight.rounds.length + ' rounds'); $('#call h1').style.color = men[w - 1].color; const l = men[2 - w]; l.hp = 0; move(620, (p) => { l.x = 170 * ease(p); l.down = ease(p) * (p < .8 ? 1 : 1 - Math.sin((p - .8) * 15.7) * .04); }).then(() => { l.down = 1; }); } else call('A draw', 'Nobody won more');
  bars(); foot();
}
let skip = false;
async function start() {
  const my = ++run; over = false; skip = false;
  const [a, b] = picks, d = reapo.data;
  fight = d.battles.find((x) => x.left === a && x.right === b);
  if (!fight) { const f = d.battles.find((x) => x.left === b && x.right === a); if (f) { picks = [b, a]; fight = f; } }
  if (!fight) return;
  men = [man(0), man(1)]; pair = [fight.left, fight.right]; $('#call h1').style.color = '';
  pair.forEach((r, i) => { const s = all('.side')[i], c = d.repos.find((x) => x.name === r).color; men[i].color = c; s.style.setProperty('--c', c); s.querySelector('.name').textContent = word(r); s.querySelector('.owner').textContent = owner(r); });
  all('.num').forEach((e) => e.classList.remove('on', 'lost'));
  rounds(); bars(); foot(); bits.length = marks.length = 0;
  const dead = () => my !== run;
  call(word(pair[0]) + ' vs ' + word(pair[1]), fight.rounds.length + ' rounds'); await wait(1250); if (dead()) return;
  for (let i = 0; i < fight.rounds.length; i++) {
    const r = fight.rounds[i];
    if (!skip) {
      call(r.name, r.why); lit(i, r);
      const nums = all('.num'); nums.forEach((e, k) => { e.classList.remove('lost'); e.textContent = k ? r.right : r.left; e.classList.add('on'); });
      await wait(950); if (dead()) return;
      if (r.win && !skip) { nums[2 - r.win].classList.add('lost'); hush(); await hit(r.win - 1, r.hit); if (dead()) return; }
    } else lit(i, r);
    score(r); bars();
    if (!skip) { await wait(r.win ? 320 : 500); if (dead()) return; }
  }
  finish();
}
document.addEventListener('click', () => { if (!over) skip = true; });
addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { over ? start() : (skip = true); e.preventDefault(); } });

function card() {
  const c = document.createElement('canvas'); c.width = 1200; c.height = 675; const x = c.getContext('2d'), w = fight.win, names = [word(fight.left), word(fight.right)];
  const din = (s) => '700 ' + s + 'px "DIN Condensed", "Barlow Condensed", system-ui', sans = (s, k) => (k ?? 500) + ' ' + s + 'px system-ui';
  const fit = (text, s, most) => { while (s > 20) { x.font = din(s); if (x.measureText(text).width <= most) break; s -= 2; } };
  x.fillStyle = css('back'); x.fillRect(0, 0, 1200, 675);
  const glow = x.createRadialGradient(1010, 160, 10, 1010, 160, 520); glow.addColorStop(0, men[w ? w - 1 : 0].color + '55'); glow.addColorStop(1, 'transparent'); x.fillStyle = glow; x.fillRect(0, 0, 1200, 675);
  x.fillStyle = css('faint'); x.font = sans(22, 600); x.fillText('REPO BATTLE', 64, 78);
  const title = w ? (names[w - 1] + ' beats ' + names[2 - w]).toUpperCase() : (names[0] + ' and ' + names[1] + ' draw').toUpperCase();
  fit(title, 104, 830); x.fillStyle = css('text'); x.fillText(title, 62, 176); if (fight.close) { x.fillStyle = css('soft'); x.font = sans(21); x.fillText(fight.close, 64, 212); }
  x.textAlign = 'right'; x.font = din(128); x.fillText(men[0].wins > men[1].wins ? men[0].wins + '–' + men[1].wins : men[1].wins + '–' + men[0].wins, 1138, 182); x.textAlign = 'left';
  const top = 262, each = Math.min(50, 330 / fight.rounds.length);
  names.forEach((n, i) => { x.textAlign = i ? 'left' : 'right'; x.fillStyle = men[i].color; x.font = sans(21, 700); x.fillText(n, i ? 742 : 458, top - 16); });
  fight.rounds.forEach((r, i) => {
    const y = top + i * each, mid = y + each / 2 + 8; x.textAlign = 'center'; x.fillStyle = css('soft'); x.font = sans(21); x.fillText(r.name, 600, mid);
    [r.left, r.right].forEach((v, k) => { const won = r.win === k + 1, long = won ? 60 + r.hit * 22 : 26; x.fillStyle = won ? men[k].color : css('line'); const bx = k ? 742 : 458 - long; x.beginPath(); x.roundRect(bx, y + 9, long, each - 18, 6); x.fill(); x.font = sans(21, won ? 700 : 500); x.textAlign = k ? 'left' : 'right'; x.fillStyle = won ? css('text') : css('faint'); x.fillText(v, k ? 742 + long + 14 : 458 - long - 14, mid); });
  });
  x.textAlign = 'left'; x.fillStyle = css('faint'); x.font = sans(19); x.fillText('Numbers from GitHub and npm, ' + new Date(reapo.data.at ? reapo.data.at * 1000 : Date.now()).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }), 64, 632); x.textAlign = 'right'; x.font = sans(21, 700); x.fillStyle = css('text'); x.fillText(reapo.data.mark ?? 'ReapoLens', 1138, 632);
  reapo.picture(c, names[0] + ' vs ' + names[1]);
}
let key = '';
reapo.on((d) => {
  const dark = d.theme.dark; ink = { cloak: dark ? '#0b0708' : '#1b1416', cloak2: dark ? '#1d1417' : '#33272b', wood: dark ? '#5b4636' : '#6d5441', steel: dark ? '#d9d5d2' : '#f4f1ee', mist: dark ? 'rgba(190,40,48,.20)' : 'rgba(190,40,48,.13)', line: css('line') };
  const two = d.battles.length > 0; $('#none').hidden = two; $('#top').hidden = $('#foot').hidden = !two;
  $('#none div').textContent = d.repos.length < 2 ? 'Drag two repos into the chat, then come back here.' : 'Reading their numbers…';
  const now = JSON.stringify([d.repos.map((r) => r.name), d.battles.map((b) => b.rounds)]);
  if (now === key) return; key = now;
  if (!two) { pair = null; run++; return; }
  if (!picks.every((p) => d.repos.some((r) => r.name === p)) || picks.length < 2) picks = [d.battles[0].left, d.battles[0].right];
  start();
});
