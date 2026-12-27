// Batch Scan page — paste URLs, watch them scan one by one.
// The parsing and markup are in Blood: core/pages.blood.
import { call } from './core/bridge.js';
import { initTheme } from './theme.js';

initTheme();

const textarea = document.getElementById('batch-urls');
const scanBtn = document.getElementById('scan-btn');
const clearBtn = document.getElementById('clear-btn');
const countEl = document.getElementById('url-count');
const progressEl = document.getElementById('progress');
const batchRowsEl = document.getElementById('batch-rows');
const progCountEl = document.getElementById('prog-count');
const doneBar = document.getElementById('done-bar');
const doneMsg = document.getElementById('done-msg');

let polling = false;

const parseUrls = (raw) => call('batch.parseUrls', raw);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function updateCount() {
  const n = parseUrls(textarea.value).length;
  const { count, button } = call('batch.labels', n);
  countEl.textContent = count;
  scanBtn.disabled = n < 1;
  scanBtn.textContent = button;
}

textarea.addEventListener('input', updateCount);

// Pre-fill from library "Refresh stale" button
chrome.storage.session
  .get('repolens_batch_prefill')
  .then(({ repolens_batch_prefill }) => {
    if (!repolens_batch_prefill?.length) return;
    chrome.storage.session.remove('repolens_batch_prefill');
    textarea.value = repolens_batch_prefill.join('\n');
    updateCount();
  })
  .catch(() => {});

clearBtn.addEventListener('click', () => {
  textarea.value = '';
  updateCount();
  progressEl.style.display = 'none';
  doneBar.style.display = 'none';
  batchRowsEl.innerHTML = '';
  polling = false;
});

function renderRows(items) {
  const view = call('batch.view', items);
  batchRowsEl.innerHTML = view.html;
  progCountEl.textContent = view.progress;
  return view;
}

async function poll(key) {
  polling = true;
  const deadline = Date.now() + 300_000; // 5 min hard cap
  while (polling && Date.now() < deadline) {
    const data = (await chrome.storage.session.get(key).catch(() => ({})))[key];
    if (data) {
      const { summary } = renderRows(data.items || []);
      if (data.done) {
        progressEl.querySelector('.progress-title').textContent = 'Done';
        doneMsg.textContent = summary;
        doneBar.style.display = 'flex';
        break;
      }
    }
    await sleep(500);
  }
  polling = false;
}

scanBtn.addEventListener('click', async () => {
  const urls = parseUrls(textarea.value);
  if (!urls.length) return;

  // Disable input during scan
  textarea.disabled = true;
  scanBtn.disabled = true;
  clearBtn.disabled = true;
  doneBar.style.display = 'none';

  // Show progress immediately with all items queued
  const items = urls.map((url) => ({ url, status: 'queued', fit: null, error: null }));
  renderRows(items);
  progressEl.style.display = 'block';

  // Send to background
  const sessionKey = 'repolens_batch_' + crypto.randomUUID();
  await chrome.storage.session.set({
    [sessionKey]: { type: 'batch', total: urls.length, items, done: false },
  });
  chrome.runtime.sendMessage({ type: 'BATCH_SCAN', sessionKey, urls }).catch(() => {});

  await poll(sessionKey);

  textarea.disabled = false;
  clearBtn.disabled = false;
  updateCount();
});
