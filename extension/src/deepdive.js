// Deep Dive — a multi-stage repo analysis: Atomic Deconstruction (semantic
// chunking of the source) → Causal Lineage (how the atoms relate) → Feynman
// Validation (explain-it-simply + gaps + self-test + confidence). Each stage is
// its own AI call, chained, fed the previous stage's output.
// Implemented in Blood: core/deepdive.blood.
import { call } from './core/bridge.js';
import { decodeBase64 } from './base64.js';

const MAX_TREE_PATHS = 200;

const MAX_FILE_CHARS = 2500;

/** Extract the first JSON object from a model response (tolerates code fences). */
export function extractJsonObject(rawText) {
  return call('deepdive.extractJsonObject', rawText);
}

async function ghJson(url, opts = {}) {
  const headers = { Accept: 'application/vnd.github+json' };
  // Optional: lifts the 60/hr anonymous GitHub limit. The extension passes no token.
  if (opts.githubToken) headers.Authorization = `Bearer ${opts.githubToken}`;
  const r = await fetch(url, { headers });
  if (!r.ok) throw new Error(`GitHub ${r.status} for ${url}`);
  return r.json();
}

/** Pick the most revealing files present in the tree, priority list first. */
export function selectKeyFiles(paths) {
  return call('deepdive.selectKeyFiles', paths);
}

/**
 * Fetch a repo's file tree + a handful of key files.
 * Returns { tree: string[], files: [{path, content}], degraded: boolean }.
 * Only GitHub fetches real source; other platforms return a degraded result.
 */
export async function fetchSource(platform, repoId, opts = {}) {
  if (platform !== 'github') return { tree: [], files: [], degraded: true };

  const meta = await ghJson(`https://api.github.com/repos/${repoId}`, opts);
  const branch = meta.default_branch || 'main';
  const treeRes = await ghJson(
    `https://api.github.com/repos/${repoId}/git/trees/${branch}?recursive=1`,
    opts
  );
  const allPaths = (treeRes.tree || []).filter((e) => e.type === 'blob').map((e) => e.path);
  const tree = allPaths.slice(0, MAX_TREE_PATHS);

  const keyPaths = selectKeyFiles(allPaths);
  const files = [];
  for (const path of keyPaths) {
    try {
      const data = await ghJson(
        `https://api.github.com/repos/${repoId}/contents/${encodeURIComponent(path).replace(/%2F/g, '/')}`,
        opts
      );
      if (data.encoding === 'base64' && data.content) {
        const content = decodeBase64(data.content).slice(0, MAX_FILE_CHARS);
        files.push({ path, content });
      }
    } catch {
      // Skip files we can't read; the tree alone still informs the analysis.
    }
  }
  return { tree, files, degraded: files.length === 0 && tree.length === 0 };
}

/** A compact "measured facts" block for the atoms prompt; '' when no runner facts. */
export function factsBlock(facts) {
  return call('deepdive.factsBlock', facts);
}

export function buildAtomsPrompt(repoData, source, facts) {
  return call('deepdive.buildAtomsPrompt', repoData, source, facts);
}

export function parseAtoms(rawText) {
  return call('deepdive.parseAtoms', rawText);
}

export function buildLineagePrompt(atoms) {
  return call('deepdive.buildLineagePrompt', atoms);
}

export function parseLineage(rawText) {
  return call('deepdive.parseLineage', rawText);
}

export function buildFeynmanPrompt(repoData, atoms, lineage) {
  return call('deepdive.buildFeynmanPrompt', repoData, atoms, lineage);
}

export function parseFeynman(rawText) {
  return call('deepdive.parseFeynman', rawText);
}
