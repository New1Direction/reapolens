// Bugs in upstream RepoLens that the port fixes. Each is listed in docs/FULL-PARITY.md.
import { describe, expect, it } from 'vitest';
import { repairGraph } from '../src/repair-graph.js';
import { buildTour } from '../src/tour.js';
import { conceptIndex } from '../src/concepts.js';
import { canonicalModel } from '../src/models.js';
import { compatEndpoint, isAllowedCustomEndpointUrl, isDangerousEndpointUrl } from '../src/providers.js';
import { sparkline } from '../src/snapshots.js';

describe('canvas', () => {
  // Upstream looks the kind up in a plain object and gets Object's constructor function back,
  // which then can't be cloned when the canvas opens.
  it('treats a part of kind "constructor" as a module', () => {
    const { nodes, edges } = repairGraph({
      nodes: [{ id: 'a', kind: 'constructor' }],
      edges: [{ from: 'a', to: 'a', relation: 'constructor' }],
    });
    expect(nodes[0].kind).toBe('module');
    expect(edges[0].rel).toBe('depends-on');
  });

  // Upstream's tour walks onto the missing node and throws.
  it('tours a scene whose edge points at a missing node', () => {
    const nodes = [{ id: 'a', label: 'A', kind: 'module' }];
    const steps = buildTour({ nodes, edges: [{ from: 'a', to: 'gone' }] });
    expect(steps.map((s) => s.nodeIds)).toEqual([['a']]);
  });
});

describe('custom endpoints', () => {
  // Upstream only recognizes ::1, fc/fd and fe80: among IPv6 hosts, and misses a trailing dot,
  // so these all counted as public and could be sent a key.
  it.each([
    'https://[::ffff:127.0.0.1]/v1',
    'https://[::ffff:c0a8:101]/v1',
    'https://[::]/v1',
    'https://[fe90::1]/v1',
    'https://[64:ff9b::a00:1]/v1',
    'https://[2002:7f00:1::]/v1',
    'https://localhost./v1',
    'https://nas.local./v1',
    'https://224.0.0.1/v1',
    'https://255.255.255.255/v1',
  ])('refuses %s', (url) => {
    expect(isDangerousEndpointUrl(url)).toBe(true);
    expect(isAllowedCustomEndpointUrl(url)).toBe(false);
    expect(compatEndpoint('openai', { openaiBaseUrl: url })).toBe('');
  });

  it.each(['https://[2606:4700::1111]/v1', 'https://8.8.8.8/v1', 'https://api.example.com./v1'])(
    'still allows %s',
    (url) => expect(isAllowedCustomEndpointUrl(url)).toBe(true)
  );

  // Lookalike letters (１２７.0.0.1) can stand for a private address, so only xn-- names pass.
  it('refuses hosts with non-ASCII letters, but takes their xn-- form', () => {
    expect(isAllowedCustomEndpointUrl('https://１２７.0.0.1/v1')).toBe(false);
    expect(isAllowedCustomEndpointUrl('https://bücher.example/v1')).toBe(false);
    expect(isAllowedCustomEndpointUrl('https://xn--bcher-kva.example/v1')).toBe(true);
  });
});

describe('names that JavaScript objects already have', () => {
  it('keeps a model called "constructor"', () => {
    expect(canonicalModel('google', 'constructor')).toBe('constructor');
  });

  it('indexes a concept called "constructor"', () => {
    expect(conceptIndex({ x: { repoId: 'a/b', atoms: [{ name: 'constructor' }] } })).toEqual({
      constructor: ['a/b'],
    });
  });
});

describe('sparkline', () => {
  it('escapes the stroke color', () => {
    const svg = sparkline([{ health: 1 }, { health: 2 }], { stroke: '"><script>' });
    expect(svg).not.toContain('<script>');
  });
});
