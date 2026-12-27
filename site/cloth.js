// The reaper: a hood with nobody in it. This finds the cloth and its light; world.js prints it.
import { program, target, fill } from './gl.js';
const CLOTH = `#version 300 es
precision highp float;
uniform vec2 uCenter; uniform float uUnit, uTime; uniform vec2 uLook; uniform float uBow;
out vec4 o;
mat2 rot(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
float smax(float a, float b, float k) { return -smin(-a, -b, k); }
float egg(vec3 p, vec3 r) { float a = length(p / r), b = length(p / (r * r)); return a * (a - 1.) / b; }

vec3 turned(vec3 p) {
  float w = smoothstep(-1.7, -.3, p.y);
  p.xz *= rot(uLook.x * .2 * w);
  p.y += .55; p.yz *= rot((-uLook.y * .2 + uBow) * w); p.y -= .55;
  return p;
}
// Two eggs that meet in a seam: the pointed arch of a church window.
float arch(vec3 p, float c, vec3 r, float k) { return smax(egg(p - vec3(c, 0., 0.), r), egg(p + vec3(c, 0., 0.), r), k); }
float face(vec3 q) { return arch(q - vec3(0., -.14, .95), .3, vec3(.98, 1.0, 1.02), .08); }
float shell(vec3 q) { float up = max(q.y, 0.); q.z += .24 * up * up; q.x -= .07 * up * up; return arch(q - vec3(0., 0., -.24), .4, vec3(1.36, 1.46, 1.1), .12); }
float cloth(vec3 p) {
  vec3 q = turned(p);
  float a = atan(q.x, q.z + .25), hole = face(q);
  float hood = shell(q);
  float hang = smoothstep(1.3, -1., q.y);
  hood += (.02 * sin(a * 9. + q.y * 1.7 + sin(q.y * 2.3) * .7) + .008 * sin(a * 21. - q.y * 3.)) * (.25 + hang) * smoothstep(1.6, .7, q.y);
  // The hem, then the place where a face should be.
  hood -= .055 * exp(-hole * hole * 90.);
  // The cloak: narrow at the throat, quickly wide, heavy folds that breathe.
  float d = max(-.72 - p.y, 0.);
  float r = .78 + 1.25 * (1. - exp(-d * 1.35)) + d * .16;
  float b = atan(p.x, p.z * 1.3);
  float fold = sin(b * 10. + sin(d * 1.1 + b * 2.) * .7 + uTime * .16) * .62 + sin(b * 19. - d * .8 - uTime * .11) * .24;
  float cloak = (length(vec2(p.x, p.z * 1.32 + .1)) - r - fold * (.015 + .105 * min(d, 1.5))) * .58;
  cloak = smax(cloak, p.y + .72, .3);
  return smax(smin(hood, cloak, .34), -hole, .05);
}
vec3 normal(vec3 p) {
  vec2 e = vec2(.004, -.004);
  return normalize(e.xyy * cloth(p + e.xyy) + e.yyx * cloth(p + e.yyx) + e.yxy * cloth(p + e.yxy) + e.xxx * cloth(p + e.xxx));
}
void main() {
  vec2 uv = (gl_FragCoord.xy - uCenter) / uUnit;
  vec3 ro = vec3(0., 0., 8.), rd = normalize(vec3(uv, 0.) - ro);
  float z = 5.6, near = 9.; bool hit = false; vec3 p;
  if (abs(uv.x) < 1.25 + max(-uv.y, 0.) * 1.6 && uv.y < 2.2) {
    for (int i = 0; i < 64; i++) {
      p = ro + rd * z; float d = cloth(p); near = min(near, d);
      if (d < .0025) { hit = true; break; }
      z += d * .86; if (z > 11.) break;
    }
  }
  if (!hit) { o = vec4(1. - smoothstep(0., 1.6 / uUnit, near), .0, 0., 0.); return; }
  vec3 n = normal(p), q = turned(p);
  float hole = face(q), skin = shell(q), inside = smoothstep(-.09, -.13, skin) * smoothstep(.06, .03, hole);
  float key = max(dot(n, normalize(vec3(-.7, .56, .44))), 0.);
  float edge = pow(1. - max(n.z, 0.), 3.) * smoothstep(.15, .8, n.x);
  float crease = clamp(cloth(p + n * .2) / .2, 0., 1.);
  float lum = 1.12 * pow(key, 1.9) * mix(.12, 1., crease * crease) + .3 * edge;
  lum *= 1. - .94 * smoothstep(-.95, -1.95, p.y + abs(p.x) * .12);
  lum *= smoothstep(.12, .62, length((p.xy - vec2(0., -1.12)) * vec2(.8, 1.)));
  // The lens lights the hem and nothing else.
  vec3 l = vec3(uLook * .1, .5) - p; float lit = max(dot(n, normalize(l)), 0.) / (1. + dot(l, l) * 3.);
  lit *= smoothstep(-.13, -.03, skin) * smoothstep(.1, .02, hole) * smoothstep(-1.02, -.8, p.y);
  o = vec4(1., lum * (1. - inside), (p.y * .94 + p.z * .42), lit);
}`;
export function cloth(gl) {
  const run = program(gl, CLOTH), to = target(gl); let W, H, less = .5;
  const me = { get tex() { return to.tex[0]; }, size(w, h) { W = w; H = h; const k = Math.min(less, 760 / Math.max(w, h)); to.size(Math.round(w * k), Math.round(h * k)); }, coarser() { less = .3; me.size(W, H); },
    draw({ x, y, unit, look, time, bow }) { const k = to.w / W; to.into(); run.use(); run.set({ uCenter: [x * k, to.h - y * k], uUnit: unit * k, uTime: time, uLook: look, uBow: bow }); fill(gl); } };
  return me;
}
