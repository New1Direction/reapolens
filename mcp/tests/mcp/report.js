import { call } from './core.js';
import { run } from '../rig.mjs';
export const buildReportHtml = (report, stamp = '1/2/2026, 3:04:05 PM') => call('buildReportHtml', report, stamp);
export async function attachHtmlReport(kind, id, data, args = {}) {
  const out = await run('report', { kind, id, data, args });
  // Unchanged data crosses a process boundary, so hand back the caller's own object.
  return out.report ? out : JSON.stringify(out) === JSON.stringify(data) ? data : out;
}
