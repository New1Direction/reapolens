// Runs the native test server and plays the internet for it: every request it makes comes here
// and is answered by a `fetch`-shaped function.
import { createServer } from 'node:http';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const SERVER = fileURLToPath(new URL('.build/server', import.meta.url));

/** Answers relayed requests with `answer(url, init)`, which returns what `fetch` would. */
export async function relay(answer) {
  const seen = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const url = decodeURIComponent(req.headers['x-relay-url'] || '');
    const headers = Object.fromEntries(
      req.rawHeaders.flatMap((k, i, all) => (i % 2 ? [] : [[k, all[i + 1]]])).filter(([k]) => k.toLowerCase() !== 'x-relay-url')
    );
    const init = { method: req.method, headers, ...(chunks.length ? { body: Buffer.concat(chunks).toString() } : {}) };
    seen.push({ url, ...init });
    try {
      const r = await answer(url, init);
      if (r === 'hang') return;
      if (r === 'drop' || !r) return req.socket.destroy();
      const status = r.status ?? (r.ok === false ? 404 : 200);
      const body = r.bytes ?? (r.text ? await r.text() : r.json ? JSON.stringify(await r.json()) : '');
      const kind = r.headers?.get?.('content-type') ?? 'application/json';
      const extra = {};
      for (const k of ['location', 'content-length']) if (r.headers?.get?.(k)) extra[k] = r.headers.get(k);
      res.writeHead(status, { 'content-type': kind, ...extra });
      res.end(body);
    } catch {
      req.socket.destroy();
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    seen,
    close() {
      server.closeAllConnections();
      server.close();
    },
  };
}

// Never the shelf, the notes or the TypeSafe key of whoever runs the tests.
const NOBODYS = { REPOLEN_HOME: join(tmpdir(), `repolens-tests-${process.pid}`), REPOLEN_NO_NOTES: '1', CLAUDE_PROJECT_DIR: '', TYPESAFE_API_KEY: '', REPOLEN_NO_JEV: '1' };
const environment = (extra) => ({ ...process.env, REPOLENS_MCP_OPEN_REPORT: '0', ...NOBODYS, ...extra });

/** Runs one of the test server's commands and returns its parsed answer. */
export async function run(command, input, answer) {
  const net = await relay(answer);
  try {
    const p = spawn(SERVER, [command], { env: environment({ RELAY_URL: net.url }), stdio: 'pipe' });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => (out += d));
    p.stderr.on('data', (d) => (err += d));
    p.stdin.end(JSON.stringify(input));
    const [code] = await once(p, 'close');
    if (code !== 0) throw new Error(err.trim() || `test server exited with ${code}`);
    return JSON.parse(out);
  } finally {
    net.close();
  }
}

export const settings = () => JSON.parse(spawnSync(SERVER, ['settings'], { env: environment() }).stdout.toString());

/** An MCP client over stdio, for this server or the original one. */
export function client(command, args, env) {
  const p = spawn(command, args, { env, stdio: 'pipe' });
  const waiting = new Map();
  const lines = [];
  let buf = '';
  let id = 0;
  p.stderr.resume();
  p.stdin.on('error', () => {});
  p.stdout.setEncoding('utf8');
  p.stdout.on('data', (d) => {
    buf += d;
    for (let i; (i = buf.indexOf('\n')) >= 0; buf = buf.slice(i + 1)) {
      const m = JSON.parse(buf.slice(0, i));
      lines.push(m);
      waiting.get(m.id)?.(m);
      waiting.delete(m.id);
    }
  });
  const closed = once(p, 'close').then(([code]) => {
    for (const done of waiting.values()) done({ gone: true, code });
    return code;
  });
  const send = (m) => p.stdin.write(typeof m === 'string' ? m : JSON.stringify(m) + '\n');
  const ask = (method, params) => {
    const n = ++id;
    return new Promise((done) => {
      waiting.set(n, done);
      send({ jsonrpc: '2.0', id: n, method, ...(params === undefined ? {} : { params }) });
    });
  };
  return {
    process: p, lines, send, ask, closed,
    call: async (name, a) => (await ask('tools/call', { name, arguments: a })).result,
    hello: async (version = '2025-06-18') => {
      const r = await ask('initialize', { protocolVersion: version, capabilities: {}, clientInfo: { name: 'test', version: '1' } });
      send({ jsonrpc: '2.0', method: 'notifications/initialized' });
      return r.result;
    },
    end: () => (p.stdin.end(), closed),
  };
}

/** A connected client for the Blood server, with `answer` as its internet. */
export async function start(answer, env = {}) {
  const net = await relay(answer);
  const c = client(SERVER, ['mcp'], environment({ RELAY_URL: net.url, ...env }));
  return { ...c, seen: net.seen, stop: async () => { const code = await c.end(); net.close(); return code; } };
}

/** Calls one tool and returns its data, or throws its error the way the original's functions do. */
export async function tool(name, args) {
  const c = await start((url, init) => global.fetch(url, init));
  try {
    await c.hello();
    const r = await c.call(name, args);
    if (r.isError) throw new Error(r.content[0].text.replace(`${name} failed: `, ''));
    return r.structuredContent;
  } finally {
    await c.stop();
  }
}
