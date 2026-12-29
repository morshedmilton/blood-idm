// Toolbar popup (FR-43): engine status, per-tab media list, Download and Copy URL.
import { api } from './platform.js';
import { normalizeSettings } from './core/settings.js';

const statusEl = document.getElementById('status');
const duplicateEl = document.getElementById('duplicate');
const emptyEl = document.getElementById('empty');
const listEl = document.getElementById('media-list');
const resultEl = document.getElementById('result');
const enabledEl = document.getElementById('enabled');
const excludedEl = document.getElementById('excluded');
const saveEl = document.getElementById('save-settings');
const excludeSiteEl = document.getElementById('exclude-site');
const queueEl = document.getElementById('queue-status');
let resultTimer = null;

function storageLocal() {
  return api.storage && api.storage.local ? api.storage.local : null;
}

async function loadSettingsIntoForm() {
  const area = storageLocal();
  if (!area) return;
  try {
    const got = await area.get('bloodSettings');
    const s = normalizeSettings(got && got.bloodSettings);
    enabledEl.checked = s.enabled;
    excludedEl.value = s.excludedSites.join('\n');
  } catch {
    /* keep defaults */
  }
}

async function saveSettings(showMessage) {
  const area = storageLocal();
  if (!area) return;
  const s = normalizeSettings({
    enabled: !!enabledEl.checked,
    excludedSites: excludedEl.value.split(/\r?\n/),
  });
  enabledEl.checked = s.enabled;
  excludedEl.value = s.excludedSites.join('\n');
  try {
    await area.set({ bloodSettings: s });
    if (showMessage) showResult('Settings saved.', 'ok');
  } catch {
    showResult('Could not save settings.', 'error');
  }
}

saveEl.addEventListener('click', () => { void saveSettings(true); });
enabledEl.addEventListener('change', () => { void saveSettings(false); });
excludeSiteEl.addEventListener('click', async () => {
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (!tab || !tab.url) return;
    const host = new URL(tab.url).hostname.toLowerCase();
    if (!host) return;
    const current = excludedEl.value.split(/\r?\n/).map((x) => x.trim()).filter(Boolean);
    if (!current.includes(host)) current.push(host);
    excludedEl.value = current.join('\n');
    await saveSettings(true);
  } catch {
    showResult('Could not exclude this site.', 'error');
  }
});

function formatSize(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return `${n} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i += 1; }
  return `${v >= 10 ? v.toFixed(0) : v.toFixed(1)} ${units[i]}`;
}

function statusText(state) {
  if (state.engineStatus === 'ready') {
    return state.engineVersion ? `Connected — engine ${state.engineVersion}` : 'Connected to engine';
  }
  if (state.engineStatus === 'unavailable') return 'Blood IDM is not running';
  return 'Checking engine…';
}

function showResult(text, kind) {
  resultEl.hidden = false;
  resultEl.textContent = text;
  resultEl.dataset.kind = kind;
  if (resultTimer) clearTimeout(resultTimer);
  resultTimer = setTimeout(() => { resultEl.hidden = true; }, 5000);
}

async function copyText(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall back to the selection copy path */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

function renderDuplicate(dup) {
  if (!dup) {
    duplicateEl.hidden = true;
    duplicateEl.textContent = '';
    return;
  }
  duplicateEl.hidden = false;
  duplicateEl.textContent = dup.jobId
    ? `Already in Blood IDM — job ${dup.jobId}`
    : 'Already in Blood IDM';
}

function renderList(state) {
  listEl.textContent = '';
  const items = Array.isArray(state.candidates) ? state.candidates : [];
  emptyEl.hidden = items.length > 0;
  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'media-item';

    const title = document.createElement('div');
    title.className = 'media-title';
    title.textContent = item.title || item.host || 'Media';
    li.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'media-meta';
    const parts = [item.kind, item.host];
    const size = formatSize(item.size);
    if (size) parts.push(size);
    meta.textContent = parts.filter(Boolean).join(' · ');
    li.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'media-actions';

    const dl = document.createElement('button');
    dl.type = 'button';
    dl.className = 'primary';
    dl.textContent = 'Download';
    dl.addEventListener('click', () => {
      port.postMessage({ type: 'ext.popupDownload', url: item.url });
    });
    actions.appendChild(dl);

    const copy = document.createElement('button');
    copy.type = 'button';
    copy.textContent = 'Copy URL';
    copy.addEventListener('click', async () => {
      const ok = await copyText(item.url);
      showResult(ok ? 'Copied URL.' : 'Could not copy URL.', ok ? 'ok' : 'error');
    });
    actions.appendChild(copy);

    li.appendChild(actions);
    listEl.appendChild(li);
  }
}

function render(state) {
  statusEl.textContent = statusText(state);
  statusEl.dataset.status = state.engineStatus || 'unknown';
  if (queueEl) {
    const n = typeof state.queued === 'number' ? state.queued : 0;
    queueEl.textContent = n > 0 ? `Queued: ${n}` : '';
  }
  renderDuplicate(state.duplicate);
  renderList(state);
}

enabledEl.checked = true;
loadSettingsIntoForm();

const port = api.runtime.connect({ name: 'popup' });
port.onMessage.addListener((msg) => {
  if (!msg || typeof msg !== 'object') return;
  if (msg.type === 'ext.popupState' && msg.state) render(msg.state);
  if (msg.type === 'ext.popupResult') {
    if (msg.ok && msg.queued) showResult('Queued — starts when the engine is ready.', 'ok');
    else if (msg.ok) showResult(`Started job ${msg.jobId}.`, 'ok');
    else {
      const err = msg.error || { code: 'E_INTERNAL', message: 'internal error' };
      if (err.code === 'E_DUPLICATE') showResult('Already in Blood IDM — see the notice above.', 'error');
      else showResult(`${err.code}: ${err.message}`, 'error');
    }
  }
});
port.onDisconnect.addListener(() => {
  statusEl.textContent = 'Blood IDM is not running';
  statusEl.dataset.status = 'unavailable';
});
