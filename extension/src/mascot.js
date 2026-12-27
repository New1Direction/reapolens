// mascot.js — "Vee", the RepoLens lens mascot. Dependency-free, DOM-only.
//
// Vee is purely decorative: every instance is aria-hidden, and meaning is always
// carried by the real UI (the verdict chip text/colour, the loading/error copy).
// One SVG; each expression is a CSS class swap (see mascot.css). The host page
// owns the on/off gate (a Settings toggle) — this module never reads storage, so
// it works identically in the extension and in mascot-preview.html.
// Implemented in Blood: core/pages.blood.
import { call } from './core/bridge.js';

export const VEE_STATES = Object.freeze(call('mascot.VEE_STATES'));

/** The raw Vee SVG string (for static, code-owned slots like the Library empty state). */
export function veeSvg() {
  return call('mascot.svg');
}

/**
 * Set Vee's expression — a pure class swap on the same element.
 * @param {Element|null} el the .vee wrapper
 * @param {string} state one of VEE_STATES; unknown values fall back to 'idle'
 */
export function setMascotState(el, state) {
  if (!el) return;
  const next = call('mascot.state', state);
  for (const s of VEE_STATES) el.classList.toggle(`is-${s}`, s === next && s !== 'idle');
}

/**
 * Drive Vee straight from a verdict fit value ('strong'|'solid'|'care'|'risky').
 * @param {Element|null} el the .vee wrapper
 * @param {string} fit the fit level
 */
export function setMascotFromFit(el, fit) {
  setMascotState(el, call('mascot.stateForFit', fit));
}

/**
 * Replace a slot's contents with a Vee in the given state, and return the wrapper.
 * The caller is responsible for honouring the user's mascot setting before calling.
 * @param {Element|null} slot the element whose contents become Vee
 * @param {string} [initial] starting state
 * @returns {HTMLElement|null} the .vee wrapper, or null if no slot
 */
export function renderMascot(slot, initial = 'idle') {
  if (!slot) return null;
  const wrap = document.createElement('span');
  wrap.className = 'vee';
  wrap.setAttribute('aria-hidden', 'true');
  wrap.innerHTML = veeSvg();
  slot.replaceChildren(wrap);
  setMascotState(wrap, initial);
  return wrap;
}
