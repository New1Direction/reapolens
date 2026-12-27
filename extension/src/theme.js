// Implemented in Blood: core/store.blood.
import { call } from './core/bridge.js';

export const DEFAULT_THEME = call('theme.DEFAULT_THEME');

export const THEMES = call('theme.THEMES');

export function applyTheme(key) {
  const theme = call('theme.resolve', key);
  document.documentElement.setAttribute('data-theme', theme);
  return theme;
}

export async function initTheme() {
  const { theme } = await chrome.storage.local.get('theme');
  return applyTheme(theme ?? DEFAULT_THEME);
}

export async function saveTheme(key) {
  const theme = applyTheme(key);
  await chrome.storage.local.set({ theme });
  return theme;
}
