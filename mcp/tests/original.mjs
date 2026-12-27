// Starts the original MCP server (Node) with its network and name lookups replaced by the relay.
// Preloaded with `node --import`; the original's files run unchanged.
import dns from 'node:dns/promises';
import { syncBuiltinESMExports } from 'node:module';

const real = globalThis.fetch;
globalThis.fetch = (url, init = {}) =>
  real(process.env.RELAY_URL, { ...init, redirect: 'manual', headers: { ...init.headers, 'x-relay-url': encodeURIComponent(String(url)) } });
dns.lookup = async (host) => {
  if (host.endsWith('.gone.test')) return [];
  const public_ = { address: '93.184.216.34', family: 4 };
  return host.endsWith('.private.test') ? [public_, { address: '10.0.0.7', family: 4 }] : [public_];
};
syncBuiltinESMExports();
