// Documentation Quality — scores a repo's documentation completeness and
// developer-experience quality. One AI call, uses the README + file tree.
// Core question: "Can I use this without reading the source?"
// Implemented in Blood: core/lens_views.blood.
import { call } from './core/bridge.js';

export const DOCS_GRADES = call('docs-quality.DOCS_GRADES');

export const DOCS_VERDICTS = call('docs-quality.DOCS_VERDICTS');

export function buildDocsQualityPrompt(repoData, source) {
  return call('docs-quality.buildDocsQualityPrompt', repoData, source);
}

export function parseDocsQuality(rawText) {
  return call('docs-quality.parseDocsQuality', rawText);
}
