// Stack Builder output tab — polls chrome.storage.session for the build result.
// The markup is built in Blood: core/pages.blood.
import { call } from './core/bridge.js';
import { initTheme } from './theme.js';
import { buildStackScene } from './stack-scene.js';
import { layoutStack } from './canvas-layout.js';
import { mountCanvas } from './canvas-engine.js';

initTheme();

const sessionKey = new URLSearchParams(location.search).get('key');
const main = document.getElementById('main');

// ── Stack Studio: render the result on the interactive canvas (toggle) ──
let latestResult = null;
let stackCanvasApi = null;
function toggleStackCanvas() {
  const host = document.getElementById('stack-canvas');
  const btn = document.getElementById('stack-view-canvas');
  if (!host || !latestResult) return;
  if (!host.classList.contains('hidden')) {
    host.classList.add('hidden');
    if (stackCanvasApi) {
      stackCanvasApi.destroy();
      stackCanvasApi = null;
    }
    if (btn) btn.textContent = '▦ View on canvas';
    return;
  }
  const scene = buildStackScene(latestResult, latestResult.title);
  scene.nodes = layoutStack(scene.nodes, (scene.source && scene.source.order) || []);
  host.innerHTML = '';
  host.classList.remove('hidden');
  stackCanvasApi = mountCanvas(host, scene, {});
  if (btn) btn.textContent = '▤ Hide canvas';
}
document.getElementById('stack-view-canvas')?.addEventListener('click', toggleStackCanvas);

function render(data) {
  const { html, title } = call('stack-tab.view', data);
  main.innerHTML = html;
  if (!title) return;
  document.title = title;
  latestResult = data.result;
  document.getElementById('stack-view-canvas')?.removeAttribute('hidden');
}

const showError = (title, text) => {
  main.innerHTML = call('stack-tab.error', title, text);
};

async function poll() {
  const deadline = Date.now() + 150_000;
  while (Date.now() < deadline) {
    const data = (await chrome.storage.session.get(sessionKey))[sessionKey];
    render(data);
    if (data && !data.loading) return;
    await new Promise((r) => setTimeout(r, 400));
  }
  showError('Timed out', 'The stack build took too long. Please try again.');
}

if (sessionKey) poll();
else showError('Missing session', 'This page requires a session key to render.');
