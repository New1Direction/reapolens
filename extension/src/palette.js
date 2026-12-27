// Command palette — Cmd/K (Mac) or Ctrl+K (Win/Linux) opens a fuzzy-search
// panel over any RepoLens page.
//
// Usage:
//   import { initPalette } from './palette.js';
//   initPalette([
//     { name: 'Open Library', description: 'Browse your saved repos', action: () => ... },
//     { name: 'Run Maintenance', section: 'Lenses', action: () => ... },
//   ]);
//
// Command shape:
//   { name, description?, shortcut?, section?, action }
//   section groups commands under a labelled separator.
//
// Matching and markup are in Blood: core/pages.blood.
import { call } from './core/bridge.js';

/**
 * @param {Array|(() => Array)} commandsOrFn - Static array or a function called each open to get
 *   the current command list. Use a function when the list changes (e.g. saved filters).
 */
export function initPalette(commandsOrFn) {
  if (document.getElementById('palette-overlay')) return; // already mounted
  const getCommands = typeof commandsOrFn === 'function' ? commandsOrFn : () => commandsOrFn;

  const overlay = document.createElement('div');
  overlay.id = 'palette-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-label', 'Command palette');
  overlay.setAttribute('aria-modal', 'true');
  overlay.innerHTML = call('palette.shell');
  document.body.appendChild(overlay);

  const input = document.getElementById('palette-input');
  const list = document.getElementById('palette-list');
  let isOpen = false;
  let filtered = [];
  let selIdx = 0;

  function render(q = '') {
    const commands = getCommands();
    const texts = commands.map(({ name, description, shortcut, section }) => ({
      name,
      description,
      shortcut,
      section,
    }));
    const view = call('palette.view', texts, q, selIdx);
    filtered = view.hits.map((i) => commands[i]);
    selIdx = view.selected;
    list.innerHTML = view.html;
  }

  function moveSel(delta) {
    selIdx = Math.max(0, Math.min(selIdx + delta, filtered.length - 1));
    list.querySelectorAll('.pl-item').forEach((el, i) => {
      el.classList.toggle('pl-selected', i === selIdx);
      el.setAttribute('aria-selected', String(i === selIdx));
    });
    list.querySelector(`.pl-item[data-idx="${selIdx}"]`)?.scrollIntoView({ block: 'nearest' });
  }

  function open() {
    isOpen = true;
    overlay.classList.add('visible');
    input.value = '';
    input.focus();
    selIdx = 0;
    render();
  }

  function close() {
    isOpen = false;
    overlay.classList.remove('visible');
  }

  function run() {
    const cmd = filtered[selIdx];
    if (cmd?.action) {
      close();
      cmd.action();
    }
  }

  const keys = { Escape: close, ArrowDown: () => moveSel(1), ArrowUp: () => moveSel(-1), Enter: run };

  // Global shortcut: Cmd/Ctrl+K (not when focused on a form element)
  document.addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      if (!e.target.matches?.('input, textarea, select')) {
        // the palette buttons send this key to `document`
        e.preventDefault();
        isOpen ? close() : open();
      }
      return;
    }
    if (!isOpen || !Object.hasOwn(keys, e.key)) return;
    e.preventDefault();
    keys[e.key]();
  });

  // Click backdrop to close
  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) close();
  });

  // Click an item to run
  list.addEventListener('click', (e) => {
    const item = e.target.closest('.pl-item');
    if (!item) return;
    selIdx = parseInt(item.dataset.idx, 10) || 0;
    run();
  });

  // Filter as the user types
  input.addEventListener('input', () => {
    selIdx = 0;
    render(input.value.trim());
  });
}
