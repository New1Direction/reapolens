// Pure serializers: scene → standalone SVG, and scene → Excalidraw document JSON.
// Implemented in Blood: core/canvas.blood.
import { call } from './core/bridge.js';

/** Standalone, themeable SVG snapshot of the scene. */
export function toCanvasSvg(scene) {
  return call('canvas-export.toCanvasSvg', scene);
}

/** Scene → Excalidraw document (opens in excalidraw.com, Obsidian, VS Code). */
export function toExcalidraw(scene) {
  return call('canvas-export.toExcalidraw', scene);
}
