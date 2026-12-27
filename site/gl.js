// The few lines of WebGL that every scene shares.
export const INK = [.043, .02, .024], BLOOD = [.659, .059, .11], BONE = [.925, .902, .871], HOT = [1, .42, .1], LENS = [.3, .55, 1];
const QUAD = '#version 300 es\nin vec2 p; void main() { gl_Position = vec4(p, 0., 1.); }';

export const NOISE = `
float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float s = 0., a = .5; for (int i = 0; i < 5; i++) { s += a * noise(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= .5; } return s; }`;

export function open(canvas) {
  const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, powerPreference: 'low-power' });
  if (!gl || !(gl.getExtension('EXT_color_buffer_float') || gl.getExtension('EXT_color_buffer_half_float'))) return null;
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  return gl;
}

export function program(gl, frag, vert = QUAD) {
  const p = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vert], [gl.FRAGMENT_SHADER, frag]]) {
    const s = gl.createShader(kind); gl.shaderSource(s, text); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    gl.attachShader(p, s);
  }
  gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const at = {}, u = n => (at[n] ??= gl.getUniformLocation(p, n));
  // set({ uTime: 1, uLook: [0, 0], uTex: { i: 0 } })
  return { use() { gl.useProgram(p); }, u, set(all) { for (const k in all) { const v = all[k]; if (typeof v === 'number') gl.uniform1f(u(k), v); else if (v.i !== undefined) gl.uniform1i(u(k), v.i); else gl['uniform' + v.length + 'fv'](u(k), v); } } };
}

// A picture to draw into, with one or more layers.
export function target(gl, layers = 1) {
  const f = gl.createFramebuffer(), tex = Array.from({ length: layers }, () => gl.createTexture());
  const me = { f, tex, w: 0, h: 0, size(w, h) {
    me.w = w; me.h = h; gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    tex.forEach((t, i) => {
      gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null); smooth(gl);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0);
    });
    gl.drawBuffers(tex.map((_, i) => gl.COLOR_ATTACHMENT0 + i)); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
  }, into() { gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.viewport(0, 0, me.w, me.h); } };
  return me;
}
export function smooth(gl) { for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
export const bind = (gl, i, t) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); };
export const fill = gl => gl.drawArrays(gl.TRIANGLES, 0, 3);

// Sharp, but never more than about two and a half million dots.
export function fitCanvas(canvas, most = 2.5e6) {
  const w = canvas.clientWidth, h = canvas.clientHeight, d = Math.min(devicePixelRatio || 1, 2, Math.sqrt(most / Math.max(1, w * h)));
  canvas.width = Math.max(2, Math.round(w * d)); canvas.height = Math.max(2, Math.round(h * d)); return d;
}
