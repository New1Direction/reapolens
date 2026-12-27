// Export — turn a completed analysis into shareable Markdown, or a self-contained
// HTML report (inline CSS, opens offline). Covers the core scan; on-demand lens
// results live in their tabs and aren't included here.
// Implemented in Blood: core/exporter.blood.
import { call } from './core/bridge.js';

export function toMarkdown(d) {
  return call('exporter.toMarkdown', d);
}

export function toHtml(d) {
  return call('exporter.toHtml', d);
}

export function slugify(s) {
  return call('exporter.slugify', s);
}

/**
 * A compact Slack/Discord-friendly message summarising the repo verdict.
 * Plain text with emoji, ≤280 chars for the header + body, no Markdown links.
 */
export function toSlackPost(d, fitLevel) {
  return call('exporter.toSlackPost', d, fitLevel);
}

/**
 * A concise integration scaffold — drop this into your repo as CLAUDE.md, a
 * Notion page, or an Obsidian note. Includes fit verdict, decision, capabilities,
 * caveats, and a ready-to-edit integration checklist.
 * @param {object} d - analysis payload
 * @param {{ decision?: string, note?: string } | null} [decision] - saved adoption decision
 * @returns {string}
 */
export function toScaffold(d, decision) {
  return call('exporter.toScaffold', d, decision, new Date().toISOString().slice(0, 10));
}
