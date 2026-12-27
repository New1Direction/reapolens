import { settings } from '../rig.mjs';
export function ghOpts() {
  const { githubToken } = settings();
  return githubToken ? { githubToken } : {};
}
