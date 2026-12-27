// The bridge to RepoLen's Blood core (core/*.blood, compiled to WebAssembly).
//
// Every ported module keeps RepoLens's file name and exports; each export calls
// `call('module.function', ...args)`. Arguments travel as a JSON array, results come back
// as JSON or plain text. The module is instantiated synchronously so it works in extension pages, the
// MV3 service worker (no top-level await there) and Node tests alike.
import { WASM_BASE64 } from './wasm-bytes.js';

const enc = new TextEncoder();
const dec = new TextDecoder();
const module = new WebAssembly.Module(decode(WASM_BASE64));

/** Base64 to bytes. Every page and every service worker wake pays for this, so no callbacks. */
function decode(base64) {
  if (Uint8Array.fromBase64) return Uint8Array.fromBase64(base64);
  const text = atob(base64);
  const out = new Uint8Array(text.length);
  for (let i = 0; i < out.length; i++) out[i] = text.charCodeAt(i);
  return out;
}

// Text results (markup, prompts) come back as they are, behind this byte; see `as_text` in core/js.blood.
const PLAIN = '\u0001';

let inst = null;
let result = null;

function mem() {
  return new Uint8Array(inst.exports.memory.buffer);
}

// Function names, encoded once per instance: name -> [ptr, len].
let names = new Map();
function nameOf(name) {
  if (!names.has(name)) names.set(name, put(name));
  return names.get(name);
}

function start() {
  names = new Map();
  inst = new WebAssembly.Instance(module, {
    env: {
      rl_host_result(ptr, len) {
        const p = ptr >>> 0;
        result = dec.decode(mem().subarray(p, p + (len >>> 0)));
      },
    },
  });
  inst.exports.__wasm_call_ctors?.();
}
start();

function put(text) {
  const b = enc.encode(text);
  const n = Math.max(1, b.length);
  const p = inst.exports.blood_alloc(n, 16) >>> 0;
  if (p === 0) throw new Error('RepoLen core: out of memory');
  mem().set(b, p);
  return [p, b.length, n];
}

// JSON.stringify writes half of a cut emoji as a lone \udXXX escape, which strict UTF-8 JSON
// can't carry. Such strings are repaired (U+FFFD) before they cross.
const LONE_SURROGATE = /\\ud[89a-f]/i;
function encodeArgs(args) {
  const json = JSON.stringify(args);
  if (!LONE_SURROGATE.test(json)) return json;
  return JSON.stringify(args, (_, v) => (typeof v === 'string' ? v.toWellFormed() : v));
}

/** Calls a ported function in the Blood core. Throws an Error where v3's function threw. */
export function call(name, ...args) {
  const [np, nl] = nameOf(name);
  const [ip, il, ia] = put(encodeArgs(args));
  result = null;
  let rc;
  try {
    rc = inst.exports.rl_call(np, nl, ip, il);
  } catch (err) {
    // A trap leaves the instance in an unknown state: start a fresh one.
    start();
    throw new Error(`RepoLen core trapped in ${name}: ${err.message}`);
  }
  inst.exports.blood_free(ip, ia);
  if (rc === 1) throw new Error(`RepoLen core: no such function ${name}`);
  if (rc === 3) throw new Error(result);
  if (rc !== 0) throw new Error(`RepoLen core: ${name} failed (${rc})`);
  if (!result) return undefined;
  return result[0] === PLAIN ? result.slice(1) : JSON.parse(result);
}
