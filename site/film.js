// Blood as a real film of liquid on the glass. Thick parts run, thin parts stick, and what has run past leaves a stain.
import { program, target, bind, fill, NOISE } from './gl.js';
export const MOST = 28;
const STEP = `#version 300 es
precision highp float; uniform sampler2D uOld, uMask; uniform vec2 uCss, uSize; uniform vec4 uSeg[${MOST}]; uniform vec2 uAdd[${MOST}]; uniform int uMany; uniform float uDt, uPull, uFill, uDry, uSeed, uPour; uniform vec4 uHand; out vec4 o;
${NOISE}
vec2 S(vec2 p) { return texelFetch(uOld, ivec2(clamp(p, vec2(0.), uSize - 1.)), 0).rg; }
// The glass isn't even: some streaks are slippery, some hold on.
float slip(vec2 p) { return .22 + 1.25 * pow(noise(vec2(p.x * .085, p.y * .012) + uSeed), 1.6) + .35 * noise(p * .2); }
float runs(float h, vec2 p) { float s = slip(p), hold = .19 - .05 * s; return min(max(h - hold, 0.) * h * uPull * s, h * .42); }
float side(float a, float b) { float hi = max(a, b), lo = min(a, b); return (b - a) * .13 * smoothstep(.05, .5, hi) * (lo < .03 ? smoothstep(.3, .75, hi) : 1.); }
void main() {
  vec2 p = floor(gl_FragCoord.xy), c = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y) / uSize * uCss, at = p;
  // A hand on the glass drags the blood along.
  vec2 to = c - uHand.xy; float near = exp(-dot(to, to) / 2600.); vec2 drag = uHand.zw * near / uCss * uSize; if (dot(drag, drag) > .04) at = p - vec2(drag.x, -drag.y);
  vec2 s = dot(drag, drag) > .04 ? texture(uOld, (at + .5) / uSize).rg : S(p); float h = s.r, u = S(p + vec2(0., 1.)).r, d = S(p - vec2(0., 1.)).r, l = S(p - vec2(1., 0.)).r, r = S(p + vec2(1., 0.)).r;
  float n = h - runs(h, p) + (p.y < uSize.y - 1. ? runs(u, p + vec2(0., 1.)) : 0.) + side(h, l) + side(h, r) + side(h, u) * .6 + side(h, d) * .6;
  for (int i = 0; i < uMany; i++) { vec2 a = uSeg[i].xy, v = uSeg[i].zw - a, q = c - a; float t = clamp(dot(q, v) / max(dot(v, v), .001), 0., 1.), e = length(q - v * t) / uAdd[i].x; if (e < 1.) n = max(n, min(n + uAdd[i].y * .5, uAdd[i].y * (1. - e * e))); }
  if (uPour > 0. && p.y > uSize.y - 4.) n = max(n, uPour * smoothstep(.42, .75, noise(vec2(c.x * .013, uSeed * 7.)) * .7 + .3 * noise(vec2(c.x * .05, uSeed))));
  if (uFill > 0.) { float m = texture(uMask, c / uCss).r; n = max(n, m * uFill); }
  n = max(0., n - uDt * uDry * (.03 + .16 * (1. - smoothstep(.0, .3, n)))); n = min(n, 1.6);
  o = vec4(n, max(s.g - uDt * uDry * .17, min(1., n * 4.)), 0., 1.);
}`;
export function film(gl) {
  const step = program(gl, STEP); let old = target(gl), now = target(gl), w, h, W, H, list = [], calmFor = 9, seed = Math.random() * 50;
  const me = { get tex() { return old.tex[0]; }, get size2() { return [w, h]; }, quiet: true,
    size(a, b) { W = a; H = b; const k = Math.min(.42, 620 / Math.max(a, b)); w = Math.round(a * k); h = Math.round(b * k); old.size(w, h); now.size(w, h); },
    clear() { for (const t of [old, now]) { t.into(); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); } },
    // Puts blood on the glass along a line.
    put(x1, y1, x2, y2, r, much = 1) { if (list.length < 400) list.push([x1, y1, x2, y2, r, much]); },
    run(dt, { mask, fillWith = 0, pour = 0, hand = [0, 0, 0, 0], pull = 1, dry = 1, steps = 7 }) {
      if (list.length || pour || fillWith || Math.hypot(hand[2], hand[3]) > 2) calmFor = 0; else calmFor += dt; if (calmFor > 14) return;
      const now12 = list.splice(0, MOST), seg = new Float32Array(MOST * 4), add = new Float32Array(MOST * 2); now12.forEach((q, i) => { seg.set(q.slice(0, 4), i * 4); add.set(q.slice(4), i * 2); });
      step.use(); bind(gl, 1, mask); step.set({ uOld: { i: 0 }, uMask: { i: 1 }, uCss: [W, H], uSize: [w, h], uDt: dt / steps, uPull: 1.15 * pull, uDry: dry, uSeed: seed }); gl.uniform4fv(step.u('uSeg[0]'), seg); gl.uniform2fv(step.u('uAdd[0]'), add);
      for (let i = 0; i < steps; i++) { now.into(); bind(gl, 0, old.tex[0]); gl.uniform1i(step.u('uMany'), i ? 0 : now12.length); step.set({ uHand: i ? [0, 0, 0, 0] : hand, uFill: i ? 0 : fillWith, uPour: pour }); fill(gl); [old, now] = [now, old]; }
    } };
  return me;
}
