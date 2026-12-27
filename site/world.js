// Everything you see, in one picture: the dark, the code, the reaper, the letters, and the blood that runs over them.
import { program, bind, fill, smooth, NOISE } from './gl.js';
const LOOK = `#version 300 es
precision highp float; precision highp int;
uniform sampler2D uFilm, uCloth, uMask, uCode, uWall, uAtlas, uShot;
uniform vec2 uRes, uCss, uCell, uFilmSize, uLook, uHand, uFind; uniform vec4 uHood, uEye, uFrame; uniform vec3 uBall[6];
uniform float uT, uDot, uOpen, uLight, uFront, uWound, uFall, uKeep, uSharp, uPool, uMix, uGlow, uBalls, uLock, uStain, uClear, uWritten, uMarks, uEdge; uniform int uFrom, uTo; out vec4 o;
${NOISE}
const vec3 INK = vec3(.018, .008, .01), DARK = vec3(.2, .01, .028), RED = vec3(.69, .035, .075), HOT = vec3(1., .17, .1), BONE = vec3(.955, .91, .87), BLUE = vec3(.3, .55, 1.);
float b2(vec2 a) { a = floor(a); return fract(a.x * .5 + a.y * a.y * .75); }
float b4(vec2 a) { return b2(.5 * a) * .25 + b2(a); }
float b8(vec2 a) { return b4(.5 * a) * .25 + b2(a); }
vec3 ladder(float i) { return i < .5 ? INK : i < 1.5 ? DARK : i < 2.5 ? RED : i < 3.5 ? HOT : BONE; }
vec3 tone(float v, float th) { v = clamp(v, 0., 4.); return ladder(floor(v) + step(th + .004, fract(v))); }
float glyph(float code, vec2 f) { return texture(uAtlas, (vec2(mod(code, 16.), floor(code / 16.)) + clamp(f, .01, .99)) / vec2(16., 8.)).r; }
float letter(sampler2D t, vec2 cell) { ivec2 s = textureSize(t, 0); return floor(texelFetch(t, ivec2(mod(cell, vec2(s))), 0).r * 255. + .5); }
float band(float d, float at, float w, float aa) { return 1. - smoothstep(w - aa, w + aa, abs(d - at)); }
vec2 up(vec2 c) { return vec2(c.x, uCss.y - c.y) / uCss; }
vec3 mask(vec2 c) { ivec2 s = textureSize(uMask, 0); vec2 q = c / uCss; if (q.x < 0. || q.y < 0. || q.x >= 1. || q.y >= 1.) return vec3(0.); return step(.5, texelFetch(uMask, ivec2(q * vec2(s)), 0).rgb); }

vec3 hall(vec2 c) {
  vec2 d = floor(c / uDot), q = (d + .5) * uDot, u = vec2(q.x - uHood.x, uHood.y - q.y) / uHood.z; float th = b8(d), y = q.y / uCss.y;
  float r = length((u - vec2(0., .15)) * vec2(.86, 1.)) + .55 * (noise(q * .011 + vec2(0., uT * .12)) - .5);
  float v = 2.1 * smoothstep(uGlow, uGlow * .42, r), lick = fbm(vec2(q.x * .0085, q.y * .0055 + uT * .6)); v = max(v, 3.4 * smoothstep(.42, 1.25, lick + (y - .72) * 1.25)); v *= uLight;
  vec3 col = tone(v, th); vec2 cell = floor(c / uCell), f = fract(c / uCell); float near = exp(-dot(c - uHand, c - uHand) / 26000.);
  float g = glyph(letter(uCode, cell), f) * uLight; col = mix(col, v > 1.25 ? mix(DARK, INK, .5) : mix(RED * .62, HOT, near), g * (v > 1.25 ? .5 + .4 * near : .9));
  vec3 m = mask(c); col = mix(col, INK, m.g); col = mix(col, BONE, m.b);
  if (uFront < .5) col = mix(col, BONE, m.r);
  return col;
}
vec3 reaper(vec2 c) {
  vec3 col = hall(c); vec2 d = floor(c / uDot), q = (d + .5) * uDot; float th = b8(d); vec4 k = texture(uCloth, up(q)); vec2 u = vec2(c.x - uHood.x, uHood.y - c.y) / uHood.z; float px = uCss.x / uRes.x / uHood.z;
  if (k.x > .5) {
    vec2 cell = floor(c / uCell); float kc = texture(uCloth, up((cell + .5) * uCell)).y, g = glyph(letter(uWall, cell), fract(c / uCell));
    vec3 s = tone(min(k.y * 3.3, 3.) * uLight, th); s = mix(s, RED * .8, g * smoothstep(.012, .06, kc) * (1. - smoothstep(.16, .34, kc)) * uLight); s = mix(s, BLUE, step(th + .02, clamp(k.w * 2.4, 0., .95)) * uOpen); col = s;
  }
  float lid = 1. - smoothstep(-px, px, abs(u.y) - .5 * max(uOpen, .001)); vec2 a = u - uLook * vec2(.09, .06), b = u - uLook * vec2(.13, .1), e = u - uLook * vec2(.17, .14);
  col = mix(col, BONE, band(length(a), .345, .058, px) * lid); col = mix(col, BLUE, band(length(b), .185, .046, px) * lid); col = mix(col, BONE, (1. - smoothstep(.06 - px, .06 + px, length(e))) * lid);
  if (uFront > .5) col = mix(col, BONE, mask(c).r);
  return col;
}
// A whole project, written out in the names of its own parts. The eye reads it, one part stays, the rest falls.
vec3 wall(vec2 c) {
  vec2 e = c - uEye.xy; float l = length(e), in_ = step(l, uEye.z), px = uCss.x / uRes.x; vec2 s = in_ > .5 ? uEye.xy + e * mix(1., .6, uEye.w) : c, cell = floor(s / uCell);
  bool found = cell.y == uFind.y && cell.x >= uFind.x && cell.x < uFind.x + 18.; float col_ = hash(vec2(cell.x, 3.)), drop = uFall * uFall * (1.08 + 1.5 * col_) * uCss.y; vec2 t = s;
  if (!found) { t.y -= drop; cell = floor(t / uCell); if (cell.y == uFind.y && cell.x >= uFind.x && cell.x < uFind.x + 18.) cell.y = -9.; }
  float g = cell.y < 0. ? 0. : glyph(letter(uWall, cell), fract(t / uCell)), shine = .3 + .3 * noise(cell * .09 + uT * .25); vec3 ink = mix(RED * shine * 1.5, HOT, uFall * .8);
  if (found) { g *= uKeep; ink = mix(ink, BONE, uLock); } ink = mix(ink, found ? BONE : mix(RED, HOT, .5), in_); vec3 col = mix(INK, ink, g);
  float ring = uEye.z; col = mix(col, INK, band(l, ring, 9. * step(1., ring), px)); col = mix(col, BONE, band(l, ring, 5. * step(1., ring), px));
  vec3 m = mask(c); return mix(col, BONE, m.r * step(uWound, 0.));
}
vec3 dark(vec2 c) {
  vec2 d = floor(c / uDot), q = (d + .5) * uDot, cell = floor(c / uCell); float th = b8(d), v = 1.25 * smoothstep(.35, 1.15, fbm(q * .0032 + vec2(0., uT * .06)) + .25 * noise(q * .02) - .1);
  vec3 col = tone(v, th); float g = glyph(letter(uWall, cell), fract(c / uCell)); col = mix(col, RED * .34, g * .8 * noise(cell * .06 + uT * .1)); return uMarks > .5 ? mix(col, BONE, mask(c).r) : col;
}
// The app itself comes out of the dots.
vec3 shelf(vec2 c) {
  vec3 col = dark(c) * .7; vec2 f = (c - uFrame.xy) / uFrame.zw; float big = mix(26., 1., uSharp); vec2 p = big > 1.6 ? (floor(c / big) + .5) * big : c, g = (p - uFrame.xy) / uFrame.zw;
  vec2 h = uFrame.zw * .5; float r = uFrame.z * .0095; vec2 q = abs(p - uFrame.xy - h) - h + r; float edge = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r;
  if (edge < .5) { vec3 under = col; vec3 s = textureLod(uShot, g, 0.).rgb; if (uSharp > .985) s = texture(uShot, f).rgb; float l = dot(s, vec3(.3, .55, .15)); vec3 t = tone(max(l - .042, 0.) * 13., b8(floor(c / max(2., big * .5)))); col = mix(t, s, smoothstep(.55, .95, uSharp)); if (big < 1.6) { col = mix(col, BONE, .2 * smoothstep(-2.5, -1., edge)); col = mix(under, col, clamp(.5 - edge, 0., 1.)); } }
  return mix(col, BONE, mask(c).r);
}
vec3 empty(vec2 c) { vec2 cell = floor(c / uCell); float g = glyph(letter(uWall, cell), fract(c / uCell)); return mix(INK, DARK, g * .9 * smoothstep(.35, .8, noise(cell * .07 + uT * .12))); }
vec3 scene(int i, vec2 c) { return i == 0 ? reaper(c) : i == 1 ? wall(c) : i == 2 ? dark(c) : i == 3 ? shelf(c) : empty(c); }
vec3 world(vec2 c) {
  if (uWound > 0.) {
    vec2 A = vec2(1.12, -.06) * uCss, v = vec2(-1.24, .8) * uCss; float L = length(v); vec2 n = vec2(-v.y, v.x) / L; float s = clamp(dot(c - A, v) / (L * L), 0., 1.), arc = sin(3.1416 * s), d = dot(c - A, n) + arc * uCss.y * .2, half_ = uWound * uWound * max(uCss.x, uCss.y) * 1.25 * pow(arc, .5) + 5. * step(.01, uWound) * arc;
    if (abs(d) < half_) return scene(1, c); return scene(0, c - n * sign(d) * half_ * .85);
  }
  if (uFrom == uTo) return scene(uFrom, c);
  // One world melts into the next, from the top down.
  float x = c.x, e = noise(vec2(x * .011, 4.)) * .42 + noise(vec2(x * .045, 9.)) * .12, k = (uMix * 1.75 - e - c.y / uCss.y) / .16; return b8(floor(c / uDot)) < k ? scene(uTo, c) : scene(uFrom, c);
}

vec2 soft(vec2 c) { // the film, without the corners of its small grid
  vec2 p = up(c) * uFilmSize - .5, i = floor(p), f = p - i, w0 = (1. - f) * (1. - f) * (1. - f) / 6., w1 = 2. / 3. - f * f * (2. - f) * .5, w3 = f * f * f / 6., w2 = 1. - w0 - w1 - w3, a = w0 + w1, b = w2 + w3, x = (i - .5 + w1 / a) / uFilmSize, y = (i + 1.5 + w3 / b) / uFilmSize;
  return a.y * (a.x * texture(uFilm, x).rg + b.x * texture(uFilm, vec2(y.x, x.y)).rg) + b.y * (a.x * texture(uFilm, vec2(x.x, y.y)).rg + b.x * texture(uFilm, y).rg);
}
float smin(float a, float b, float k) { float h = max(k - abs(a - b), 0.) / k; return min(a, b) - h * h * k * .25; }
vec2 blood(vec2 c) {
  vec2 s = soft(c);
  if (uPool > 0.) { float y = uCss.y * (1.03 - uPool) + 10. * sin(c.x * .007 + uT * 1.3) + 6. * sin(c.x * .019 - uT * 1.8), t = clamp((c.y - y) / 60., 0., 1.); s.r = max(s.r, sqrt(1. - (1. - t) * (1. - t)) * 1.1); }
  if (uBalls > 0.) { float d = 1e4; for (int i = 0; i < 6; i++) if (uBall[i].z > 1.) { vec2 q = c - uBall[i].xy; float a = atan(q.y, q.x), r = uBall[i].z * (1. + .035 * sin(a * 3. + uT * 1.1 + float(i) * 2.) + .025 * sin(a * 2. - uT * .8 + float(i))); d = smin(d, length(q) - r, 70.); }
    float t = clamp(-d / 85., 0., 1.); s.r = max(s.r, sqrt(1. - (1. - t) * (1. - t)) * 1.25); }
  return s;
}
void main() {
  vec2 c = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y) / uRes * uCss, s = blood(c); float h = s.r; vec2 g = vec2(blood(c + vec2(1.5, 0.)).r - h, blood(c + vec2(0., 1.5)).r - h) / 1.5;
  float w = max(fwidth(h), .004), a = smoothstep(.13 - w, .13 + w, h); vec3 col = world(c - g * 260. * a);
  // What the blood leaves behind: first dots, then the names of parts, then nothing.
  float st = s.g * uStain, L = texture(uMask, c / uCss).r; if (a < 1. && st > .01 && (uClear < .5 || L < .5) && !(uFrom == 0 && uTo == 0 && uWound <= 0. && uOpen > .1 && length(vec2(c.x - uHood.x, uHood.y - c.y) / uHood.z - uLook * vec2(.09, .06)) < .41)) {
    float th = b8(floor(c / uDot)); vec3 dry = col; dry = mix(dry, st > .8 ? RED : RED * .8, step(th, (st - .42) * 1.9)); vec2 cell = floor(c / uCell); float sc = soft((cell + .5) * uCell).g * uStain;
    if (sc < .62) { float ink = glyph(letter(uWall, cell), fract(c / uCell)); dry = mix(dry, mix(RED, HOT, sc), ink * step(.06 + .5 * hash(cell + 7.), sc + .12)); } col = mix(dry, col, a);
  }
  if (a > 0.) {
    vec3 n = normalize(vec3(-g * 15., 1.)); float deep = 1. - exp(-h * 2.3); vec3 seen = col * vec3(.95, .1, .12) + vec3(.02, 0., 0.), body = mix(vec3(.24, .0, .016), vec3(.74, .018, .045), smoothstep(.25, 1., n.z) * .75 + .25 * smoothstep(.1, .9, h)), wet = mix(seen, body, deep * .86);
    // Names drift inside it.
    vec2 q = c - g * 420. + vec2(0., -uT * 9.), cell = floor(q / uCell); float g2 = glyph(letter(uWall, cell), fract(q / uCell)) * smoothstep(.55, 1.05, h) * smoothstep(.45, .75, noise(cell * .08)); wet = mix(wet, wet * .42, g2 * .8);
    wet += vec3(.95, .12, .1) * pow(1. - n.z, 2.2) * .55 * smoothstep(.2, -.6, n.y); float hi = max(dot(n, normalize(vec3(-.34, -.62, .82))), 0.); wet = mix(wet, vec3(1., .9, .87), smoothstep(.965, .985, hi) * .92); wet += vec3(1., .35, .3) * .35 * smoothstep(.86, .97, hi);
    wet *= mix(.35, 1., smoothstep(.13, .3, h));
    // Written words: the letters are fresh blood, what runs out of them is old and dark.
    if (uWritten > 0.) {
      float edge = L - texture(uMask, (c - uEdge * vec2(1., 1.35)) / uCss).r, sunk = uPool > 0. ? smoothstep(-6., 46., c.y - uCss.y * (1.03 - uPool)) : 0., under = L - texture(uMask, (c + uEdge * vec2(1.3, 2.2)) / uCss).r, wave = noise(vec2(c.x * .012, c.y * .02 - uT * .5)), shine = smoothstep(.62, .7, wave) * (1. - smoothstep(.72, .8, wave));
      vec3 fresh = mix(vec3(.7, .014, .04), vec3(.95, .05, .07), smoothstep(.2, .85, wave)) + vec3(1., .5, .45) * shine * .35; fresh = mix(fresh, vec3(1., .62, .55), smoothstep(.3, .9, edge) * .8); fresh *= 1. - .55 * smoothstep(.2, .9, under);
      wet = mix(wet, mix(wet * mix(.5, 1., sunk), mix(fresh, wet * 1.25, sunk * .85), smoothstep(.4, .6, L)), uWritten);
    }
    col = mix(col, wet, a);
  }
  o = vec4(col, 1.);
}`;
export function world(gl, shot) {
  const look = program(gl, LOOK), tex = Object.fromEntries(['mask', 'code', 'wall', 'atlas', 'shot'].map(k => [k, gl.createTexture()])), hard = () => { smooth(gl); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST); };
  const picture = (t, p) => { bind(gl, 7, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, p); };
  picture(tex.shot, new ImageData(1, 1)); smooth(gl);
  return { tex,
    shot(p) { picture(tex.shot, p); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); },
    mask(p) { picture(tex.mask, p); smooth(gl); },
    letters(name, cols, rows, bytes) { bind(gl, 7, tex[name]); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, cols, rows, 0, gl.RED, gl.UNSIGNED_BYTE, bytes); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); hard(); },
    atlas(cell, dpr) {
      const w = Math.round(cell[0] * dpr), h = Math.round(cell[1] * dpr), c = document.createElement('canvas'), g = c.getContext('2d'); c.width = w * 16; c.height = h * 8; g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff'; g.font = `700 ${w / .6}px Commit`; g.textAlign = 'center'; g.textBaseline = 'middle';
      for (let i = 33; i < 127; i++) { g.save(); g.beginPath(); g.rect((i % 16) * w, (i >> 4) * h, w, h); g.clip(); g.fillText(String.fromCharCode(i), (i % 16 + .5) * w, ((i >> 4) + .52) * h); g.restore(); } picture(tex.atlas, c); smooth(gl);
    },
    draw(canvas, film, cloth, all, balls) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, canvas.width, canvas.height); look.use(); [film.tex, cloth.tex, tex.mask, tex.code, tex.wall, tex.atlas, tex.shot].forEach((t, i) => bind(gl, i, t));
      ['uFilm', 'uCloth', 'uMask', 'uCode', 'uWall', 'uAtlas', 'uShot'].forEach((n, i) => gl.uniform1i(look.u(n), i)); gl.uniform1i(look.u('uFrom'), all.from); gl.uniform1i(look.u('uTo'), all.to); const { from, to, ...rest } = all; look.set({ uRes: [canvas.width, canvas.height], uFilmSize: film.size2, ...rest }); gl.uniform3fv(look.u('uBall[0]'), balls); fill(gl);
    } };
}
