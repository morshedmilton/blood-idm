// "Download all links…" confirmation page (FR-42): pre-checked list, "showing first 200 of N",
// sends one download.batch and shows per-item results.
import { api } from './platform.js';
import { formatBatchResult } from './core/batch.js';

const countEl = document.getElementById('count');
const emptyEl = document.getElementById('empty');
const listEl = document.getElementById('link-list');
const sendBtn = document.getElementById('send');
const resultEl = document.getElementById('result');
const resultListEl = document.getElementById('result-list');

function sessionArea() {
  return api.storage && api.storage.session ? api.storage.session : api.storage.local;
}

function showResult(text, kind) {
  resultEl.hidden = false;
  resultEl.textContent = text;
  resultEl.dataset.kind = kind;
}

function setupList(items) {
  listEl.textContent = '';
  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'link-item';
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.checked = true;
    cb.value = item.url;
    const label = document.createElement('label');
    label.className = 'link-text';
    const name = document.createElement('span');
    name.className = 'link-name';
    name.textContent = item.name || item.url;
    const url = document.createElement('span');
    url.className = 'link-url';
    url.textContent = item.url;
    label.appendChild(name);
    label.appendChild(url);
    li.appendChild(cb);
    li.appendChild(label);
    listEl.appendChild(li);
  }
}

function selectedItems(batch) {
  const boxes = [...listEl.querySelectorAll('input[type="checkbox"]')];
  const picked = [];
  for (let i = 0; i < boxes.length && i < batch.items.length; i += 1) {
    if (boxes[i].checked) picked.push(batch.items[i]);
  }
  return picked;
}

async function send(batch) {
  const items = selectedItems(batch);
  if (items.length === 0) {
    showResult('Select at least one link.', 'error');
    return;
  }
  sendBtn.disabled = true;
  showResult(`Sending ${items.length} link${items.length === 1 ? '' : 's'}…`, 'ok');
  let resp;
  try {
    resp = await api.runtime.sendMessage({ type: 'ext.batchSend', pageUrl: batch.pageUrl, items });
  } catch {
    resp = { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unavailable' } };
  }
  resultListEl.textContent = '';
  if (!resp || !resp.ok) {
    const err = resp && resp.error ? resp.error : { code: 'E_INTERNAL', message: 'internal error' };
    showResult(`${err.code}: ${err.message}`, 'error');
    sendBtn.disabled = false;
    return;
  }
  const results = Array.isArray(resp.results) ? resp.results : [];
  showResult(`Results (${results.length})`, 'ok');
  for (let i = 0; i < items.length; i += 1) {
    const r = results[i];
    const li = document.createElement('li');
    li.textContent = formatBatchResult(items[i], r);
    li.dataset.ok = r && r.ok ? 'true' : 'false';
    resultListEl.appendChild(li);
  }
  sendBtn.disabled = true;
}

async function init() {
  let batch = null;
  try {
    const got = await sessionArea().get('pendingBatch');
    batch = got ? got.pendingBatch : null;
  } catch {
    batch = null;
  }
  if (!batch || !Array.isArray(batch.items)) {
    countEl.textContent = '';
    emptyEl.hidden = false;
    sendBtn.hidden = true;
    return;
  }
  countEl.textContent = batch.message || '';
  if (batch.items.length === 0) {
    emptyEl.hidden = false;
    sendBtn.hidden = true;
    return;
  }
  emptyEl.hidden = true;
  setupList(batch.items);
  sendBtn.textContent = `Download selected (${batch.items.length})`;
  sendBtn.disabled = false;
  sendBtn.addEventListener('click', () => { void send(batch); });
}

void init();
