// Blood IDM — Glass UI boot, routing and shell (§1, §2). ESM, no framework.
// All anime.js calls go through motion.js; all API calls go through api.js; the engine is authoritative.

import { createApiClient, readShellConfig } from './api.js';
import { createStore, SKELETON_DELAY_MS, interpolateBytes } from './store.js';
import * as R from './render.js';
import { createMotion } from './motion.js';
import * as K from './keys.js';

const html = document.documentElement;
const byId = (id) => document.getElementById(id);
const $ = (sel, root = document) => root.querySelector(sel);
const h = (tag, attrs, children) => R.el(tag, attrs, children);
const LOGO_32 = 'assets/logo-32.png';
const LOGO_512 = 'assets/logo-512.png';
const LOGO_128 = 'assets/logo-128.png';

/* ---------------- preferences (shell-owned, ui-prefs.json via window.bloodShell) ---------------- */

const DEFAULT_PREFS = {
  reduceMotion: 'auto',        // 'auto' (follow Windows) | 'always'
  glassIntensity: 'normal',    // 'normal' | 'solid'
  startAfterAdd: true,
  keepSpeedCap: true,
  duplicateDefault: 'ask',     // 'ask' | 'resume' | 'copy' | 'overwrite'
  quotaWarn90: true,
};

function shellBridge() {
  return window.bloodShell || null;
}

function loadPrefs() {
  let raw = {};
  try {
    const s = shellBridge();
    if (s && typeof s.getPrefs === 'function') raw = s.getPrefs() || {};
  } catch { raw = {}; }
  state.prefs = { ...DEFAULT_PREFS, ...(raw && typeof raw === 'object' ? raw : {}) };
  applyPrefs();
}

function applyPrefs() {
  html.dataset.motion = state.prefs.reduceMotion === 'always' ? 'reduced' : 'auto';
  html.dataset.glass = state.prefs.glassIntensity === 'solid' ? 'solid' : 'normal';
}

function setPref(key, value) {
  state.prefs[key] = value;
  applyPrefs();
  try {
    const s = shellBridge();
    if (s && typeof s.setPref === 'function') s.setPref(key, value);
  } catch { /* the shell owns persistence; a failed write is non-fatal for this session */ }
}

/* ---------------- singletons ---------------- */

const api = createApiClient({ getConfig: () => readShellConfig(window) });
const store = createStore({ api, isHidden: () => document.hidden });
const motion = createMotion({ win: window, doc: document });

const state = {
  prefs: { ...DEFAULT_PREFS },
  route: 'dashboard',
  query: '',
  chip: 'all',
  queueFilter: '',
  sorts: {
    active: { key: 'name', dir: 'asc' },
    completed: { key: 'completed', dir: 'desc' },
  },
  selection: new Set(),
  anchorId: null,
  focusId: null,
  inspectorId: null,
  dupJobId: null,
  moveJobs: [],
  catEditing: null,
  catReturnToAdd: false,
  addUrlDraft: '',
  settingsSection: 'downloads',
};

let currentScreen = null;
let rafId = 0;

function scheduleFrame() {
  if (rafId) return;
  rafId = requestAnimationFrame(() => {
    rafId = 0;
    try { if (currentScreen && typeof currentScreen.update === 'function') currentScreen.update(); } catch (err) { console.error(err); }
    updateShellChrome();
  });
}

/* ---------------- toasts (§6 M10, §7.4) ---------------- */

function toast(message, { kind = 'ok', actions = [], duration = 4000 } = {}) {
  const container = byId('toasts');
  const text = kind === 'error' ? R.shortToast(String(message || 'Error')) : String(message || '');
  if (kind === 'error') {
    for (const existing of container.children) {
      if (existing.dataset.kind === 'error' && existing.dataset.msg === text) return existing;
    }
  }
  while (container.children.length >= 5) container.firstChild.remove();
  const body = h('div', { class: 'toast-text', text });
  const el = h('div', { class: 'toast', 'data-kind': kind, 'data-msg': text, role: kind === 'error' ? 'alert' : 'status' }, [body]);
  if (actions.length) {
    const row = h('div', { class: 'toast-actions' });
    for (const a of actions) {
      const actionBtn = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', text: a.label });
      actionBtn.addEventListener('click', () => { dismiss(); a.run(); });
      row.appendChild(actionBtn);
    }
    body.appendChild(row);
  }
  const closeBtn = h('button', { type: 'button', class: 'btn btn-icon btn-sm', 'aria-label': 'Dismiss notification', title: 'Dismiss' }, [R.icon('x', 'icon icon-sm')]);
  closeBtn.addEventListener('click', () => dismiss());
  el.appendChild(closeBtn);
  container.appendChild(el);
  motion.toastIn(el);

  let timer = null;
  let remaining = duration;
  let startedAt = 0;
  let closing = false;
  function dismiss() {
    if (closing) return;
    closing = true;
    if (timer) clearTimeout(timer);
    motion.toastOut(el, () => el.remove());
  }
  function start() {
    if (duration <= 0 || remaining <= 0) return;
    startedAt = Date.now();
    timer = setTimeout(dismiss, remaining);
  }
  function pause() {
    if (!timer) return;
    clearTimeout(timer);
    timer = null;
    remaining -= Date.now() - startedAt;
  }
  el.addEventListener('mouseenter', pause);
  el.addEventListener('mouseleave', () => { if (!closing) start(); });
  el.addEventListener('focusin', pause);
  el.addEventListener('focusout', () => { if (!closing && !el.contains(document.activeElement)) start(); });
  start();
  return el;
}

function errorToast(res, fallback = 'Action failed') {
  const err = res && res.error ? res.error : null;
  const message = err && err.message ? err.message : fallback;
  return toast(message, { kind: 'error', duration: 7000 });
}

/* ---------------- live announcements (§7.4: batch at most once per 2 s) ---------------- */

const prevStates = new Map();
let completedBatch = 0;
let failedBatch = 0;
let liveCooldown = false;

function flushLive() {
  const parts = [];
  if (completedBatch) parts.push(`${completedBatch} download${completedBatch === 1 ? '' : 's'} completed`);
  if (failedBatch) parts.push(`${failedBatch} download${failedBatch === 1 ? '' : 's'} failed`);
  completedBatch = 0;
  failedBatch = 0;
  if (parts.length) byId('live').textContent = parts.join(', ');
}

function announceChange() {
  if (!completedBatch && !failedBatch) return;
  if (liveCooldown) return;
  flushLive();
  liveCooldown = true;
  setTimeout(() => {
    liveCooldown = false;
    if (completedBatch || failedBatch) announceChange();
  }, 2000);
}

function trackChanges() {
  const seen = new Set();
  for (const job of store.jobs) {
    seen.add(job.id);
    const prev = prevStates.get(job.id);
    if (prev !== undefined && prev !== job.state) {
      if (job.state === 'complete') {
        completedBatch += 1;
        notifyCompleted(job);
      } else if (job.state === 'error') {
        failedBatch += 1;
      }
    }
    prevStates.set(job.id, job.state);
  }
  for (const id of [...prevStates.keys()]) if (!seen.has(id)) prevStates.delete(id);
  announceChange();
}

function notifyCompleted(job) {
  const name = R.jobDisplayName(job);
  toast(`Download complete: ${name}`, {
    kind: 'ok',
    duration: 8000,
    actions: [
      { label: 'Open', run: () => openJobPath(job, false) },
      { label: 'Open folder', run: () => openJobPath(job, true) },
    ],
  });
}

/* ---------------- shell bridge helpers ---------------- */

async function openJobPath(job, reveal) {
  let path = job._destPath || '';
  if (!path) {
    const res = await store.ensureDetails(job.id);
    if (res && res.ok && res.result && res.result.details) { path = res.result.details.destPath || ''; job._destPath = path; }
  }
  if (!path) { toast('No destination path reported by the engine', { kind: 'error' }); return; }
  const s = shellBridge();
  if (!s || typeof s.openPath !== 'function') { toast('File actions are not available in this shell', { kind: 'error' }); return; }
  try { s.openPath(path, reveal ? { reveal: true } : undefined); } catch { toast('Could not open the file', { kind: 'error' }); }
}

async function pickFolder(current) {
  const s = shellBridge();
  const fn = s && (s.pickFolder || s.browseFolder || s.browsePath || s.selectFolder || s.pickPath);
  if (typeof fn !== 'function') { toast('Folder picker is not available in this shell', { kind: 'error' }); return null; }
  try {
    const picked = await fn(current || '');
    return typeof picked === 'string' && picked ? picked : null;
  } catch { return null; }
}

function integrationStatus() {
  const s = shellBridge();
  if (!s) return 'Not connected';
  try {
    if (typeof s.integrationStatus === 'function') {
      const v = s.integrationStatus();
      return v === true || v === 'connected' || v === 'Connected' ? 'Connected' : 'Not connected';
    }
    if (typeof s.integrationConnected === 'boolean') return s.integrationConnected ? 'Connected' : 'Not connected';
  } catch { /* fall through */ }
  return 'Not connected';
}

/* ---------------- generic dialog helpers (§6 M2, §7.3) ---------------- */

function isModalOpen() {
  return Boolean(document.querySelector('dialog[open]'));
}

function openDialog(dlg, focusTarget) {
  if (!dlg) return;
  if (!dlg.open) dlg.showModal();
  const body = dlg.querySelector('.dialog-body') || dlg;
  motion.dialogEnter(body);
  const target = focusTarget || dlg.querySelector('input:not([disabled]), textarea:not([disabled]), select:not([disabled]), button:not([disabled])');
  if (target && typeof target.focus === 'function') target.focus();
}

function closeDialog(dlg) {
  if (!dlg || !dlg.open) return;
  if (motion.reduced()) { dlg.close(); return; }
  motion.dialogExit(dlg.querySelector('.dialog-body') || dlg, () => { if (dlg.open) dlg.close(); });
}

/* ---------------- confirm dialog ---------------- */

let confirmResolver = null;

function confirmDialog({ title, text, confirmLabel = 'Confirm', withCheck = false, checkLabel = '', danger = true }) {
  const dlg = byId('dlg-confirm');
  byId('confirm-title').textContent = title;
  byId('confirm-text').textContent = text;
  const okBtn = byId('confirm-ok');
  okBtn.textContent = confirmLabel;
  okBtn.className = `btn ${danger ? 'btn-danger' : 'btn-primary'}`;
  const checkWrap = byId('confirm-check-wrap');
  const check = byId('confirm-check');
  checkWrap.hidden = !withCheck;
  check.checked = false;
  if (withCheck) byId('confirm-check-label').textContent = checkLabel;
  return new Promise((resolve) => {
    confirmResolver = resolve;
    const cancelBtn = dlg.querySelector('[data-close-dialog]');
    openDialog(dlg, cancelBtn || okBtn);
  });
}

function resolveConfirm(result) {
  const fn = confirmResolver;
  confirmResolver = null;
  if (fn) fn(result);
}

/* ---------------- Add URL dialog (§2.2) ---------------- */

function fillCategoryOptions(select, selected) {
  select.textContent = '';
  select.appendChild(h('option', { value: '', text: 'Auto' }));
  for (const c of store.categories) select.appendChild(h('option', { value: c.name, text: c.name }));
  select.appendChild(h('option', { value: '__new__', text: 'New category…' }));
  select.value = selected && [...select.options].some((o) => o.value === selected) ? selected : '';
}

function fillQueueOptions(select, selected) {
  select.textContent = '';
  const names = ['Main'];
  for (const q of store.queues) if (q && q.name && !names.includes(q.name)) names.push(q.name);
  for (const name of names) select.appendChild(h('option', { value: name, text: name }));
  select.value = selected && names.includes(selected) ? selected : 'Main';
}

async function openAddUrlDialog({ prefill = null } = {}) {
  const dlg = byId('dlg-add-url');
  await Promise.all([
    store.categories.length ? Promise.resolve() : store.refreshCategories(),
    store.queues.length ? Promise.resolve() : store.refreshQueues(),
  ]);
  fillCategoryOptions(byId('add-category'), '');
  fillQueueOptions(byId('add-queue'), 'Main');
  const ta = byId('add-urls');
  if (prefill !== null) ta.value = prefill;
  const startNow = state.prefs.startAfterAdd !== false;
  for (const radio of document.querySelectorAll('input[name="add-start"]')) radio.checked = (radio.value === 'true') === startNow;
  byId('add-url-results').textContent = '';
  ta.removeAttribute('aria-invalid');
  openDialog(dlg, ta);
}

function addUrlError(text) {
  const list = byId('add-url-results');
  list.appendChild(h('li', { text }));
}

function pruneEmpty(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) if (v !== undefined && v !== null && v !== '') out[k] = v;
  return out;
}

async function submitAddUrl() {
  const lines = byId('add-urls').value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  const list = byId('add-url-results');
  const ta = byId('add-urls');
  list.textContent = '';
  if (lines.length === 0) {
    ta.setAttribute('aria-invalid', 'true');
    addUrlError('Enter at least one URL');
    ta.focus();
    return;
  }
  ta.removeAttribute('aria-invalid');
  if (lines.length > 200) {
    addUrlError(`E_TOO_LARGE — ${lines.length} URLs exceed the 200-URL limit. Nothing was added.`);
    return;
  }
  const category = byId('add-category').value;
  const queue = byId('add-queue').value || 'Main';
  const start = document.querySelector('input[name="add-start"]:checked')?.value !== 'false';
  const base = pruneEmpty({ category, queue, start });

  const submitBtn = byId('add-url-submit');
  submitBtn.disabled = true;
  try {
    if (lines.length === 1) {
      const res = await store.actions.addUrl({ url: lines[0], ...base });
      if (res.ok) {
        closeDialog(byId('dlg-add-url'));
        toast('Download added');
        await afterMutation();
        return;
      }
      if (res.error && res.error.code === 'E_DUPLICATE' && res.error.data && res.error.data.jobId) {
        closeDialog(byId('dlg-add-url'));
        openDuplicateDialog(String(res.error.data.jobId), lines[0]);
        return;
      }
      addUrlError(`${(res.error && res.error.code) || 'E_INTERNAL'} — ${R.shortToast((res.error && res.error.message) || 'Could not add URL')}`);
      return;
    }
    const res = await store.actions.addBatch(lines.map((url) => ({ url, ...base })));
    if (!res.ok) {
      addUrlError(`${(res.error && res.error.code) || 'E_INTERNAL'} — ${R.shortToast((res.error && res.error.message) || 'Could not add URLs')}`);
      return;
    }
    const results = Array.isArray(res.result.results) ? res.result.results : [];
    let okCount = 0;
    results.forEach((r, i) => {
      if (r && r.ok) { okCount += 1; return; }
      const err = (r && r.error) || {};
      addUrlError(`Line ${i + 1}: ${err.code || 'E_INTERNAL'} — ${R.shortToast(err.message || 'failed')}`);
    });
    if (okCount > 0) await afterMutation();
    if (okCount === lines.length) {
      closeDialog(byId('dlg-add-url'));
      toast(`Added ${okCount} download${okCount === 1 ? '' : 's'}`);
    } else if (okCount > 0) {
      toast(`Added ${okCount} of ${lines.length} downloads — fix the errors and add the rest`);
    }
  } finally {
    submitBtn.disabled = false;
  }
}

/* ---------------- duplicate dialog (§2.2) ---------------- */

function openDuplicateDialog(jobId, url) {
  state.dupJobId = jobId;
  byId('dup-text').textContent = `An active item with this URL already exists (job ${jobId})${url ? `: ${url}` : ''}.`;
  byId('dup-remember').checked = state.prefs.duplicateDefault === 'resume';
  const dlg = byId('dlg-duplicate');
  const focus = state.prefs.duplicateDefault === 'resume' ? byId('dup-resume') : dlg.querySelector('[data-close-dialog]');
  openDialog(dlg, focus);
}

async function resumeDuplicate() {
  const jobId = state.dupJobId;
  if (!jobId) return;
  if (byId('dup-remember').checked) setPref('duplicateDefault', 'resume');
  closeDialog(byId('dlg-duplicate'));
  const job = store.jobsMap.get(jobId);
  if (job && (job.state === 'paused' || job.state === 'error')) {
    const res = await store.actions.resume(jobId);
    if (!res.ok) errorToast(res, 'Could not resume the existing item');
  }
  await selectAndInspect(jobId);
}

async function selectAndInspect(jobId) {
  if (state.route !== 'active') {
    location.hash = '#/active';
    await new Promise((resolve) => {
      if (state.route === 'active') { resolve(); return; }
      const onHash = () => { window.removeEventListener('hashchange', onHash); resolve(); };
      window.addEventListener('hashchange', onHash);
    });
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  await openInspector(jobId);
}

/* ---------------- category dialog (§2.4) ---------------- */

function openCategoryDialog({ name = null, returnToAdd = false } = {}) {
  const cat = name ? store.categories.find((c) => c.name === name) : null;
  state.catEditing = cat ? cat.name : null;
  state.catReturnToAdd = Boolean(returnToAdd);
  byId('cat-title').textContent = cat ? 'Edit category' : 'New category';
  const nameInput = byId('cat-name');
  nameInput.value = cat ? cat.name : '';
  nameInput.readOnly = Boolean(cat);
  byId('cat-extensions').value = cat ? R.joinList(cat.extensions) : '';
  byId('cat-folder').value = cat ? cat.folder : '';
  const hasSites = Boolean(cat && Array.isArray(cat.sites) && cat.sites.length > 0);
  byId('cat-site-only').checked = hasSites;
  byId('cat-sites').value = hasSites ? cat.sites.join('\n') : '';
  byId('cat-sites-field').hidden = !hasSites;
  byId('cat-errors').textContent = '';
  openDialog(byId('dlg-category'), cat ? byId('cat-extensions') : nameInput);
}

async function submitCategoryForm() {
  const errList = byId('cat-errors');
  errList.textContent = '';
  const editing = state.catEditing;
  const name = editing || byId('cat-name').value.trim();
  const folder = byId('cat-folder').value.trim();
  const extensions = R.splitList(byId('cat-extensions').value, { stripDot: true });
  const siteOnly = byId('cat-site-only').checked;
  const sites = siteOnly ? R.splitList(byId('cat-sites').value, { stripDot: false }) : [];
  const errors = [];
  if (!name) errors.push('Name is required');
  else if (name.length > 64) errors.push('Name must be 1–64 characters');
  if (!folder) errors.push('Folder is required');
  if (errors.length) { for (const e of errors) errList.appendChild(h('li', { text: e })); return; }
  const payload = editing
    ? { name: editing, folder, extensions, sites }
    : { name, folder, extensions, sites };
  const res = editing ? await store.actions.categoryUpdate(payload) : await store.actions.categoryAdd(payload);
  if (!res.ok) {
    const err = res.error || {};
    const field = err.data && err.data.field ? `${err.data.field} — ` : '';
    errList.appendChild(h('li', { text: `${field}${err.message || 'Could not save category'}` }));
    return;
  }
  closeDialog(byId('dlg-category'));
  await afterMutation();
  toast(editing ? 'Category updated' : 'Category added');
  const created = res.result && res.result.category ? res.result.category.name : name;
  if (state.catReturnToAdd) {
    state.catReturnToAdd = false;
    await openAddUrlDialog();
    fillCategoryOptions(byId('add-category'), created);
  }
}

/* ---------------- move / new-queue dialogs ---------------- */

function openMoveDialog(jobIds) {
  state.moveJobs = jobIds.slice();
  const sel = byId('move-queue');
  sel.textContent = '';
  const names = store.queues.length ? store.queues.map((q) => q.name) : ['Main'];
  for (const name of names) sel.appendChild(h('option', { value: name, text: name }));
  const nonMain = store.queues.find((q) => q.name !== 'Main');
  if (nonMain) sel.value = nonMain.name;
  byId('move-text').textContent = jobIds.length === 1 ? 'Move 1 item to the end of:' : `Move ${jobIds.length} items to the end of:`;
  openDialog(byId('dlg-move'), sel);
}

async function submitMove() {
  const queue = byId('move-queue').value;
  const ids = state.moveJobs.slice();
  state.moveJobs = [];
  closeDialog(byId('dlg-move'));
  let failed = null;
  for (const id of ids) {
    const res = await store.actions.queueAddJob(queue, id);
    if (!res.ok) { failed = res; if (res.error.code === 'E_STATE') continue; }
  }
  if (!failed) toast(`Moved ${ids.length} item${ids.length === 1 ? '' : 's'} to ${queue}`);
  else errorToast(failed, 'Could not move item');
  await afterMutation();
}

function openNewQueueDialog() {
  byId('queue-name').value = '';
  byId('queue-errors').textContent = '';
  openDialog(byId('dlg-queue'), byId('queue-name'));
}

async function submitNewQueue() {
  const name = byId('queue-name').value.trim();
  const errList = byId('queue-errors');
  errList.textContent = '';
  if (!name) { errList.appendChild(h('li', { text: 'Queue name is required' })); return; }
  if (name.length > 64) { errList.appendChild(h('li', { text: 'Queue name must be 1–64 characters' })); return; }
  const res = await store.actions.queueCreate(name);
  if (!res.ok) {
    const err = res.error || {};
    errList.appendChild(h('li', { text: `${err.message || 'Could not create queue'}` }));
    return;
  }
  closeDialog(byId('dlg-queue'));
  await afterMutation();
  toast(`Queue "${name}" created`);
}

/* ---------------- mutation + action dispatcher ---------------- */

async function afterMutation() {
  await store.pollOnce();
  if (currentScreen && typeof currentScreen.reload === 'function') await currentScreen.reload();
  scheduleFrame();
}

async function refetchAfterStateError() {
  await store.pollOnce();
  if (currentScreen && typeof currentScreen.reload === 'function') await currentScreen.reload();
  scheduleFrame();
}

function handleResult(res, okMessage = null) {
  if (res && res.ok) {
    if (okMessage) toast(okMessage);
    return true;
  }
  errorToast(res);
  if (res && res.error && res.error.code === 'E_STATE') void refetchAfterStateError();
  return false;
}

const OFFLINE_BLOCKED_ACTIONS = new Set([
  'start', 'pause', 'resume', 'retry', 'cancel', 'move', 'remove', 'redownload', 'remove-from-queue',
  'quick-pause-all', 'quick-resume-all', 'quick-stop-all',
]);

async function runAction(id, jobIds, opts = {}) {
  const ids = [...new Set(jobIds || [])];
  if (OFFLINE_BLOCKED_ACTIONS.has(id) && store.offline) {
    toast('Engine disconnected — controls are disabled until it reconnects', { kind: 'error' });
    return;
  }
  const jobs = ids.map((jid) => store.jobsMap.get(jid)).filter(Boolean);

  switch (id) {
    case 'start': {
      let failed = null;
      for (const job of jobs) {
        const queueName = job._queueName || (store.detailCache.get(job.id)?.details?.queue);
        if (!queueName) { failed = { ok: false, error: { code: 'E_NOT_FOUND', message: 'queue name unknown' } }; continue; }
        const res = await store.actions.queueStart(queueName);
        if (!res.ok) failed = res;
      }
      if (failed) handleResult(failed); else toast('Queue started');
      await afterMutation();
      return;
    }
    case 'pause': {
      let failed = null;
      for (const job of jobs) {
        const res = await store.actions.pause(job.id);
        if (!res.ok) { failed = res; continue; }
        if (!state.prefs.keepSpeedCap) {
          const cached = store.detailCache.get(job.id);
          const maxConn = cached && cached.details ? cached.details.maxConnections : null;
          const limitRes = await store.actions.setLimits(job.id, null, maxConn === undefined ? null : maxConn);
          if (!limitRes.ok) failed = limitRes;
        }
      }
      if (failed) handleResult(failed); else toast(`Paused ${ids.length} item${ids.length === 1 ? '' : 's'}`);
      await afterMutation();
      return;
    }
    case 'resume':
    case 'retry': {
      let failed = null;
      for (const job of jobs) {
        const res = await store.actions.resume(job.id);
        if (!res.ok) { failed = res; continue; }
        if (id === 'retry') { /* Retry is job.resume from error (FR-15) */ }
      }
      if (failed) handleResult(failed); else toast(id === 'retry' ? 'Retry queued' : `Resumed ${ids.length} item${ids.length === 1 ? '' : 's'}`);
      await afterMutation();
      return;
    }
    case 'cancel': {
      if (!jobs.length) return;
      const n = jobs.length;
      const answer = await confirmDialog({
        title: 'Cancel download?',
        text: n === 1 ? `Cancel "${R.jobDisplayName(jobs[0])}"? Partial data and the .bloodpart file will be deleted.` : `Cancel ${n} downloads? Partial data and .bloodpart files will be deleted.`,
        confirmLabel: n === 1 ? 'Cancel download' : `Cancel ${n} downloads`,
        danger: true,
      });
      if (!answer.confirmed) return;
      let failed = null;
      for (const job of jobs) {
        const res = await store.actions.cancel(job.id);
        if (!res.ok) failed = res;
      }
      if (failed) handleResult(failed); else toast(`Cancelled ${n} item${n === 1 ? '' : 's'}`);
      await afterMutation();
      return;
    }
    case 'move': {
      if (!jobs.length) return;
      if (!store.queues.length) await store.refreshQueues();
      openMoveDialog(ids);
      return;
    }
    case 'properties': {
      if (ids.length) await openInspector(ids[0]);
      return;
    }
    case 'copy-url': {
      const job = jobs[0];
      if (!job) return;
      try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') await navigator.clipboard.writeText(job.url);
        else throw new Error('clipboard unavailable');
        toast('URL copied');
      } catch {
        toast('Could not copy the URL to the clipboard', { kind: 'error' });
      }
      return;
    }
    case 'open-file': if (jobs[0]) await openJobPath(jobs[0], false); return;
    case 'open-folder': if (jobs[0]) await openJobPath(jobs[0], true); return;
    case 'redownload': {
      const job = jobs[0];
      if (!job) return;
      if (!job._category || !job._queueName) await store.ensureDetails(job.id);
      const req = pruneEmpty({ url: job.url, category: job._category, queue: job._queueName || 'Main', start: true });
      const res = await store.actions.addUrl(req);
      if (res.ok) { toast('Re-download started'); await afterMutation(); return; }
      if (res.error && res.error.code === 'E_DUPLICATE' && res.error.data && res.error.data.jobId) {
        openDuplicateDialog(String(res.error.data.jobId), job.url);
        return;
      }
      errorToast(res, 'Could not re-download');
      return;
    }
    case 'remove': {
      if (!jobs.length) return;
      const n = jobs.length;
      const allComplete = jobs.every((j) => j.state === 'complete');
      const answer = await confirmDialog({
        title: n === 1 ? 'Remove item?' : `Remove ${n} items?`,
        text: n === 1
          ? `Remove "${R.jobDisplayName(jobs[0])}" from the list?${allComplete ? ' The downloaded file is kept unless you tick the box below.' : ''}`
          : `Remove ${n} items from the list?${allComplete ? ' Downloaded files are kept unless you tick the box below.' : ''}`,
        confirmLabel: n === 1 ? 'Remove' : `Remove ${n} items`,
        withCheck: allComplete,
        checkLabel: 'Also delete the file from disk',
        danger: true,
      });
      if (!answer.confirmed) return;
      let failed = null;
      for (const job of jobs) {
        const res = await store.actions.remove(job.id, answer.checked && job.state === 'complete');
        if (!res.ok) failed = res;
      }
      if (failed) handleResult(failed); else toast(`Removed ${n} item${n === 1 ? '' : 's'}`);
      await afterMutation();
      return;
    }
    case 'remove-from-queue': {
      const queue = opts.queue;
      if (!queue) return;
      let failed = null;
      for (const job of jobs) {
        const res = await store.actions.queueRemoveJob(queue, job.id);
        if (!res.ok) failed = res;
      }
      if (failed) handleResult(failed); else toast(`Moved ${ids.length} item${ids.length === 1 ? '' : 's'} back to Main`);
      await afterMutation();
      return;
    }
    case 'pause-all': {
      const targets = store.jobs.filter((j) => ['queued', 'connecting', 'downloading'].includes(j.state));
      if (!targets.length) return;
      let failed = null;
      for (const job of targets) {
        const res = await store.actions.pause(job.id);
        if (!res.ok) failed = res;
      }
      if (failed) handleResult(failed); else toast(`Paused ${targets.length} item${targets.length === 1 ? '' : 's'}`);
      await afterMutation();
      return;
    }
    case 'resume-all': {
      const targets = store.jobs.filter((j) => ['paused', 'error'].includes(j.state));
      if (!targets.length) return;
      let failed = null;
      for (const job of targets) {
        const res = await store.actions.resume(job.id);
        if (!res.ok) failed = res;
      }
      if (failed) handleResult(failed); else toast(`Resumed ${targets.length} item${targets.length === 1 ? '' : 's'}`);
      await afterMutation();
      return;
    }
    case 'stop-all': {
      if (!store.queues.length) await store.refreshQueues();
      const activeQueues = store.queues.filter((q) => q.active);
      if (!activeQueues.length) return;
      let failed = null;
      for (const q of activeQueues) {
        const res = await store.actions.queueStop(q.name);
        if (!res.ok) failed = res;
      }
      if (failed) handleResult(failed); else toast(`Stopped ${activeQueues.length} queue${activeQueues.length === 1 ? '' : 's'}`);
      await afterMutation();
      return;
    }
    default:
      return;
  }
}

/* ---------------- inspector (§2.2) ---------------- */

let inspectorKey = '';

function inspectorOpen() {
  return Boolean(state.inspectorId);
}

async function openInspector(jobId) {
  if (!jobId) return;
  state.inspectorId = jobId;
  state.selection = new Set([jobId]);
  state.focusId = jobId;
  inspectorKey = '';
  store.selectJob(jobId);
  const panel = byId('inspector');
  panel.hidden = false;
  motion.drawerEnter(panel);
  renderInspector();
  await store.fetchDetails(jobId);
  renderInspector();
  scheduleFrame();
}

function closeInspector(restoreFocus = true) {
  const panel = byId('inspector');
  if (!state.inspectorId && panel.hidden) return;
  const id = state.inspectorId;
  state.inspectorId = null;
  inspectorKey = '';
  store.selectJob(null);
  panel.hidden = true;
  if (restoreFocus && id) {
    const row = document.querySelector(`tr[data-id="${CSS.escape(id)}"]`);
    if (row) row.focus();
  }
  scheduleFrame();
}

function renderInspector(focusDetail = false) {
  const panel = byId('inspector');
  if (!state.inspectorId) { panel.hidden = true; return; }
  const job = store.jobsMap.get(state.inspectorId);
  if (!job) { closeInspector(false); return; }
  // Never clobber a limit field the user is editing.
  const active = document.activeElement;
  if (!focusDetail && active && panel.contains(active) && active.matches('input, textarea, select')) return;
  const details = store.detailsJobId === job.id ? store.details : (store.detailCache.get(job.id) || null);
  const key = `${job.id}|${job.state}|${job.bytesDone}|${details ? details.details?.updatedAtS : 'none'}|${state.prefs.keepSpeedCap}`;
  if (key === inspectorKey) return;
  inspectorKey = key;
  R.renderInspectorPanel(panel, {
    job,
    details: details ? details.details : null,
    keepSpeedCap: state.prefs.keepSpeedCap !== false,
    queueName: job._queueName || '',
  });
}

function handleInspectorSubmit() {
  const jobId = state.inspectorId;
  const job = jobId ? store.jobsMap.get(jobId) : null;
  if (!job) return;
  const capRaw = byId('insp-speed-cap') ? byId('insp-speed-cap').value : '';
  const mcRaw = byId('insp-max-conn') ? byId('insp-max-conn').value : '';
  const cap = R.parseSpeedCapInput(capRaw);
  const mc = R.parseMaxConnectionsInput(mcRaw, { min: 1, max: 16 });
  const capErr = byId('insp-cap-error');
  const mcErr = byId('insp-mc-error');
  const capInput = byId('insp-speed-cap');
  const mcInput = byId('insp-max-conn');
  let valid = true;
  if (capErr) { capErr.hidden = cap.ok; capErr.textContent = cap.ok ? '' : cap.error; }
  if (capInput) { if (cap.ok) capInput.removeAttribute('aria-invalid'); else { capInput.setAttribute('aria-invalid', 'true'); capInput.setAttribute('aria-describedby', 'insp-cap-hint insp-cap-error'); } }
  if (mcErr) { mcErr.hidden = mc.ok; mcErr.textContent = mc.ok ? '' : mc.error; }
  if (mcInput) { if (mc.ok) mcInput.removeAttribute('aria-invalid'); else { mcInput.setAttribute('aria-invalid', 'true'); mcInput.setAttribute('aria-describedby', 'insp-mc-hint insp-mc-error'); } }
  if (!cap.ok || !mc.ok) valid = false;
  if (!valid) return;
  void (async () => {
    const res = await store.actions.setLimits(job.id, cap.value, mc.value);
    if (res.ok) {
      toast('Limits applied');
      inspectorKey = '';
      await store.fetchDetails(job.id);
      renderInspector();
    } else {
      errorToast(res, 'Could not apply limits');
      if (res.error && res.error.data && res.error.data.field === 'speedCapBps' && capErr) { capErr.hidden = false; capErr.textContent = res.error.message; }
      if (res.error && res.error.data && res.error.data.field === 'maxConnections' && mcErr) { mcErr.hidden = false; mcErr.textContent = res.error.message; }
    }
  })();
}

/* ---------------- context menu (§7.1) ---------------- */

const menu = () => byId('context-menu');
let menuReturnFocus = null;
let menuJobs = [];

function openContextMenu(x, y, jobs, returnFocusEl) {
  const el = menu();
  if (!jobs || jobs.length === 0) return;
  menuJobs = jobs.map((j) => j.id);
  menuReturnFocus = returnFocusEl || document.activeElement;
  const actions = R.contextActionsForSelection(jobs);
  el.textContent = '';
  el._enabled = [];
  let sepAdded = false;
  actions.forEach((a, index) => {
    if ((a.id === 'copy-url' || a.id === 'remove') && index > 0 && !sepAdded) {
      el.appendChild(h('div', { class: 'menu-sep', role: 'separator' }));
      sepAdded = true;
    }
    if (a.id === 'remove' || a.id === 'copy-url') sepAdded = false;
    const disabled = Boolean(a.disabled);
    const btn = h('button', {
      type: 'button',
      class: 'menu-item',
      role: 'menuitem',
      tabindex: '-1',
      'data-action': a.id,
      'data-job': String(jobs[0].id),
      'aria-disabled': disabled ? 'true' : null,
      title: disabled ? (a.reason || 'Not available') : '',
    }, [h('span', { text: a.label }), R.icon(a.glyph, 'icon icon-sm')]);
    btn._disabled = disabled;
    el.appendChild(btn);
  });
  el.hidden = false;
  const items = [...el.querySelectorAll('.menu-item')];
  el._enabled = items.filter((b) => !b._disabled);
  // clamp to the viewport after showing
  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const left = Math.max(8, Math.min(x, vw - rect.width - 8));
  const top = Math.max(8, Math.min(y, vh - rect.height - 8));
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
  const first = el._enabled[0] || items[0];
  if (first) first.focus();
  el._returnFocus = menuReturnFocus;
}

function closeContextMenu(restoreFocus = true) {
  const el = menu();
  if (el.hidden) return;
  el.hidden = true;
  el.textContent = '';
  if (restoreFocus && el._returnFocus && el._returnFocus.isConnected) {
    try { el._returnFocus.focus(); } catch { /* row gone */ }
  }
  menuJobs = [];
}

function menuKeydown(ev) {
  const el = menu();
  if (el.hidden) return;
  const items = [...el.querySelectorAll('.menu-item')];
  const enabled = items.filter((b) => !b._disabled);
  const indexes = enabled.map((b) => items.indexOf(b));
  const current = items.indexOf(document.activeElement);
  if (ev.key === 'Escape' || ev.key === 'Tab') {
    ev.preventDefault();
    ev.stopPropagation();
    closeContextMenu(true);
    return;
  }
  if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp' || ev.key === 'Home' || ev.key === 'End') {
    ev.preventDefault();
    const next = K.menuNavigate(indexes, current, ev.key);
    if (next >= 0 && items[next]) items[next].focus();
    return;
  }
  if (ev.key === 'Enter' || ev.key === ' ') {
    ev.preventDefault();
    const cur = document.activeElement;
    if (cur && cur.classList.contains('menu-item')) cur.click();
  }
}

function handleMenuClick(ev) {
  const btn = ev.target.closest('.menu-item');
  if (!btn) return;
  if (btn._disabled) return;
  const id = btn.dataset.action;
  const ids = menuJobs.slice();
  closeContextMenu(true);
  void runAction(id, ids);
}

/* ---------------- selection helpers (Active / Completed) ---------------- */

function selectedJobsFromView(viewJobs) {
  return viewJobs.filter((j) => state.selection.has(String(j.id)));
}

function focusedOrSelected(viewJobs) {
  const selected = selectedJobsFromView(viewJobs);
  if (selected.length) return selected;
  const focused = viewJobs.find((j) => String(j.id) === state.focusId);
  return focused ? [focused] : [];
}

function pauseResumeSelected(viewJobs) {
  const jobs = focusedOrSelected(viewJobs);
  if (!jobs.length) return;
  const toPause = jobs.filter((j) => ['queued', 'connecting', 'downloading'].includes(j.state)).map((j) => j.id);
  const toResume = jobs.filter((j) => ['paused', 'error'].includes(j.state)).map((j) => j.id);
  if (toPause.length) void runAction('pause', toPause);
  if (toResume.length) void runAction('resume', toResume);
}

function deleteSelected(viewJobs) {
  const jobs = focusedOrSelected(viewJobs);
  if (!jobs.length) return;
  const terminal = jobs.filter((j) => ['complete', 'error', 'cancelled'].includes(j.state));
  const active = jobs.filter((j) => !['complete', 'error', 'cancelled'].includes(j.state));
  if (terminal.length) void runAction('remove', terminal.map((j) => j.id));
  if (active.length) void runAction('cancel', active.map((j) => j.id));
}

/* ---------------- small view helpers ---------------- */

function errorPanel(title, message, retryLabel = 'Retry') {
  return h('div', { class: 'card state-panel', role: 'alert' }, [
    h('h2', { text: title }),
    h('p', { text: message || 'The engine did not answer.' }),
    h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'retry-load', text: retryLabel }),
  ]);
}

function skeletonBlock(kind, count) {
  const out = [];
  for (let i = 0; i < count; i += 1) out.push(h('div', { class: `skeleton skeleton-${kind}` }));
  return out;
}

function showTick(tickEl) {
  if (!tickEl) return;
  tickEl.hidden = false;
  if (tickEl._timer) clearTimeout(tickEl._timer);
  tickEl._timer = setTimeout(() => { tickEl.hidden = true; }, 1600);
}

function setFieldError(input, errorEl, message) {
  if (errorEl) { errorEl.textContent = message || ''; errorEl.hidden = !message; }
  if (input) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

/* ---------------- Dashboard screen (§2.1) ---------------- */

function createDashboardScreen() {
  const screen = { name: 'dashboard' };
  let rootEl = null;
  let mounted = false;
  let loading = true;
  let showSkel = false;
  let skelTimer = null;
  let mode = '';
  let graphAnimated = false;
  let lastSamples = null;
  let kpiGrid = null;
  let graphWrap = null;
  let previewWrap = null;
  const previewRows = new Map();
  let quotaBusy = false;
  let lastQuotaAt = 0;

  function currentMode() {
    if (loading) return showSkel ? 'skeleton' : 'blank';
    if (store.lastOkAt === null && store.lastError) return 'error';
    if (store.jobs.length === 0) return 'empty';
    return 'main';
  }

  function buildHero(empty) {
    return h('section', { class: 'card hero' }, [
      h('div', { class: 'hero-glow', 'aria-hidden': 'true' }),
      h('div', { class: 'hero-mark' }, [h('img', { src: LOGO_512, alt: 'Blood IDM', width: '56', height: '56' })]),
      h('div', { class: 'hero-copy' }, [
        h('h2', { class: 'hero-title', text: 'Blood IDM' }),
        h('p', { class: 'secondary', text: empty ? 'Drop links here, or add a URL to start downloading.' : 'Your downloads at a glance.' }),
      ]),
    ]);
  }

  function buildContent(empty) {
    rootEl.textContent = '';
    kpiGrid = null; graphWrap = null; previewWrap = null;
    rootEl.appendChild(buildHero(empty));
    if (empty) {
      rootEl.appendChild(h('div', { class: 'card state-panel' }, [
        h('h2', { text: 'No downloads yet' }),
        h('p', { text: 'Drop links here or press Ctrl+N to add a URL. Only http and https links are accepted.' }),
        h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'add-url', text: 'Add URL' }),
      ]));
      return;
    }
    kpiGrid = h('div', { class: 'kpi-grid', id: 'dash-kpis' });
    const kpiSection = h('section', { 'aria-label': 'Summary' }, [
      kpiGrid,
      h('p', { class: 'muted dashboard-updated' }),
      h('p', { class: 'warn-note quota-warn', hidden: true }),
    ]);
    const actions = h('section', { class: 'toolbar', 'aria-label': 'Quick actions' }, [
      h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'quick-add-url' }, [
        h('span', { class: 'btn-glyph', 'aria-hidden': 'true' }, [R.icon('arrowDown', 'icon icon-sm')]),
        h('span', { text: 'Add URL' }),
      ]),
      h('button', { type: 'button', class: 'btn', 'data-action': 'pause-all', text: 'Pause all' }),
      h('button', { type: 'button', class: 'btn', 'data-action': 'resume-all', text: 'Resume all' }),
      h('button', { type: 'button', class: 'btn', 'data-action': 'stop-all', text: 'Stop all' }),
    ]);
    graphWrap = h('div', { class: 'graph-wrap' });
    const graphSection = h('section', { class: 'card' }, [
      h('div', { class: 'section-head' }, [h('h2', { text: 'Total speed — last 60 seconds' })]),
      graphWrap,
    ]);
    previewWrap = h('div', {});
    const previewSection = h('section', { class: 'card' }, [
      h('div', { class: 'section-head' }, [
        h('h2', { text: 'Active downloads' }),
        h('a', { href: '#/active', text: 'View all' }),
      ]),
      previewWrap,
    ]);
    rootEl.append(kpiSection, actions, graphSection, previewSection);
    updateMain();
  }

  function paint() {
    if (!rootEl) return;
    const next = currentMode();
    if (next === mode) {
      if (next === 'main') updateMain();
      return;
    }
    mode = next;
    rootEl.setAttribute('aria-busy', next === 'skeleton' ? 'true' : 'false');
    if (next === 'blank') { rootEl.textContent = ''; return; }
    if (next === 'skeleton') {
      rootEl.textContent = '';
      rootEl.appendChild(h('div', { class: 'kpi-grid' }, skeletonBlock('card', 5)));
      rootEl.appendChild(h('div', { class: 'skeleton skeleton-graph' }));
      return;
    }
    if (next === 'error') {
      rootEl.textContent = '';
      rootEl.appendChild(errorPanel('Couldn’t load the dashboard', store.lastError ? store.lastError.message : ''));
      return;
    }
    buildContent(next === 'empty');
  }

  function updateKpis() {
    if (!kpiGrid) return;
    const stats = R.computeStats(store.jobs);
    const quota = store.quota;
    const quotaKey = quota && quota.enabled ? 'on' : 'off';
    const now = Date.now();
    const counting = kpiGrid._countUntil && now < kpiGrid._countUntil;
    if (!kpiGrid._built || kpiGrid._quotaKey !== quotaKey) {
      const first = !kpiGrid._built;
      kpiGrid._built = true;
      kpiGrid._quotaKey = quotaKey;
      R.renderKpis(kpiGrid, stats, { quota, offline: store.offline, lastOkMs: store.lastOkAt });
      if (first) {
        kpiGrid._countUntil = now + 380;
        for (const key of ['active', 'queued', 'complete']) {
          const node = kpiGrid.querySelector(`[data-kpi="${key}"]`);
          if (node) { const v = Number(node.textContent); if (Number.isFinite(v)) motion.kpiCount(node, v); }
        }
      }
    } else if (!counting) {
      const set = (key, text) => {
        const n = kpiGrid.querySelector(`[data-kpi="${key}"]`);
        if (n) { n.textContent = text; n.dataset.dim = store.offline ? 'true' : 'false'; }
      };
      set('active', String(stats.active));
      set('speed', R.formatRate(stats.totalSpeedBps));
      set('queued', String(stats.queued));
      set('complete', String(stats.complete));
      if (quotaKey === 'on' && quota) {
        set('quota', `${R.formatBytes(quota.usedBytes)} / ${R.formatBytes(quota.limitBytes)}`);
        const bar = kpiGrid.querySelector('.quota-bar');
        if (bar) {
          const p = quota.limitBytes > 0 ? Math.min(1, quota.usedBytes / quota.limitBytes) : 0;
          bar.style.setProperty('--p', String(p));
          bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
          bar.dataset.uiState = quota.exceeded ? 'error' : 'downloading';
        }
        const note = kpiGrid.querySelector('.quota-note');
        if (note) {
          note.dataset.exceeded = quota.exceeded ? 'true' : 'false';
          note.textContent = quota.exceeded ? 'Quota exceeded — downloads are waiting' : 'Rolling window usage';
        }
      }
    }
    const upd = rootEl.querySelector('.dashboard-updated');
    if (upd) upd.textContent = store.lastOkAt ? `Last updated ${R.formatClock(store.lastOkAt)}` : '';
    const warn = rootEl.querySelector('.quota-warn');
    if (warn) {
      const show = state.prefs.quotaWarn90 !== false && quota && quota.enabled && quota.limitBytes > 0 && quota.usedBytes * 10 >= quota.limitBytes * 9;
      warn.hidden = !show;
      if (show) warn.textContent = `Traffic quota at ${Math.round((quota.usedBytes / quota.limitBytes) * 100)}% — downloads stop when it reaches 100%.`;
    }
  }

  function updateGraph() {
    if (!graphWrap) return;
    if (!graphWrap._svg) {
      R.renderSpeedGraph(graphWrap, store.speedSamples, { motion, animate: !graphAnimated, nowMs: Date.now() });
      graphAnimated = true;
      lastSamples = store.speedSamples;
      return;
    }
    if (store.speedSamples !== lastSamples) {
      lastSamples = store.speedSamples;
      R.renderSpeedGraph(graphWrap, store.speedSamples, { motion, animate: false, nowMs: Date.now() });
    }
  }

  function updatePreview() {
    if (!previewWrap) return;
    const now = Date.now();
    const items = store.jobs.filter((j) => R.uiStateOf(j.state) === 'downloading').slice(0, 5);
    if (items.length === 0) {
      if (previewWrap._list) { previewWrap.textContent = ''; previewWrap._list = null; previewRows.clear(); }
      if (!previewWrap.querySelector('.preview-empty')) {
        previewWrap.textContent = '';
        previewWrap.appendChild(h('p', { class: 'muted preview-empty', text: 'Nothing downloading right now.' }));
      }
      return;
    }
    if (!previewWrap._list) {
      previewWrap.textContent = '';
      previewWrap._list = h('ul', { class: 'preview-list' });
      previewWrap.appendChild(previewWrap._list);
      previewRows.clear();
    }
    const list = previewWrap._list;
    const seen = new Set();
    items.forEach((job, index) => {
      const id = String(job.id);
      seen.add(id);
      let row = previewRows.get(id);
      if (!row) {
        const nameEl = h('span', { class: 'name-text', title: R.jobDisplayName(job) });
        const bar = R.createProgress(R.uiStateOf(job.state));
        const pauseBtn = h('button', { type: 'button', class: 'btn btn-icon row-action', 'data-action': 'pause', 'data-job': id, 'aria-label': `Pause ${R.jobDisplayName(job)}`, title: 'Pause' }, [R.icon('pause', 'icon icon-sm')]);
        const speedEl = h('span', { class: 'speed', text: '—' });
        const li = h('li', { class: 'preview-item' }, [h('div', { class: 'preview-name' }, [nameEl, bar]), speedEl, pauseBtn]);
        motion.rowIn(li);
        row = { li, bar, speedEl, pauseBtn, nameEl };
        previewRows.set(id, row);
      }
      const name = R.jobDisplayName(job);
      if (row.nameEl.textContent !== name) { row.nameEl.textContent = name; row.nameEl.title = name; }
      R.updateProgress(row.bar, job, now, { interpolated: interpolateBytes(job, now) });
      row.speedEl.textContent = R.formatRate(job.speedBps);
      const assembling = job.state === 'assembling';
      row.pauseBtn.disabled = assembling;
      if (assembling) { row.pauseBtn.setAttribute('aria-disabled', 'true'); row.pauseBtn.title = 'Finishing parts — wait for it to complete'; }
      else { row.pauseBtn.removeAttribute('aria-disabled'); row.pauseBtn.title = 'Pause'; }
      const current = list.children[index] || null;
      if (current !== row.li) list.insertBefore(row.li, current);
    });
    for (const [id, row] of [...previewRows.entries()]) {
      if (seen.has(id)) continue;
      previewRows.delete(id);
      row.li.remove();
    }
  }

  function updateQuickActions() {
    if (!rootEl) return;
    const offline = store.offline;
    const stats = R.computeStats(store.jobs);
    const pauseBtn = rootEl.querySelector('[data-action="pause-all"]');
    const resumeBtn = rootEl.querySelector('[data-action="resume-all"]');
    const stopBtn = rootEl.querySelector('[data-action="stop-all"]');
    if (pauseBtn) pauseBtn.disabled = offline || (stats.active + stats.queued === 0);
    if (resumeBtn) resumeBtn.disabled = offline || (stats.paused + stats.error === 0);
    if (stopBtn) stopBtn.disabled = offline || !store.queues.some((q) => q.active);
  }

  function updateMain() {
    if (!rootEl || mode !== 'main') return;
    const now = Date.now();
    updateKpis();
    updateGraph();
    updatePreview();
    updateQuickActions();
    if (!quotaBusy && now - lastQuotaAt > 5000) {
      lastQuotaAt = now;
      quotaBusy = true;
      store.refreshQuota().finally(() => { quotaBusy = false; scheduleFrame(); });
    }
  }

  screen.mount = (root) => {
    rootEl = root;
    mounted = true;
    loading = store.loading;
    showSkel = false;
    mode = '';
    graphAnimated = false;
    lastSamples = null;
    kpiGrid = null; graphWrap = null; previewWrap = null;
    previewRows.clear();
    skelTimer = setTimeout(() => {
      if (mounted && loading && currentScreen === screen) { showSkel = true; paint(); }
    }, SKELETON_DELAY_MS);
    lastQuotaAt = 0;
    void store.refreshQuota().then(() => scheduleFrame());
    if (!store.queues.length) void store.refreshQueues().then(() => scheduleFrame());
    paint();
  };

  screen.update = () => {
    if (!mounted) return;
    if (loading && !store.loading) {
      loading = false;
      if (skelTimer) clearTimeout(skelTimer);
      paint();
      return;
    }
    if (loading) return;
    const next = currentMode();
    if (next !== mode) { paint(); return; }
    if (mode === 'main') updateMain();
    else if (mode === 'empty' || mode === 'error') { /* static content; Retry/Add handle themselves */ }
  };

  screen.reload = async () => {
    await store.refreshQuota();
    scheduleFrame();
  };

  screen.destroy = () => {
    mounted = false;
    if (skelTimer) clearTimeout(skelTimer);
    if (graphWrap && graphWrap._svg) graphWrap._svg = null;
  };

  return screen;
}

/* ---------------- Active / Queue screen (§2.2) ---------------- */

function createActiveScreen() {
  const screen = { name: 'active' };
  const CHIPS = [
    { id: 'all', label: 'All' }, { id: 'downloading', label: 'Downloading' }, { id: 'queued', label: 'Queued' },
    { id: 'paused', label: 'Paused' }, { id: 'error', label: 'Error' },
  ];
  const COLS = [
    { key: 'name', label: 'Name' }, { key: 'category', label: 'Category' }, { key: 'progress', label: 'Progress' },
    { key: 'speed', label: 'Speed' }, { key: 'eta', label: 'ETA' }, { key: 'queue', label: 'Queue' },
  ];
  let rootEl = null;
  let thead = null;
  let tbody = null;
  let tableWrap = null;
  let caption = null;
  let toolbarEl = null;
  let queueCardsEl = null;
  let viewHint = null;
  let loading = true;
  let showSkel = false;
  let skelTimer = null;
  let mounted = false;
  let mode = '';
  let queueReloading = false;
  let lastQueueOpts = '';

  function nonTerminalJobs() {
    return store.jobs.filter((j) => j.state !== 'complete' && j.state !== 'cancelled');
  }

  function viewJobs() {
    const filtered = R.filterJobs(nonTerminalJobs(), { query: state.query, chip: state.chip, queue: state.queueFilter });
    return R.sortJobs(filtered, state.sorts.active);
  }

  function currentMode() {
    if (loading) return showSkel ? 'skeleton' : 'blank';
    if (store.lastOkAt === null && store.lastError) return 'error';
    return 'content';
  }

  function updateSortHeaders() {
    if (!thead) return;
    for (const th of thead.querySelectorAll('th[data-col]')) {
      const key = th.dataset.col;
      const active = state.sorts.active.key === key;
      th.setAttribute('aria-sort', active ? (state.sorts.active.dir === 'asc' ? 'ascending' : 'descending') : 'none');
      const ind = th.querySelector('.sort-ind');
      if (ind) ind.textContent = active ? (state.sorts.active.dir === 'asc' ? ' ▲' : ' ▼') : '';
    }
  }

  function queueFilterOptions() {
    const names = [];
    for (const q of store.queues) if (q.name && !names.includes(q.name)) names.push(q.name);
    for (const j of store.jobs) if (j._queueName && !names.includes(j._queueName)) names.push(j._queueName);
    return names;
  }

  function refreshQueueFilter() {
    if (!toolbarEl) return;
    const select = toolbarEl.querySelector('#active-queue-filter');
    if (!select) return;
    const names = queueFilterOptions();
    const sig = names.join('\u0001');
    if (sig !== lastQueueOpts) {
      lastQueueOpts = sig;
      select.textContent = '';
      select.appendChild(h('option', { value: '', text: 'All queues' }));
      for (const name of names) select.appendChild(h('option', { value: name, text: name }));
    }
    if (state.queueFilter && !names.includes(state.queueFilter)) state.queueFilter = '';
    select.value = state.queueFilter;
  }

  function syncRowStates() {
    if (!tbody) return;
    const rows = [...tbody.children].filter((n) => n.matches && n.matches('tr[data-id]'));
    const ids = rows.map((r) => r.dataset.id);
    for (const id of [...state.selection]) if (!ids.includes(id)) state.selection.delete(id);
    if (!ids.includes(state.focusId)) state.focusId = ids[0] || null;
    for (const r of rows) {
      const id = r.dataset.id;
      r.tabIndex = id === state.focusId ? 0 : -1;
      r.setAttribute('aria-selected', state.selection.has(id) ? 'true' : 'false');
    }
  }

  function selectRow(tr, ev) {
    const id = tr.dataset.id;
    const viewIds = viewJobs().map((j) => String(j.id));
    if (ev.shiftKey && state.anchorId && viewIds.includes(state.anchorId)) {
      const a = viewIds.indexOf(state.anchorId);
      const b = viewIds.indexOf(id);
      const lo = Math.min(a, b);
      const hi = Math.max(a, b);
      state.selection = new Set(viewIds.slice(lo, hi + 1));
    } else if (ev.ctrlKey || ev.metaKey) {
      if (state.selection.has(id)) state.selection.delete(id); else state.selection.add(id);
      state.anchorId = id;
    } else {
      state.selection = new Set([id]);
      state.anchorId = id;
    }
    state.focusId = id;
    syncRowStates();
  }

  function onTableKeydown(ev) {
    const tr = ev.target.closest && ev.target.closest('tr[data-id]');
    if (!tr) return;
    const k = K.mapTableKey(ev, { editable: K.isEditableTarget(ev.target) });
    if (!k) return;
    const rows = [...tbody.children].filter((n) => n.matches && n.matches('tr[data-id]'));
    const idx = rows.indexOf(tr);
    const jobs = viewJobs();
    if (k.type === 'move' || k.type === 'edge') {
      ev.preventDefault();
      const next = k.type === 'move' ? rows[K.nextRovingIndex(idx, rows.length, k.delta)] : rows[K.edgeIndex(rows.length, k.edge)];
      if (next) { state.focusId = next.dataset.id; next.focus(); syncRowStates(); }
    } else if (k.type === 'toggle-select') {
      ev.preventDefault();
      const id = tr.dataset.id;
      if (state.selection.has(id)) state.selection.delete(id); else state.selection.add(id);
      state.anchorId = id;
      syncRowStates();
    } else if (k.type === 'select-all') {
      ev.preventDefault();
      state.selection = new Set(rows.map((r) => r.dataset.id));
      syncRowStates();
    } else if (k.type === 'open') {
      ev.preventDefault();
      void openInspector(tr.dataset.id);
    } else if (k.type === 'pause-resume') {
      ev.preventDefault();
      pauseResumeSelected(jobs);
    } else if (k.type === 'delete') {
      ev.preventDefault();
      deleteSelected(jobs);
    } else if (k.type === 'context-menu') {
      ev.preventDefault();
      const rect = tr.getBoundingClientRect();
      if (!state.selection.has(tr.dataset.id)) state.selection = new Set([tr.dataset.id]);
      syncRowStates();
      openContextMenu(rect.left + 24, rect.bottom, selectedJobsFromView(jobs), tr);
    }
  }

  function onRowClick(ev) {
    const btn = ev.target.closest('[data-action]');
    if (btn) {
      if (btn.disabled) return;
      void runAction(btn.dataset.action, [btn.dataset.job]);
      return;
    }
    const tr = ev.target.closest('tr[data-id]');
    if (!tr) return;
    selectRow(tr, ev);
  }

  function onRowContext(ev) {
    const tr = ev.target.closest('tr[data-id]');
    if (!tr) return;
    ev.preventDefault();
    if (!state.selection.has(tr.dataset.id)) state.selection = new Set([tr.dataset.id]);
    state.focusId = tr.dataset.id;
    state.anchorId = tr.dataset.id;
    syncRowStates();
    openContextMenu(ev.clientX, ev.clientY, selectedJobsFromView(viewJobs()), tr);
  }

  function buildContent() {
    rootEl.textContent = '';
    const chipGroup = h('div', { class: 'toolbar', role: 'group', 'aria-label': 'Filter by state' });
    for (const c of CHIPS) {
      chipGroup.appendChild(h('button', {
        type: 'button', class: 'chip', 'data-chip': c.id,
        'aria-pressed': state.chip === c.id ? 'true' : 'false', text: c.label,
      }));
    }
    chipGroup.addEventListener('click', (ev) => {
      const chip = ev.target.closest('[data-chip]');
      if (!chip) return;
      state.chip = chip.dataset.chip;
      for (const b of chipGroup.querySelectorAll('[data-chip]')) b.setAttribute('aria-pressed', b === chip ? 'true' : 'false');
      scheduleFrame();
    });
    const queueSelect = h('select', { id: 'active-queue-filter', class: 'input select', 'aria-label': 'Filter by queue' });
    queueSelect.addEventListener('change', () => { state.queueFilter = queueSelect.value; scheduleFrame(); });
    lastQueueOpts = '';
    refreshQueueFilter();
    toolbarEl = h('div', { class: 'toolbar' }, [chipGroup, h('span', { class: 'toolbar-spacer' }), queueSelect]);

    thead = h('thead');
    const headRow = h('tr');
    for (const col of COLS) {
      const ind = h('span', { class: 'sort-ind', 'aria-hidden': 'true' });
      const btn = h('button', { type: 'button', class: 'th-sort', 'data-sort': col.key }, [h('span', { text: col.label }), ind]);
      btn.addEventListener('click', () => {
        const cur = state.sorts.active;
        if (cur.key === col.key) cur.dir = cur.dir === 'asc' ? 'desc' : 'asc';
        else { cur.key = col.key; cur.dir = 'asc'; }
        updateSortHeaders();
        scheduleFrame();
      });
      headRow.appendChild(h('th', { scope: 'col', 'data-col': col.key, 'aria-sort': 'none' }, [btn]));
    }
    headRow.appendChild(h('th', { scope: 'col', text: 'Actions' }));
    thead.appendChild(headRow);

    caption = h('caption');
    tbody = h('tbody');
    tbody.addEventListener('click', onRowClick);
    tbody.addEventListener('dblclick', (ev) => {
      if (ev.target.closest('[data-action]')) return;
      const tr = ev.target.closest('tr[data-id]');
      if (tr) void openInspector(tr.dataset.id);
    });
    tbody.addEventListener('contextmenu', onRowContext);
    tbody.addEventListener('keydown', onTableKeydown);
    tbody.addEventListener('focusin', (ev) => {
      const tr = ev.target.closest && ev.target.closest('tr[data-id]');
      if (!tr) return;
      if (state.focusId !== tr.dataset.id) { state.focusId = tr.dataset.id; syncRowStates(); }
    });
    const table = h('table', { class: 'table' }, [caption, thead, tbody]);
    tableWrap = h('div', { class: 'table-wrap' }, [table]);

    viewHint = h('p', { class: 'muted', hidden: true });

    queueCardsEl = h('div', { class: 'queue-grid' });
    queueCardsEl.addEventListener('click', onQueueClick);
    const queuesSection = h('section', { 'aria-label': 'Queues' }, [
      h('div', { class: 'section-head' }, [h('h2', { text: 'Queues' })]),
      queueCardsEl,
    ]);

    rootEl.append(toolbarEl, tableWrap, viewHint, queuesSection);
    updateSortHeaders();
    renderQueues();
  }

  function buildQueues() {
    if (!queueCardsEl) return;
    queueCardsEl.textContent = '';
    const queues = store.queues;
    if (!queues.length) {
      queueCardsEl.appendChild(h('p', { class: 'muted', text: loading ? 'Loading queues…' : 'No queues reported by the engine.' }));
      return;
    }
    const offline = store.offline;
    for (const q of queues) {
      const isMain = q.name === 'Main';
      const card = h('article', { class: 'card queue-card', 'data-queue': q.name });
      const head = h('div', { class: 'queue-card-head' }, [
        h('h3', { class: 'queue-card-title', text: q.name }),
        h('span', { class: 'muted', text: q.active ? 'Active' : 'Stopped' }),
      ]);
      const meta = h('p', { class: 'queue-meta', text: `${(q.items || []).length} item${(q.items || []).length === 1 ? '' : 's'} · concurrency ${q.concurrency}` });
      const concInput = h('input', { type: 'number', class: 'input queue-conc-input', min: '1', max: '10', step: '1', value: String(q.concurrency), 'aria-label': `Concurrency for ${q.name}` });
      concInput.style.width = '80px';
      const actions = h('div', { class: 'queue-actions' }, [
        h('button', { type: 'button', class: 'btn btn-sm btn-primary', 'data-queue-action': 'queue-start', 'data-queue': q.name, disabled: offline || q.active, text: 'Start' }),
        h('button', { type: 'button', class: 'btn btn-sm', 'data-queue-action': 'queue-stop', 'data-queue': q.name, disabled: offline || !q.active, text: 'Stop' }),
        h('label', { class: 'field-label', for: `q-conc-${q.name}`, text: 'Concurrency' }),
        concInput,
        h('button', { type: 'button', class: 'btn btn-sm', 'data-queue-action': 'queue-concurrency', 'data-queue': q.name, disabled: offline, text: 'Apply' }),
      ]);
      if (!isMain) {
        actions.appendChild(h('button', { type: 'button', class: 'btn btn-sm btn-ghost', 'data-queue-action': 'queue-delete', 'data-queue': q.name, disabled: offline, 'aria-label': `Delete queue ${q.name}`, text: 'Delete' }));
      }
      const list = h('ul', { class: 'queue-items' });
      const items = Array.isArray(q.items) ? q.items : [];
      if (!items.length) list.appendChild(h('li', { class: 'muted', text: 'No items in this queue.' }));
      for (const jobId of items) {
        const job = store.jobsMap.get(String(jobId));
        const name = job ? R.jobDisplayName(job) : `Job ${jobId}`;
        const li = h('li', {}, [h('span', { class: 'truncate', text: name, title: name })]);
        if (!isMain && job) {
          li.appendChild(h('button', { type: 'button', class: 'btn btn-sm btn-ghost', 'data-queue-action': 'queue-remove-job', 'data-queue': q.name, 'data-job': String(jobId), disabled: offline, 'aria-label': `Remove ${name} from ${q.name} and move it back to Main`, title: 'Remove from queue (moves back to Main)', text: 'Remove from queue' }));
        }
        list.appendChild(li);
      }
      card.append(head, meta, actions, list);
      queueCardsEl.appendChild(card);
    }
  }

  function renderQueues() {
    if (mode !== 'content') return;
    buildQueues();
  }

  async function refreshQueuesAndPaint() {
    if (queueReloading) return;
    queueReloading = true;
    try { await store.refreshQueues(); } finally { queueReloading = false; }
    renderQueues();
    scheduleFrame();
  }

  async function queueCall(fn, okMessage) {
    if (store.offline) {
      toast('Engine disconnected — controls are disabled until it reconnects', { kind: 'error' });
      return;
    }
    const res = await fn();
    if (res && res.ok) { if (okMessage) toast(okMessage); }
    else { errorToast(res, 'Queue action failed'); if (res && res.error && res.error.code === 'E_STATE') { /* refresh below */ } }
    await refreshQueuesAndPaint();
    await store.pollOnce();
    scheduleFrame();
  }

  function onQueueClick(ev) {
    const btn = ev.target.closest('[data-queue-action]');
    if (!btn || btn.disabled) return;
    const name = btn.dataset.queue;
    const act = btn.dataset.queueAction;
    if (act === 'queue-start') void queueCall(() => store.actions.queueStart(name), `Queue ${name} started`);
    else if (act === 'queue-stop') void queueCall(() => store.actions.queueStop(name), `Queue ${name} stopped`);
    else if (act === 'queue-remove-job') void runAction('remove-from-queue', [btn.dataset.job], { queue: name });
    else if (act === 'queue-delete') {
      void (async () => {
        const answer = await confirmDialog({
          title: 'Delete queue?',
          text: `Delete queue "${name}"? Unfinished and errored items move to Main. No jobs or files are deleted.`,
          confirmLabel: 'Delete queue',
          danger: true,
        });
        if (!answer.confirmed) return;
        await queueCall(() => store.actions.queueRemove(name), `Queue ${name} deleted`);
      })();
    } else if (act === 'queue-concurrency') {
      const card = btn.closest('.queue-card');
      const input = card ? card.querySelector('.queue-conc-input') : null;
      const raw = input ? input.value.trim() : '';
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isInteger(n) || n < 1 || n > 10) {
        toast('Concurrency must be a whole number 1–10', { kind: 'error' });
        void refreshQueuesAndPaint();
        return;
      }
      void queueCall(() => store.actions.queueSetConcurrency(name, n), `Concurrency for ${name} set to ${n}`);
    }
  }

  function updateContent() {
    if (!tbody) return;
    const all = nonTerminalJobs();
    const jobs = viewJobs();
    caption.textContent = `Active downloads — ${jobs.length} item${jobs.length === 1 ? '' : 's'}`;
    refreshQueueFilter();
    R.syncJobRows(tbody, jobs, {
      motion,
      now: () => Date.now(),
      interpolated: (job, nowMs) => interpolateBytes(job, nowMs),
      isDirty: (id) => store.isDirty(String(id)),
    });
    syncRowStates();
    if (viewHint) {
      const showHint = all.length > 0 && jobs.length === 0;
      viewHint.hidden = !showHint;
      viewHint.textContent = showHint ? 'No downloads match the current filter.' : '';
    }
    if (tableWrap) tableWrap.dataset.stale = store.offline ? 'true' : 'false';
    // keep queue-card offline state and item labels fresh without rebuilding every frame
    if (store.offline) {
      for (const b of queueCardsEl ? queueCardsEl.querySelectorAll('[data-queue-action]') : []) b.disabled = true;
      for (const inp of queueCardsEl ? queueCardsEl.querySelectorAll('.queue-conc-input') : []) inp.disabled = true;
    } else if (queueCardsEl) {
      for (const b of queueCardsEl.querySelectorAll('[data-queue-action]')) {
        const q = store.queues.find((x) => x.name === b.dataset.queue);
        if (!q) continue;
        if (b.dataset.queueAction === 'queue-start') b.disabled = q.active;
        else if (b.dataset.queueAction === 'queue-stop') b.disabled = !q.active;
        else b.disabled = false;
      }
      for (const inp of queueCardsEl.querySelectorAll('.queue-conc-input')) inp.disabled = false;
    }
  }

  function paint() {
    if (!rootEl) return;
    const next = currentMode();
    if (next === mode) {
      if (next === 'content') updateContent();
      return;
    }
    mode = next;
    rootEl.setAttribute('aria-busy', next === 'skeleton' ? 'true' : 'false');
    if (next === 'blank') { rootEl.textContent = ''; return; }
    if (next === 'skeleton') {
      rootEl.textContent = '';
      for (const node of skeletonBlock('row', 6)) rootEl.appendChild(node);
      return;
    }
    if (next === 'error') {
      rootEl.textContent = '';
      rootEl.appendChild(errorPanel('Couldn’t load active downloads', store.lastError ? store.lastError.message : ''));
      return;
    }
    buildContent();
    updateContent();
  }

  screen.mount = (root) => {
    rootEl = root;
    mounted = true;
    loading = store.loading;
    showSkel = false;
    mode = '';
    thead = null; tbody = null; tableWrap = null; caption = null; toolbarEl = null; queueCardsEl = null; viewHint = null;
    state.selection = new Set();
    state.anchorId = null;
    state.focusId = null;
    skelTimer = setTimeout(() => {
      if (mounted && loading && currentScreen === screen) { showSkel = true; paint(); }
    }, SKELETON_DELAY_MS);
    paint();
    void refreshQueuesAndPaint();
  };

  screen.update = () => {
    if (!mounted) return;
    if (loading && !store.loading) {
      loading = false;
      if (skelTimer) clearTimeout(skelTimer);
      paint();
      return;
    }
    if (loading) return;
    const next = currentMode();
    if (next !== mode) { paint(); return; }
    if (mode === 'content') updateContent();
  };

  screen.reload = async () => {
    await store.refreshQueues();
    if (mode === 'content') {
      renderQueues();
      updateContent();
    }
  };

  screen.destroy = () => {
    mounted = false;
    if (skelTimer) clearTimeout(skelTimer);
  };

  return screen;
}

/* ---------------- Completed screen (§2.3) ---------------- */

function createCompletedScreen() {
  const screen = { name: 'completed' };
  const COLS = [
    { key: 'name', label: 'Name' }, { key: 'category', label: 'Category' }, { key: 'size', label: 'Size' },
    { key: 'completed', label: 'Completed at' }, { key: 'folder', label: 'Folder' },
  ];
  let rootEl = null;
  let thead = null;
  let tbody = null;
  let tableWrap = null;
  let caption = null;
  let bulkBtn = null;
  let viewHint = null;
  let loading = true;
  let showSkel = false;
  let skelTimer = null;
  let mounted = false;
  let mode = '';
  const detailsAsked = new Set();
  const detailQueue = [];
  let draining = false;

  function allTerminal() {
    return store.jobs.filter((j) => j.state === 'complete' || j.state === 'cancelled');
  }

  function viewJobs() {
    const terminal = allTerminal();
    const q = state.query.trim().toLowerCase();
    const filtered = q
      ? terminal.filter((j) => `${R.jobDisplayName(j)} ${j.url || ''} ${j._category || ''} ${j._destPath || ''}`.toLowerCase().includes(q))
      : terminal;
    return R.sortJobs(filtered, state.sorts.completed);
  }

  function currentMode() {
    if (loading) return showSkel ? 'skeleton' : 'blank';
    if (store.lastOkAt === null && store.lastError) return 'error';
    return 'content';
  }

  async function drainDetails() {
    if (draining) return;
    draining = true;
    try {
      while (detailQueue.length) {
        const id = detailQueue.shift();
        await store.ensureDetails(id);
      }
    } finally {
      draining = false;
      scheduleFrame();
    }
  }

  function requestMissingDetails(jobs) {
    let added = false;
    for (const job of jobs) {
      const id = String(job.id);
      if (detailsAsked.has(id) || store.detailCache.has(id)) continue;
      detailsAsked.add(id);
      detailQueue.push(id);
      added = true;
    }
    if (added) void drainDetails();
  }

  function updateSortHeaders() {
    if (!thead) return;
    for (const th of thead.querySelectorAll('th[data-col]')) {
      const key = th.dataset.col;
      const active = state.sorts.completed.key === key;
      th.setAttribute('aria-sort', active ? (state.sorts.completed.dir === 'asc' ? 'ascending' : 'descending') : 'none');
      const ind = th.querySelector('.sort-ind');
      if (ind) ind.textContent = active ? (state.sorts.completed.dir === 'asc' ? ' ▲' : ' ▼') : '';
    }
  }

  function syncRowStates() {
    if (!tbody) return;
    const rows = [...tbody.children].filter((n) => n.matches && n.matches('tr[data-id]'));
    const ids = rows.map((r) => r.dataset.id);
    for (const id of [...state.selection]) if (!ids.includes(id)) state.selection.delete(id);
    if (!ids.includes(state.focusId)) state.focusId = ids[0] || null;
    for (const r of rows) {
      const id = r.dataset.id;
      r.tabIndex = id === state.focusId ? 0 : -1;
      r.setAttribute('aria-selected', state.selection.has(id) ? 'true' : 'false');
    }
  }

  function createRow(job) {
    const tr = h('tr', { tabindex: '-1', 'aria-selected': 'false', dataset: { id: String(job.id) } });
    const nameCell = h('td', { class: 'name-cell' });
    const catCell = h('td', { class: 'category-cell truncate' });
    const sizeCell = h('td', { class: 'size-cell', text: '—' });
    const doneCell = h('td', { class: 'clock', text: '—' });
    const folderCell = h('td', { class: 'folder-cell mono truncate', text: '—' });
    const actionsCell = h('td', { class: 'col-actions' });
    tr._parts = { nameCell, catCell, sizeCell, doneCell, folderCell, actionsCell };
    tr.append(nameCell, catCell, sizeCell, doneCell, folderCell, actionsCell);
    updateRow(tr, job);
    motion.rowIn(tr);
    return tr;
  }

  function updateRow(tr, job) {
    const p = tr._parts;
    const name = R.jobDisplayName(job);
    const key = `${job.state}|${name}`;
    if (tr._key !== key) {
      tr._key = key;
      p.nameCell.textContent = '';
      p.nameCell.appendChild(h('div', { class: 'name-line' }, [
        R.createBadge(job),
        h('span', { class: 'name-text', text: name, title: name }),
      ]));
      p.actionsCell.textContent = '';
      const actions = R.rowActions(job);
      for (const a of actions) {
        const glyph = a.id === 'properties' ? 'external' : a.glyph;
        p.actionsCell.appendChild(h('button', {
          type: 'button', class: 'btn btn-icon row-action', 'data-action': a.id, 'data-job': String(job.id),
          'aria-label': `${a.label}: ${name}`, title: a.label,
        }, [R.icon(glyph, 'icon icon-sm')]));
      }
    }
    p.catCell.textContent = job._category || '—';
    p.catCell.title = job._category || '';
    p.sizeCell.textContent = job.bytesTotal === null || job.bytesTotal === undefined ? '—' : R.formatBytes(job.bytesTotal);
    p.doneCell.textContent = job._updatedAtS ? R.formatDateTime(job._updatedAtS) : '—';
    p.folderCell.textContent = job._destPath || '—';
    p.folderCell.title = job._destPath || '';
  }

  function syncRows(jobs) {
    if (!tbody) return;
    const rows = tbody._rows || (tbody._rows = new Map());
    const seen = new Set();
    for (const job of jobs) {
      const id = String(job.id);
      seen.add(id);
      let tr = rows.get(id);
      if (!tr) { tr = createRow(job); rows.set(id, tr); }
      else updateRow(tr, job);
    }
    for (const [id, tr] of [...rows.entries()]) {
      if (seen.has(id)) continue;
      rows.delete(id);
      motion.rowOut(tr, () => { if (tr.parentNode) tr.parentNode.removeChild(tr); });
    }
    jobs.forEach((job, i) => {
      const tr = rows.get(String(job.id));
      const current = tbody.children[i] || null;
      if (tr && tr !== current) tbody.insertBefore(tr, current);
    });
  }

  function selectRow(tr, ev) {
    const id = tr.dataset.id;
    const viewIds = viewJobs().map((j) => String(j.id));
    if (ev.shiftKey && state.anchorId && viewIds.includes(state.anchorId)) {
      const a = viewIds.indexOf(state.anchorId);
      const b = viewIds.indexOf(id);
      state.selection = new Set(viewIds.slice(Math.min(a, b), Math.max(a, b) + 1));
    } else if (ev.ctrlKey || ev.metaKey) {
      if (state.selection.has(id)) state.selection.delete(id); else state.selection.add(id);
      state.anchorId = id;
    } else {
      state.selection = new Set([id]);
      state.anchorId = id;
    }
    state.focusId = id;
    syncRowStates();
  }

  function onTableKeydown(ev) {
    const tr = ev.target.closest && ev.target.closest('tr[data-id]');
    if (!tr) return;
    const k = K.mapTableKey(ev, { editable: K.isEditableTarget(ev.target) });
    if (!k) return;
    const rows = [...tbody.children].filter((n) => n.matches && n.matches('tr[data-id]'));
    const idx = rows.indexOf(tr);
    const jobs = viewJobs();
    if (k.type === 'move' || k.type === 'edge') {
      ev.preventDefault();
      const next = k.type === 'move' ? rows[K.nextRovingIndex(idx, rows.length, k.delta)] : rows[K.edgeIndex(rows.length, k.edge)];
      if (next) { state.focusId = next.dataset.id; next.focus(); syncRowStates(); }
    } else if (k.type === 'toggle-select') {
      ev.preventDefault();
      const id = tr.dataset.id;
      if (state.selection.has(id)) state.selection.delete(id); else state.selection.add(id);
      state.anchorId = id;
      syncRowStates();
    } else if (k.type === 'select-all') {
      ev.preventDefault();
      state.selection = new Set(rows.map((r) => r.dataset.id));
      syncRowStates();
    } else if (k.type === 'open') {
      ev.preventDefault();
      void openInspector(tr.dataset.id);
    } else if (k.type === 'delete') {
      ev.preventDefault();
      deleteSelected(jobs);
    } else if (k.type === 'context-menu') {
      ev.preventDefault();
      const rect = tr.getBoundingClientRect();
      if (!state.selection.has(tr.dataset.id)) state.selection = new Set([tr.dataset.id]);
      syncRowStates();
      openContextMenu(rect.left + 24, rect.bottom, selectedJobsFromView(jobs), tr);
    }
  }

  async function deleteAllCompleted() {
    if (store.offline) { toast('Engine disconnected — controls are disabled until it reconnects', { kind: 'error' }); return; }
    const completeJobs = store.jobs.filter((j) => j.state === 'complete');
    if (!completeJobs.length) return;
    const n = completeJobs.length;
    const answer = await confirmDialog({
      title: 'Delete all completed?',
      text: `Remove ${n} completed item${n === 1 ? '' : 's'} from the list? Cancelled items are not touched. Downloaded files are kept unless you tick the box below.`,
      confirmLabel: `Delete ${n} item${n === 1 ? '' : 's'}`,
      withCheck: true,
      checkLabel: 'Also delete files from disk',
      danger: true,
    });
    if (!answer.confirmed) return;
    let failed = null;
    for (const job of completeJobs) {
      const res = await store.actions.remove(job.id, answer.checked);
      if (!res.ok) failed = res;
    }
    if (failed) handleResult(failed); else toast(`Deleted ${n} completed item${n === 1 ? '' : 's'}`);
    await afterMutation();
  }

  function buildContent() {
    rootEl.textContent = '';
    bulkBtn = h('button', { type: 'button', class: 'btn btn-sm', 'data-action': 'delete-all-completed', text: 'Delete all completed' });
    const toolbar = h('div', { class: 'toolbar' }, [h('span', { class: 'toolbar-spacer' }), bulkBtn]);
    thead = h('thead');
    const headRow = h('tr');
    for (const col of COLS) {
      const ind = h('span', { class: 'sort-ind', 'aria-hidden': 'true' });
      const btn = h('button', { type: 'button', class: 'th-sort', 'data-sort': col.key }, [h('span', { text: col.label }), ind]);
      btn.addEventListener('click', () => {
        const cur = state.sorts.completed;
        if (cur.key === col.key) cur.dir = cur.dir === 'asc' ? 'desc' : 'asc';
        else { cur.key = col.key; cur.dir = 'asc'; }
        updateSortHeaders();
        scheduleFrame();
      });
      headRow.appendChild(h('th', { scope: 'col', 'data-col': col.key, 'aria-sort': 'none' }, [btn]));
    }
    headRow.appendChild(h('th', { scope: 'col', text: 'Actions' }));
    thead.appendChild(headRow);

    caption = h('caption');
    tbody = h('tbody');
    tbody.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-action]');
      if (btn) { if (!btn.disabled) void runAction(btn.dataset.action, [btn.dataset.job]); return; }
      const tr = ev.target.closest('tr[data-id]');
      if (tr) selectRow(tr, ev);
    });
    tbody.addEventListener('dblclick', (ev) => {
      if (ev.target.closest('[data-action]')) return;
      const tr = ev.target.closest('tr[data-id]');
      if (tr) void openInspector(tr.dataset.id);
    });
    tbody.addEventListener('contextmenu', (ev) => {
      const tr = ev.target.closest('tr[data-id]');
      if (!tr) return;
      ev.preventDefault();
      if (!state.selection.has(tr.dataset.id)) state.selection = new Set([tr.dataset.id]);
      state.focusId = tr.dataset.id;
      state.anchorId = tr.dataset.id;
      syncRowStates();
      openContextMenu(ev.clientX, ev.clientY, selectedJobsFromView(viewJobs()), tr);
    });
    tbody.addEventListener('keydown', onTableKeydown);
    tbody.addEventListener('focusin', (ev) => {
      const tr = ev.target.closest && ev.target.closest('tr[data-id]');
      if (!tr) return;
      if (state.focusId !== tr.dataset.id) { state.focusId = tr.dataset.id; syncRowStates(); }
    });
    const table = h('table', { class: 'table' }, [caption, thead, tbody]);
    tableWrap = h('div', { class: 'table-wrap' }, [table]);
    viewHint = h('p', { class: 'muted', hidden: true });
    rootEl.append(toolbar, tableWrap, viewHint);
    bulkBtn.addEventListener('click', () => { void deleteAllCompleted(); });
    updateSortHeaders();
  }

  function updateContent() {
    if (!tbody) return;
    const terminal = allTerminal();
    const jobs = viewJobs();
    if (terminal.length === 0) {
      if (mode !== 'empty') {
        mode = 'empty';
        rootEl.textContent = '';
        rootEl.setAttribute('aria-busy', 'false');
        rootEl.appendChild(h('div', { class: 'card state-panel' }, [
          h('h2', { text: 'Nothing completed yet' }),
          h('p', { text: 'Finished downloads will appear here.' }),
          h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'add-url', text: 'Add URL' }),
        ]));
      }
      return;
    }
    if (mode === 'empty') { mode = 'content'; buildContent(); }
    const completeCount = store.jobs.filter((j) => j.state === 'complete').length;
    caption.textContent = `Completed downloads — ${jobs.length} item${jobs.length === 1 ? '' : 's'}${store.offline ? ' — showing cached rows (engine disconnected)' : ''}`;
    if (bulkBtn) {
      bulkBtn.textContent = `Delete all completed (${completeCount})`;
      bulkBtn.disabled = store.offline || completeCount === 0;
    }
    if (tableWrap) tableWrap.dataset.stale = store.offline ? 'true' : 'false';
    syncRows(jobs);
    syncRowStates();
    requestMissingDetails(jobs);
    if (viewHint) {
      const showHint = terminal.length > 0 && jobs.length === 0;
      viewHint.hidden = !showHint;
      viewHint.textContent = showHint ? 'No completed downloads match the search.' : '';
    }
    for (const btn of tbody.querySelectorAll('[data-action]')) {
      const localOnly = btn.dataset.action === 'open-file' || btn.dataset.action === 'open-folder';
      btn.disabled = store.offline && !localOnly;
    }
  }

  function paint() {
    if (!rootEl) return;
    const next = currentMode();
    if (next === 'content') {
      const terminal = allTerminal();
      const effective = terminal.length === 0 ? 'empty' : 'content';
      if (mode !== effective) {
        mode = effective;
        rootEl.setAttribute('aria-busy', 'false');
        if (effective === 'empty') {
          rootEl.textContent = '';
          rootEl.appendChild(h('div', { class: 'card state-panel' }, [
            h('h2', { text: 'Nothing completed yet' }),
            h('p', { text: 'Finished downloads will appear here.' }),
            h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'add-url', text: 'Add URL' }),
          ]));
          return;
        }
        buildContent();
      }
      updateContent();
      return;
    }
    if (next === mode) return;
    mode = next;
    rootEl.setAttribute('aria-busy', next === 'skeleton' ? 'true' : 'false');
    if (next === 'blank') { rootEl.textContent = ''; return; }
    if (next === 'skeleton') {
      rootEl.textContent = '';
      for (const node of skeletonBlock('row', 5)) rootEl.appendChild(node);
      return;
    }
    if (next === 'error') {
      rootEl.textContent = '';
      rootEl.appendChild(errorPanel('Couldn’t load completed downloads', store.lastError ? store.lastError.message : ''));
    }
  }

  screen.mount = (root) => {
    rootEl = root;
    mounted = true;
    loading = store.loading;
    showSkel = false;
    mode = '';
    thead = null; tbody = null; tableWrap = null; caption = null; bulkBtn = null; viewHint = null;
    state.selection = new Set();
    state.anchorId = null;
    state.focusId = null;
    skelTimer = setTimeout(() => {
      if (mounted && loading && currentScreen === screen) { showSkel = true; paint(); }
    }, SKELETON_DELAY_MS);
    paint();
  };

  screen.update = () => {
    if (!mounted) return;
    if (loading && !store.loading) {
      loading = false;
      if (skelTimer) clearTimeout(skelTimer);
      paint();
      return;
    }
    if (loading) return;
    paint();
  };

  screen.destroy = () => {
    mounted = false;
    if (skelTimer) clearTimeout(skelTimer);
  };

  return screen;
}

/* ---------------- Categories screen (§2.4) ---------------- */

function createCategoriesScreen() {
  const screen = { name: 'categories' };
  let rootEl = null;
  let tbody = null;
  let caption = null;
  let addBtn = null;
  let mounted = false;
  let loading = true;
  let showSkel = false;
  let skelTimer = null;
  let error = null;
  let mode = '';

  function filteredCategories() {
    const q = state.query.trim().toLowerCase();
    const list = store.categories || [];
    if (!q) return list;
    return list.filter((c) => `${c.name} ${R.joinList(c.extensions)} ${c.folder} ${(c.sites || []).join(' ')}`.toLowerCase().includes(q));
  }

  async function load() {
    loading = true;
    error = null;
    showSkel = false;
    skelTimer = setTimeout(() => {
      if (mounted && loading) { showSkel = true; paint(); }
    }, SKELETON_DELAY_MS);
    const res = await store.refreshCategories();
    if (skelTimer) clearTimeout(skelTimer);
    loading = false;
    showSkel = false;
    if (!res || !res.ok) error = (res && res.error) || { message: 'Could not load categories' };
    paint();
  }

  function fillRows() {
    if (!tbody) return;
    const cats = filteredCategories();
    caption.textContent = `Categories — ${cats.length} item${cats.length === 1 ? '' : 's'}`;
    tbody.textContent = '';
    const offline = store.offline;
    for (const c of cats) {
      const actions = h('td', { class: 'col-actions' });
      if (c.builtin) {
        actions.appendChild(h('span', { class: 'muted', text: '—' }));
      } else {
        actions.appendChild(h('button', { type: 'button', class: 'btn btn-icon row-action', 'data-action': 'edit-category', 'data-name': c.name, 'aria-label': `Edit category ${c.name}`, title: 'Edit', disabled: offline }, [R.icon('edit', 'icon icon-sm')]));
        actions.appendChild(h('button', { type: 'button', class: 'btn btn-icon row-action', 'data-action': 'delete-category', 'data-name': c.name, 'aria-label': `Delete category ${c.name}`, title: 'Delete', disabled: offline }, [R.icon('trash', 'icon icon-sm')]));
      }
      tbody.appendChild(h('tr', { dataset: { name: c.name } }, [
        h('td', { class: 'name-cell' }, [h('span', { class: 'name-text', text: c.name })]),
        h('td', { class: 'mono', text: R.joinList(c.extensions) || '—' }),
        h('td', { class: 'mono truncate', text: c.folder || '—', title: c.folder || '' }),
        h('td', { class: 'truncate', text: c.sites && c.sites.length ? c.sites.join(', ') : 'Any site', title: c.sites && c.sites.length ? c.sites.join(', ') : '' }),
        h('td', { text: c.builtin ? 'Built-in' : 'User' }),
        actions,
      ]));
    }
    if (addBtn) addBtn.disabled = offline;
  }

  function buildContent() {
    rootEl.textContent = '';
    addBtn = h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'add-category', text: 'Add category' });
    const head = h('div', { class: 'section-head' }, [h('h2', { text: 'Categories' }), addBtn]);
    caption = h('caption');
    tbody = h('tbody');
    const table = h('table', { class: 'table' }, [
      caption,
      h('thead', {}, [h('tr', {}, [
        h('th', { scope: 'col', text: 'Name' }),
        h('th', { scope: 'col', text: 'Extensions' }),
        h('th', { scope: 'col', text: 'Folder' }),
        h('th', { scope: 'col', text: 'Site allow list' }),
        h('th', { scope: 'col', text: 'Type' }),
        h('th', { scope: 'col', text: 'Actions' }),
      ])]),
      tbody,
    ]);
    const wrap = h('div', { class: 'table-wrap' }, [table]);
    rootEl.append(head, wrap);
    fillRows();
  }

  function paint() {
    if (!rootEl) return;
    let next;
    if (loading) next = showSkel ? 'skeleton' : 'blank';
    else if (error) next = 'error';
    else next = 'content';
    if (next === mode) {
      if (next === 'content') fillRows();
      return;
    }
    mode = next;
    rootEl.setAttribute('aria-busy', next === 'skeleton' ? 'true' : 'false');
    if (next === 'blank') { rootEl.textContent = ''; return; }
    if (next === 'skeleton') {
      rootEl.textContent = '';
      for (const node of skeletonBlock('row', 4)) rootEl.appendChild(node);
      return;
    }
    if (next === 'error') {
      rootEl.textContent = '';
      rootEl.appendChild(errorPanel('Couldn’t load categories', error ? error.message : ''));
      return;
    }
    buildContent();
  }

  screen.mount = (root) => {
    rootEl = root;
    mounted = true;
    mode = '';
    tbody = null; caption = null; addBtn = null;
    void load();
  };

  screen.update = () => {
    if (!mounted) return;
    if (!loading && !error && mode === 'content') fillRows();
  };

  screen.reload = load;

  screen.destroy = () => {
    mounted = false;
    if (skelTimer) clearTimeout(skelTimer);
  };

  return screen;
}

/* ---------------- shared settings-row builders ---------------- */

function makeRow(labelText, control, { hint = '', errorId = null, pending = false, labelFor = null } = {}) {
  const errorEl = h('p', { class: 'field-error', id: errorId, hidden: true });
  const info = h('div', { class: 'setting-info' }, [
    h('label', { class: 'setting-label', for: labelFor, text: labelText }),
    hint ? h('p', { class: 'field-hint', text: hint }) : null,
    pending ? h('span', { class: 'pending-note', text: 'Not enforced yet (v1.1)' }) : null,
  ]);
  const controlWrap = h('div', { class: 'setting-control', 'data-enforcement': pending ? 'pending' : null }, [control, errorEl]);
  return { row: h('div', { class: 'setting-row' }, [info, controlWrap]), errorEl, controlWrap };
}

function makeSwitch({ id, label, checked, onChange, disabled = false }) {
  const btn = h('button', {
    type: 'button', class: 'switch', role: 'switch', id, 'aria-label': label,
    'aria-checked': checked ? 'true' : 'false', disabled: disabled || null,
  }, [h('span', { class: 'switch-track' }, [h('span', { class: 'switch-knob' })])]);
  if (!disabled) {
    btn.addEventListener('click', async () => {
      const next = btn.getAttribute('aria-checked') !== 'true';
      const revert = () => btn.setAttribute('aria-checked', next ? 'false' : 'true');
      btn.setAttribute('aria-checked', next ? 'true' : 'false');
      try { await onChange(next, revert); } catch { revert(); }
    });
  }
  return btn;
}

function tickFor(controlWrap) {
  let tick = controlWrap.querySelector('.saved-tick');
  if (!tick) {
    tick = h('span', { class: 'saved-tick', hidden: true, text: 'Saved' });
    controlWrap.appendChild(tick);
  }
  return tick;
}

/* ---------------- Scheduler screen (§2.5) ---------------- */

function createSchedulerScreen() {
  const screen = { name: 'scheduler' };
  const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]; // Mon..Sun; bit = Date.getDay()
  const QUOTA_KEYS = ['limits.quota_enabled', 'limits.quota_megabytes', 'limits.quota_window_hours'];
  let rootEl = null;
  let mounted = false;
  let loading = true;
  let showSkel = false;
  let skelTimer = null;
  let error = null;
  let mode = '';
  let lastQueuesRef = null;
  let quotaCard = null;
  let quotaRefs = null;

  function getField(card, name) {
    return card.querySelector(`[data-field="${name}"]`);
  }

  function collectSchedule(card, q) {
    const errs = {};
    const startInput = getField(card, 'startMinute');
    const stopInput = getField(card, 'stopMinute');
    const start = R.parseHHMM(startInput ? startInput.value : '');
    if (start === null) errs.startMinute = 'Enter a time as HH:MM';
    const stop = R.parseHHMM(stopInput ? stopInput.value : '');
    if (stop === null) errs.stopMinute = 'Enter a time as HH:MM';
    const repeatRaw = (getField(card, 'repeatMinutes')?.value || '').trim();
    let repeat = 0;
    if (repeatRaw !== '' && repeatRaw !== '0') {
      if (!/^\d+$/.test(repeatRaw) || Number(repeatRaw) < 5 || Number(repeatRaw) > 1440) errs.repeatMinutes = 'Enter 5–1440 minutes, or leave blank for off';
      else repeat = Number(repeatRaw);
    }
    const retryRaw = (getField(card, 'retryCap')?.value || '').trim();
    let retryCap = null;
    if (retryRaw !== '') {
      if (!/^\d+$/.test(retryRaw) || Number(retryRaw) > 1000) errs.retryCap = 'Enter 0–1000 attempts, or leave blank for unlimited';
      else retryCap = Number(retryRaw);
    }
    const oneTimeRaw = (getField(card, 'oneTime')?.value || '').trim();
    let oneTime = null;
    if (oneTimeRaw !== '') {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(oneTimeRaw)) errs.oneTime = 'Use YYYY-MM-DD';
      else oneTime = oneTimeRaw;
    }
    let days = 0;
    for (const wd of DAY_ORDER) {
      const cb = card.querySelector(`[data-day="${wd}"]`);
      if (cb && cb.checked) days |= (1 << wd);
    }
    const sw = getField(card, 'enabledStart');
    const enabledStart = Boolean(sw && sw.getAttribute('aria-checked') === 'true');
    const enabledStop = q && q.schedule && typeof q.schedule.enabledStop === 'boolean' ? q.schedule.enabledStop : true;
    const schedule = {
      enabledStart, enabledStop,
      startMinute: start === null ? 0 : start,
      stopMinute: stop === null ? 0 : stop,
      days, oneTime, repeatMinutes: repeat, retryCap,
    };
    return { schedule, errs };
  }

  function showScheduleErrors(card, errs) {
    for (const el of card.querySelectorAll('.field-error[data-error-for]')) { el.hidden = true; el.textContent = ''; }
    for (const el of card.querySelectorAll('[data-field]')) { el.removeAttribute('aria-invalid'); el.removeAttribute('aria-describedby'); }
    for (const [name, msg] of Object.entries(errs || {})) {
      const errEl = card.querySelector(`.field-error[data-error-for="${name}"]`);
      const fieldEl = card.querySelector(`[data-field="${name}"]`);
      if (errEl) { errEl.hidden = false; errEl.textContent = msg; }
      if (fieldEl) fieldEl.setAttribute('aria-invalid', 'true');
    }
  }

  async function applySchedule(card, q) {
    if (store.offline) { toast('Engine disconnected — controls are disabled until it reconnects', { kind: 'error' }); return; }
    const { schedule, errs } = collectSchedule(card, q);
    if (Object.keys(errs).length) { showScheduleErrors(card, errs); return; }
    showScheduleErrors(card, {});
    const res = await store.actions.queueSetSchedule(q.name, schedule);
    if (!res.ok) {
      const errs2 = {};
      const f = res.error && res.error.data && res.error.data.field;
      if (typeof f === 'string' && f.startsWith('schedule.')) errs2[f.slice('schedule.'.length)] = res.error.message;
      showScheduleErrors(card, errs2);
      errorToast(res, 'Could not save the schedule');
      return;
    }
    toast(`Schedule saved for ${q.name}`);
    await afterMutation();
  }

  function buildQueueCard(q, index) {
    const sched = q.schedule || {};
    const card = h('article', { class: 'card queue-card', 'data-queue': q.name });
    const isMain = q.name === 'Main';
    const uid = (name) => `sched-${index}-${name}`;
    const errFor = (name) => h('p', { class: 'field-error', 'data-error-for': name, hidden: true });
    const fieldFor = (labelText, forId, input, errName, hint) => h('div', { class: 'field' }, [
      h('label', { class: 'field-label', for: forId, text: labelText }),
      input,
      hint ? h('p', { class: 'field-hint', text: hint }) : null,
      errFor(errName),
    ]);

    const head = h('div', { class: 'queue-card-head' }, [
      h('h2', { class: 'queue-card-title', text: q.name }),
      h('span', { class: 'muted', text: q.active ? 'Active' : 'Stopped' }),
    ]);
    const meta = h('p', { class: 'queue-meta', text: `${(q.items || []).length} item${(q.items || []).length === 1 ? '' : 's'} · concurrency ${q.concurrency}` });
    const actions = h('div', { class: 'queue-actions' }, [
      h('button', { type: 'button', class: 'btn btn-sm btn-primary', 'data-queue-action': 'queue-start', 'data-queue': q.name, disabled: q.active || null, text: 'Start' }),
      h('button', { type: 'button', class: 'btn btn-sm', 'data-queue-action': 'queue-stop', 'data-queue': q.name, disabled: !q.active || null, text: 'Stop' }),
      !isMain ? h('button', { type: 'button', class: 'btn btn-sm btn-ghost', 'data-queue-action': 'queue-delete', 'data-queue': q.name, 'aria-label': `Delete queue ${q.name}`, text: 'Delete queue' }) : null,
    ]);

    const enabledSwitch = makeSwitch({
      id: uid('enabled'), label: `Enable scheduled start for ${q.name}`, checked: Boolean(sched.enabledStart),
      onChange: () => { updateNextStart(); },
    });
    enabledSwitch.dataset.field = 'enabledStart';

    const startInput = h('input', { type: 'time', class: 'input', id: uid('start'), 'data-field': 'startMinute', value: R.formatHHMM(Number.isInteger(sched.startMinute) ? sched.startMinute : 0) });
    const stopInput = h('input', { type: 'time', class: 'input', id: uid('stop'), 'data-field': 'stopMinute', value: R.formatHHMM(Number.isInteger(sched.stopMinute) ? sched.stopMinute : 0) });
    const repeatInput = h('input', { type: 'text', class: 'input', inputmode: 'numeric', id: uid('repeat'), 'data-field': 'repeatMinutes', placeholder: 'Off', value: sched.repeatMinutes ? String(sched.repeatMinutes) : '' });
    const retryInput = h('input', { type: 'text', class: 'input', inputmode: 'numeric', id: uid('retry'), 'data-field': 'retryCap', placeholder: 'Unlimited', value: sched.retryCap === null || sched.retryCap === undefined ? '' : String(sched.retryCap) });
    const oneTimeInput = h('input', { type: 'date', class: 'input', id: uid('one'), 'data-field': 'oneTime', value: sched.oneTime || '' });
    const daysRow = h('fieldset', { class: 'days-row', 'data-field': 'days' }, [
      h('legend', { class: 'field-label', text: 'Days' }),
      ...DAY_ORDER.map((wd) => h('label', { class: 'day-toggle' }, [
        h('input', { type: 'checkbox', 'data-day': String(wd), checked: (Boolean((Number(sched.days) || 0) & (1 << wd))) || null }),
        h('span', { text: R.DAY_LABELS[wd] }),
      ])),
      errFor('days'),
    ]);
    const nextEl = h('p', { class: 'next-start' });

    function updateNextStart() {
      const { schedule } = collectSchedule(card, q);
      nextEl.textContent = R.computeNextStart(schedule, Date.now()).label;
    }

    const form = h('form', { class: 'schedule-form', novalidate: true }, [
      h('div', { class: 'field' }, [enabledSwitch]),
      h('div', { class: 'schedule-grid' }, [
        fieldFor('Start at (HH:MM)', uid('start'), startInput, 'startMinute'),
        fieldFor('Stop at (HH:MM)', uid('stop'), stopInput, 'stopMinute', 'May be earlier than Start (crosses midnight)'),
        fieldFor('Repeat every (minutes)', uid('repeat'), repeatInput, 'repeatMinutes', 'Blank or 0 = off; 5–1440'),
        fieldFor('Retry cap', uid('retry'), retryInput, 'retryCap', 'Blank = unlimited; 0 = no retries'),
        fieldFor('One-time date (optional)', uid('one'), oneTimeInput, 'oneTime'),
      ]),
      daysRow,
      nextEl,
      h('div', { class: 'queue-actions' }, [h('button', { type: 'submit', class: 'btn btn-primary btn-sm', text: 'Apply schedule' })]),
    ]);
    form.addEventListener('submit', (ev) => { ev.preventDefault(); void applySchedule(card, q); });
    form.addEventListener('input', () => updateNextStart());
    form.addEventListener('change', () => updateNextStart());

    const pending = h('div', { class: 'pending-block', 'data-enforcement': 'pending' }, [
      h('label', { class: 'field-label', for: uid('completion'), text: 'Completion action when the queue finishes' }),
      h('select', { id: uid('completion'), class: 'input select', disabled: true }, ['Open a file', 'Exit app', 'Shut down', 'Hang up'].map((t) => h('option', { text: t }))),
      h('span', { class: 'pending-note', text: 'Not enforced yet (v1.1)' }),
    ]);

    card.append(
      head, meta, actions, form,
      h('p', { class: 'field-hint', text: 'Completed and cancelled items leave the queue automatically — there is no “leave queue when complete” switch.' }),
      pending,
    );
    updateNextStart();
    return card;
  }

  function buildQuotaCard() {
    const s = store.settings || {};
    const enabled = s['limits.quota_enabled'] === true;
    const mbVal = s['limits.quota_megabytes'];
    const hoursVal = s['limits.quota_window_hours'];
    const card = h('article', { class: 'card queue-card', 'data-quota-card': 'true' });
    const tickEl = h('span', { class: 'saved-tick', hidden: true, text: 'Saved' });

    async function saveQuota(values) {
      if (store.offline) { toast('Engine disconnected — controls are disabled until it reconnects', { kind: 'error' }); return false; }
      const res = await store.actions.settingsSet(values);
      if (res.ok) {
        await store.refreshSettings(Object.keys(values));
        await store.refreshQuota();
        showTick(tickEl);
        scheduleFrame();
        return true;
      }
      errorToast(res, 'Could not save quota setting');
      await store.refreshSettings(Object.keys(values));
      return false;
    }

    const enabledSwitch = makeSwitch({
      id: 'quota-enabled', label: 'Enable traffic quota', checked: enabled,
      onChange: async (next, revert) => { const ok = await saveQuota({ 'limits.quota_enabled': next }); if (!ok) revert(); },
    });
    const mbInput = h('input', { type: 'text', class: 'input', inputmode: 'numeric', id: 'quota-mb', value: mbVal === undefined || mbVal === null ? '0' : String(mbVal) });
    const mbErr = h('p', { class: 'field-error', hidden: true });
    const hoursInput = h('input', { type: 'text', class: 'input', inputmode: 'numeric', id: 'quota-hours', value: hoursVal === undefined || hoursVal === null ? '24' : String(hoursVal) });
    const hoursErr = h('p', { class: 'field-error', hidden: true });

    mbInput.addEventListener('change', async () => {
      const raw = mbInput.value.trim();
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isInteger(n) || n < 0 || n > 10000000) {
        mbErr.hidden = false; mbErr.textContent = 'Enter a whole number 0–10000000 (1 MB = 1,000,000 bytes)';
        mbInput.setAttribute('aria-invalid', 'true');
        mbInput.value = String(store.settings['limits.quota_megabytes'] ?? 0);
        return;
      }
      mbErr.hidden = true; mbInput.removeAttribute('aria-invalid');
      const ok = await saveQuota({ 'limits.quota_megabytes': n });
      if (!ok) mbInput.value = String(store.settings['limits.quota_megabytes'] ?? 0);
    });
    hoursInput.addEventListener('change', async () => {
      const raw = hoursInput.value.trim();
      const n = Number(raw);
      if (!/^\d+$/.test(raw) || !Number.isInteger(n) || n < 1 || n > 24) {
        hoursErr.hidden = false; hoursErr.textContent = 'Enter a whole number 1–24 hours';
        hoursInput.setAttribute('aria-invalid', 'true');
        hoursInput.value = String(store.settings['limits.quota_window_hours'] ?? 24);
        return;
      }
      hoursErr.hidden = true; hoursInput.removeAttribute('aria-invalid');
      const ok = await saveQuota({ 'limits.quota_window_hours': n });
      if (!ok) hoursInput.value = String(store.settings['limits.quota_window_hours'] ?? 24);
    });

    const warnSwitch = makeSwitch({
      id: 'quota-warn', label: 'Warn when used reaches 90%', checked: state.prefs.quotaWarn90 !== false,
      onChange: async (next) => { setPref('quotaWarn90', next); showTick(tickEl); scheduleFrame(); },
    });

    const usageEl = h('p', { class: 'quota-note', text: 'Quota usage unavailable.' });
    const bar = h('div', { class: 'progress quota-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0', 'aria-label': 'Traffic quota usage' }, [h('div', { class: 'progress-fill' })]);
    const warnEl = h('p', { class: 'warn-note', hidden: true });

    card.append(
      h('div', { class: 'queue-card-head' }, [h('h2', { class: 'queue-card-title', text: 'Traffic quota' }), tickEl]),
      h('p', { class: 'field-hint', text: 'Global across all queues. 1 MB = 1,000,000 bytes. The engine stops jobs when the limit is reached.' }),
      h('div', { class: 'field' }, [enabledSwitch]),
      h('div', { class: 'schedule-grid' }, [
        h('div', { class: 'field' }, [h('label', { class: 'field-label', for: 'quota-mb', text: 'Stop after N MB' }), mbInput, mbErr]),
        h('div', { class: 'field' }, [h('label', { class: 'field-label', for: 'quota-hours', text: 'Per window (hours, 1–24)' }), hoursInput, hoursErr]),
      ]),
      h('div', { class: 'field' }, [warnSwitch]),
      bar, usageEl, warnEl,
    );
    quotaCard = card;
    quotaRefs = { enabledSwitch, mbInput, hoursInput, warnSwitch, usageEl, bar, warnEl, tickEl };
    return card;
  }

  function updateQuotaCard() {
    if (!quotaCard || !quotaRefs) return;
    const q = store.quota;
    if (!q) { quotaRefs.usageEl.textContent = 'Quota usage unavailable.'; return; }
    const p = q.limitBytes > 0 ? Math.min(1, q.usedBytes / q.limitBytes) : 0;
    quotaRefs.usageEl.textContent = q.enabled ? `Used ${R.formatBytes(q.usedBytes)} of ${R.formatBytes(q.limitBytes)}` : 'Quota is disabled';
    quotaRefs.bar.hidden = !q.enabled;
    quotaRefs.bar.style.setProperty('--p', String(p));
    quotaRefs.bar.setAttribute('aria-valuenow', String(Math.round(p * 100)));
    quotaRefs.bar.dataset.uiState = q.exceeded ? 'error' : 'downloading';
    const warn = state.prefs.quotaWarn90 !== false && q.enabled && q.limitBytes > 0 && q.usedBytes * 10 >= q.limitBytes * 9;
    quotaRefs.warnEl.hidden = !warn;
    if (warn) quotaRefs.warnEl.textContent = `Traffic quota at ${Math.round(p * 100)}% — downloads stop at 100%.`;
  }

  function updateOfflineState() {
    if (!rootEl) return;
    const offline = store.offline;
    for (const b of rootEl.querySelectorAll('[data-queue-action]')) {
      const q = store.queues.find((x) => x.name === b.dataset.queue);
      if (!q) continue;
      const act = b.dataset.queueAction;
      if (act === 'queue-start') b.disabled = offline || q.active;
      else if (act === 'queue-stop') b.disabled = offline || !q.active;
      else b.disabled = offline;
    }
    const newBtn = rootEl.querySelector('[data-action="new-queue"]');
    if (newBtn) newBtn.disabled = offline;
    for (const el of rootEl.querySelectorAll('.schedule-form input, .schedule-form button, .schedule-form select, [data-quota-card] input, [data-quota-card] button')) el.disabled = offline;
  }

  function buildContent() {
    rootEl.textContent = '';
    lastQueuesRef = store.queues;
    rootEl.appendChild(h('div', { class: 'section-head' }, [
      h('h2', { text: 'Scheduler' }),
      h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'new-queue', text: 'New queue' }),
    ]));
    const queues = store.queues || [];
    if (!queues.length) {
      quotaCard = null;
      quotaRefs = null;
      rootEl.appendChild(h('div', { class: 'card state-panel' }, [
        h('h2', { text: 'No queues' }),
        h('p', { text: 'Main is always present; reload to retry.' }),
        h('button', { type: 'button', class: 'btn btn-primary', 'data-action': 'retry-load', text: 'Retry' }),
      ]));
      return;
    }
    const grid = h('div', { class: 'queue-grid' });
    queues.forEach((q, i) => grid.appendChild(buildQueueCard(q, i)));
    rootEl.appendChild(grid);
    rootEl.appendChild(buildQuotaCard());
    updateOfflineState();
    updateQuotaCard();
  }

  async function load() {
    loading = true;
    error = null;
    showSkel = false;
    mode = '';
    skelTimer = setTimeout(() => {
      if (mounted && loading) { showSkel = true; paint(); }
    }, SKELETON_DELAY_MS);
    const qres = await store.refreshQueues();
    await Promise.all([store.refreshSettings(QUOTA_KEYS), store.refreshQuota()]);
    if (skelTimer) clearTimeout(skelTimer);
    loading = false;
    showSkel = false;
    if (!qres || !qres.ok) error = (qres && qres.error) || { message: 'Could not load queues' };
    paint();
  }

  async function reload() {
    await Promise.all([store.refreshQueues(), store.refreshSettings(QUOTA_KEYS), store.refreshQuota()]);
    error = null;
    loading = false;
    if (!mounted) return;
    paint();
  }

  async function onRootClick(ev) {
    const btn = ev.target.closest('[data-queue-action]');
    if (!btn || btn.disabled) return;
    if (store.offline) { toast('Engine disconnected — controls are disabled until it reconnects', { kind: 'error' }); return; }
    const name = btn.dataset.queue;
    const act = btn.dataset.queueAction;
    let fn = null;
    let okMsg = null;
    if (act === 'queue-start') { fn = () => store.actions.queueStart(name); okMsg = `Queue ${name} started`; }
    else if (act === 'queue-stop') { fn = () => store.actions.queueStop(name); okMsg = `Queue ${name} stopped`; }
    else if (act === 'queue-delete') {
      const answer = await confirmDialog({
        title: 'Delete queue?',
        text: `Delete queue "${name}"? Unfinished and errored items move to Main. No jobs or files are deleted.`,
        confirmLabel: 'Delete queue',
        danger: true,
      });
      if (!answer.confirmed) return;
      fn = () => store.actions.queueRemove(name);
      okMsg = `Queue ${name} deleted`;
    }
    if (!fn) return;
    const res = await fn();
    if (res && res.ok) { if (okMsg) toast(okMsg); }
    else { errorToast(res, 'Queue action failed'); if (res && res.error && res.error.code === 'E_STATE') { /* reload below */ } }
    await afterMutation();
  }

  function paint() {
    if (!rootEl) return;
    let next;
    if (loading) next = showSkel ? 'skeleton' : 'blank';
    else if (error) next = 'error';
    else next = 'content';
    if (next === mode) {
      if (next === 'content') { updateOfflineState(); updateQuotaCard(); }
      return;
    }
    mode = next;
    rootEl.setAttribute('aria-busy', next === 'skeleton' ? 'true' : 'false');
    if (next === 'blank') { rootEl.textContent = ''; return; }
    if (next === 'skeleton') {
      rootEl.textContent = '';
      rootEl.appendChild(h('div', { class: 'queue-grid' }, [
        h('div', { class: 'skeleton skeleton-card' }),
        h('div', { class: 'skeleton skeleton-card' }),
      ]));
      return;
    }
    if (next === 'error') {
      rootEl.textContent = '';
      rootEl.appendChild(errorPanel('Couldn’t load the scheduler', error ? error.message : ''));
      return;
    }
    buildContent();
  }

  screen.mount = (root) => {
    rootEl = root;
    mounted = true;
    mode = '';
    quotaCard = null;
    quotaRefs = null;
    rootEl.addEventListener('click', onRootClick);
    void load();
  };

  screen.update = () => {
    if (!mounted) return;
    if (mode !== 'content') return;
    if (store.queues !== lastQueuesRef) {
      const active = document.activeElement;
      const editing = active && rootEl.contains(active) && active.closest && active.closest('.schedule-form');
      if (!editing) { buildContent(); return; }
    }
    updateOfflineState();
    updateQuotaCard();
  };

  screen.reload = reload;

  screen.destroy = () => {
    mounted = false;
    if (skelTimer) clearTimeout(skelTimer);
    if (rootEl) rootEl.removeEventListener('click', onRootClick);
  };

  return screen;
}

/* ---------------- Settings screen (§2.6) ---------------- */

function createSettingsScreen() {
  const screen = { name: 'settings' };
  const ENGINE_KEYS = ['general.temp_dir', 'general.max_connections', 'general.speed_cap_bps', 'network.per_site_caps', 'capture.file_types', 'capture.excluded_sites'];
  const SECTIONS = [
    { id: 'downloads', label: 'Downloads' }, { id: 'network', label: 'Network' }, { id: 'capture', label: 'Browser capture' },
    { id: 'appearance', label: 'Appearance' }, { id: 'about', label: 'About' },
  ];
  let rootEl = null;
  let mounted = false;
  let loading = true;
  let showSkel = false;
  let skelTimer = null;
  let error = null;
  let mode = '';
  let engine = {};
  let pingVersion = '';
  let navEl = null;
  let contentEl = null;
  let lastOffline = null;

  async function saveValue(controlWrap, errorEl, values, { revert = null } = {}) {
    if (store.offline) { toast('Engine disconnected — fields are read-only until it reconnects', { kind: 'error' }); if (revert) revert(); return false; }
    const res = await store.actions.settingsSet(values);
    if (res.ok) {
      const applied = res.result && res.result.settings ? res.result.settings : values;
      engine = { ...engine, ...applied };
      if (errorEl) { errorEl.hidden = true; errorEl.textContent = ''; }
      showTick(tickFor(controlWrap));
      void store.refreshSettings(Object.keys(values));
      scheduleFrame();
      return true;
    }
    errorToast(res, 'Could not save setting');
    if (errorEl) { errorEl.hidden = false; errorEl.textContent = (res.error && res.error.message) || 'Save failed'; }
    if (revert) revert();
    return false;
  }

  function addRow(host, rowObj) {
    host.appendChild(rowObj.row);
    return rowObj;
  }

  function buildDownloads(host) {
    host.appendChild(h('h2', { text: 'Downloads' }));

    const tempInput = h('input', { type: 'text', class: 'input', id: 'set-temp-dir', spellcheck: 'false', value: engine['general.temp_dir'] || '' });
    const tempBrowse = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', id: 'set-temp-browse', text: 'Browse…' });
    const tempRow = makeRow('Temp folder', h('div', { class: 'input-row' }, [tempInput, tempBrowse]), { labelFor: 'set-temp-dir', hint: 'Absolute path for partial data', errorId: 'set-temp-dir-error' });
    tempBrowse.addEventListener('click', async () => {
      const picked = await pickFolder(tempInput.value);
      if (picked) { tempInput.value = picked; tempInput.dispatchEvent(new Event('change')); }
    });
    tempInput.addEventListener('change', () => {
      const v = tempInput.value.trim();
      if (!v) { setFieldError(tempInput, tempRow.errorEl, 'Enter an absolute folder path'); return; }
      setFieldError(tempInput, tempRow.errorEl, '');
      void saveValue(tempRow.controlWrap, tempRow.errorEl, { 'general.temp_dir': v }, { revert: () => { tempInput.value = engine['general.temp_dir'] || ''; } });
    });
    addRow(host, tempRow);

    const connInput = h('input', { type: 'text', class: 'input', inputmode: 'numeric', id: 'set-max-conn', value: String(engine['general.max_connections'] ?? 8) });
    const connRow = makeRow('Default connections', connInput, { labelFor: 'set-max-conn', hint: '1–16 connections per download (default 8)', errorId: 'set-max-conn-error' });
    connInput.addEventListener('change', () => {
      const parsed = R.parseMaxConnectionsInput(connInput.value, { min: 1, max: 16 });
      if (!parsed.ok || parsed.value === null) {
        setFieldError(connInput, connRow.errorEl, parsed.ok ? 'Enter a whole number 1–16' : parsed.error);
        return;
      }
      setFieldError(connInput, connRow.errorEl, '');
      void saveValue(connRow.controlWrap, connRow.errorEl, { 'general.max_connections': parsed.value }, { revert: () => { connInput.value = String(engine['general.max_connections'] ?? 8); } });
    });
    addRow(host, connRow);

    const capInput = h('input', { type: 'text', class: 'input', inputmode: 'numeric', id: 'set-speed-cap', placeholder: 'Off', value: R.formatSpeedCapKbps(engine['general.speed_cap_bps']) });
    const capRow = makeRow('Default speed cap (KB/s)', capInput, { labelFor: 'set-speed-cap', hint: 'Blank = off. 1 KB/s = 1,000 B/s; 0 is not valid.', errorId: 'set-speed-cap-error' });
    capInput.addEventListener('change', () => {
      const parsed = R.parseSpeedCapInput(capInput.value);
      if (!parsed.ok) { setFieldError(capInput, capRow.errorEl, parsed.error); return; }
      setFieldError(capInput, capRow.errorEl, '');
      void saveValue(capRow.controlWrap, capRow.errorEl, { 'general.speed_cap_bps': parsed.value }, { revert: () => { capInput.value = R.formatSpeedCapKbps(engine['general.speed_cap_bps']); } });
    });
    addRow(host, capRow);

    const dupSelect = h('select', { class: 'input select', id: 'set-dup-default' }, [
      h('option', { value: 'ask', text: 'Ask' }),
      h('option', { value: 'resume', text: 'Resume existing item' }),
      h('option', { value: 'copy', text: 'Numbered copy' }),
      h('option', { value: 'overwrite', text: 'Overwrite existing file' }),
    ]);
    dupSelect.value = state.prefs.duplicateDefault || 'ask';
    const dupNote = h('p', { class: 'pending-note', id: 'set-dup-note', hidden: true, text: 'Not enforced yet (engine conflict policy pending)' });
    const dupRow = makeRow('Duplicate-address default', h('div', { class: 'field' }, [dupSelect, dupNote]), { labelFor: 'set-dup-default', hint: 'Pre-selected choice in the duplicate dialog' });
    const syncDupNote = () => { dupNote.hidden = !(dupSelect.value === 'copy' || dupSelect.value === 'overwrite'); };
    syncDupNote();
    dupSelect.addEventListener('change', () => { setPref('duplicateDefault', dupSelect.value); syncDupNote(); showTick(tickFor(dupRow.controlWrap)); });
    addRow(host, dupRow);

    const startRow = makeRow('Start downloads automatically after Add', makeSwitch({
      id: 'set-start-after-add', label: 'Start downloads automatically after Add', checked: state.prefs.startAfterAdd !== false,
      onChange: async (next) => { setPref('startAfterAdd', next); showTick(tickFor(startRow.controlWrap)); },
    }), { hint: 'Default choice in the Add URL dialog' });
    addRow(host, startRow);

    const keepRow = makeRow('Keep speed cap after pause/resume', makeSwitch({
      id: 'set-keep-cap', label: 'Keep speed cap after pause/resume', checked: state.prefs.keepSpeedCap !== false,
      onChange: async (next) => { setPref('keepSpeedCap', next); showTick(tickFor(keepRow.controlWrap)); scheduleFrame(); },
    }), { hint: 'When off, pausing an item clears its speed cap' });
    addRow(host, keepRow);

    addRow(host, makeRow('Default save folder', h('input', { type: 'text', class: 'input', id: 'set-save-folder', disabled: true, placeholder: 'Not available in v1.0' }), { labelFor: 'set-save-folder', hint: 'Folders come from each category in v1.0', pending: true }));
    addRow(host, makeRow('Clipboard monitoring', makeSwitch({ id: 'set-clipboard', label: 'Clipboard monitoring', checked: false, disabled: true, onChange: async () => {} }), { hint: 'Capture copied links automatically', pending: true }));
  }

  function buildNetwork(host) {
    host.appendChild(h('h2', { text: 'Network' }));
    const editor = h('div', { class: 'sites-editor' });
    const addWrap = h('div', { class: 'queue-actions' });
    const addBtn = h('button', { type: 'button', class: 'btn btn-sm', text: 'Add override' });
    addWrap.appendChild(addBtn);
    const errEl = h('p', { class: 'field-error', hidden: true });
    const tick = h('span', { class: 'saved-tick', hidden: true, text: 'Saved' });
    const info = h('div', { class: 'setting-info' }, [
      h('span', { class: 'setting-label', text: 'Per-server connection overrides' }),
      h('p', { class: 'field-hint', text: 'Host (exact, case-insensitive) + max connections 1–16; up to 256 rows' }),
    ]);
    const wrap = h('div', { class: 'setting-control' }, [editor, addWrap, errEl, tick]);
    host.appendChild(h('div', { class: 'setting-row' }, [info, wrap]));

    const currentList = () => (Array.isArray(engine['network.per_site_caps']) ? engine['network.per_site_caps'] : []);

    async function saveCaps() {
      const rows = [...editor.querySelectorAll('.site-row')];
      const list = [];
      const errors = [];
      rows.forEach((r, i) => {
        const inputs = r.querySelectorAll('input');
        const site = inputs[0].value.trim().toLowerCase();
        const rawN = inputs[1].value.trim();
        if (!site && !rawN) return;
        if (!site) { errors.push(`Row ${i + 1}: host is required`); return; }
        const n = Number(rawN);
        if (!/^\d+$/.test(rawN) || !Number.isInteger(n) || n < 1 || n > 16) { errors.push(`Row ${i + 1} (${site}): connections must be 1–16`); return; }
        list.push({ site, maxConnections: n });
      });
      if (list.length > 256) errors.push('At most 256 overrides');
      if (errors.length) { errEl.hidden = false; errEl.textContent = errors.join('; '); return; }
      if (JSON.stringify(list) === JSON.stringify(currentList())) { errEl.hidden = true; errEl.textContent = ''; return; }
      if (store.offline) { toast('Engine disconnected — fields are read-only until it reconnects', { kind: 'error' }); return; }
      const res = await store.actions.settingsSet({ 'network.per_site_caps': list });
      if (res.ok) {
        const applied = res.result && res.result.settings ? res.result.settings['network.per_site_caps'] : list;
        engine = { ...engine, 'network.per_site_caps': applied };
        errEl.hidden = true; errEl.textContent = '';
        showTick(tick);
        void store.refreshSettings(['network.per_site_caps']);
        scheduleFrame();
      } else {
        errorToast(res, 'Could not save connection overrides');
        errEl.hidden = false; errEl.textContent = (res.error && res.error.message) || 'Save failed';
      }
    }

    function addCapRow(entry = { site: '', maxConnections: '' }) {
      if (editor.querySelectorAll('.site-row').length >= 256) { errEl.hidden = false; errEl.textContent = 'At most 256 overrides'; return; }
      const siteInput = h('input', { type: 'text', class: 'input', placeholder: 'example.com', value: entry.site || '', 'aria-label': 'Site host (exact, case-insensitive)' });
      const nInput = h('input', { type: 'number', class: 'input', min: '1', max: '16', step: '1', value: entry.maxConnections === '' || entry.maxConnections === undefined ? '' : String(entry.maxConnections), 'aria-label': 'Max connections (1–16)' });
      nInput.style.width = '90px';
      const rm = h('button', { type: 'button', class: 'btn btn-icon row-action', 'aria-label': 'Remove override', title: 'Remove' }, [R.icon('trash', 'icon icon-sm')]);
      const row = h('div', { class: 'site-row' }, [siteInput, nInput, rm]);
      siteInput.addEventListener('change', () => { void saveCaps(); });
      nInput.addEventListener('change', () => { void saveCaps(); });
      rm.addEventListener('click', () => { row.remove(); void saveCaps(); });
      editor.appendChild(row);
    }

    addBtn.addEventListener('click', () => addCapRow());
    for (const entry of currentList()) addCapRow(entry);

    host.appendChild(h('div', { class: 'pending-block', 'data-enforcement': 'pending' }, [
      h('strong', { text: 'Proxy' }),
      h('div', { class: 'field-row' }, [
        h('div', { class: 'field' }, [h('label', { class: 'field-label', for: 'set-proxy-mode', text: 'Mode' }), h('select', { id: 'set-proxy-mode', class: 'input select', disabled: true }, ['Direct', 'System', 'PAC URL', 'Manual'].map((t) => h('option', { text: t })))]),
        h('div', { class: 'field' }, [h('label', { class: 'field-label', for: 'set-proxy-addr', text: 'Address' }), h('input', { id: 'set-proxy-addr', class: 'input', type: 'text', disabled: true })]),
        h('div', { class: 'field' }, [h('label', { class: 'field-label', for: 'set-proxy-port', text: 'Port' }), h('input', { id: 'set-proxy-port', class: 'input', type: 'text', disabled: true })]),
      ]),
      h('div', { class: 'field' }, [h('label', { class: 'field-label', for: 'set-proxy-bypass', text: 'Bypass list' }), h('input', { id: 'set-proxy-bypass', class: 'input', type: 'text', disabled: true })]),
      h('p', { class: 'pending-note', text: 'Not enforced yet (v1.1)' }),
    ]));
  }

  function parseExtList(raw) {
    const arr = R.splitList(raw, { stripDot: true });
    for (const ext of arr) if (!/^[a-z0-9]{1,16}$/.test(ext)) return { ok: false, error: `Invalid extension "${ext}" — use lowercase letters and digits, up to 16 characters` };
    if (arr.length > 256) return { ok: false, error: 'At most 256 file types' };
    return { ok: true, value: arr };
  }

  function parseSiteList(raw) {
    const arr = R.splitList(raw, { stripDot: false });
    for (const s of arr) if (!/^[a-z0-9.*-]{1,253}$/.test(s)) return { ok: false, error: `Invalid site pattern "${s}" — use a host or *.host` };
    if (arr.length > 256) return { ok: false, error: 'At most 256 site patterns' };
    return { ok: true, value: arr };
  }

  function buildCapture(host) {
    host.appendChild(h('h2', { text: 'Browser capture' }));

    const extInput = h('input', { type: 'text', class: 'input', id: 'set-capture-types', spellcheck: 'false', value: R.joinList(engine['capture.file_types']) });
    const extRow = makeRow('Auto-capture file types', extInput, { labelFor: 'set-capture-types', hint: 'Lowercase extensions without dot, comma-separated, up to 256', errorId: 'set-capture-types-error' });
    extInput.addEventListener('change', () => {
      const parsed = parseExtList(extInput.value);
      if (!parsed.ok) { setFieldError(extInput, extRow.errorEl, parsed.error); return; }
      setFieldError(extInput, extRow.errorEl, '');
      void saveValue(extRow.controlWrap, extRow.errorEl, { 'capture.file_types': parsed.value }, { revert: () => { extInput.value = R.joinList(engine['capture.file_types']); } });
    });
    addRow(host, extRow);

    const sitesInput = h('textarea', { class: 'input textarea', id: 'set-capture-sites', rows: '2', spellcheck: 'false' });
    sitesInput.value = R.joinList(engine['capture.excluded_sites']);
    const sitesRow = makeRow('Site exclusion patterns', sitesInput, { labelFor: 'set-capture-sites', hint: 'Host or *.host, comma- or line-separated, up to 256', errorId: 'set-capture-sites-error' });
    sitesInput.addEventListener('change', () => {
      const parsed = parseSiteList(sitesInput.value);
      if (!parsed.ok) { setFieldError(sitesInput, sitesRow.errorEl, parsed.error); return; }
      setFieldError(sitesInput, sitesRow.errorEl, '');
      void saveValue(sitesRow.controlWrap, sitesRow.errorEl, { 'capture.excluded_sites': parsed.value }, { revert: () => { sitesInput.value = R.joinList(engine['capture.excluded_sites']); } });
    });
    addRow(host, sitesRow);

    addRow(host, makeRow('Capture enabled', makeSwitch({ id: 'set-capture-enabled', label: 'Capture enabled', checked: false, disabled: true, onChange: async () => {} }), { pending: true, hint: 'Browser hand-off capture toggle' }));
    addRow(host, makeRow('Integration status', h('span', { id: 'set-integration-status', text: integrationStatus() }), { hint: 'Reported by the shell' }));
  }

  function buildAppearance(host) {
    host.appendChild(h('h2', { text: 'Appearance' }));
    const motionSelect = h('select', { class: 'input select', id: 'set-reduce-motion' }, [
      h('option', { value: 'auto', text: 'Follow Windows' }),
      h('option', { value: 'always', text: 'Always on' }),
    ]);
    motionSelect.value = state.prefs.reduceMotion === 'always' ? 'always' : 'auto';
    const motionRow = makeRow('Reduce motion', motionSelect, { labelFor: 'set-reduce-motion', hint: 'Always on disables shimmer, graph draw, count-up, logo pulse and nudges' });
    motionSelect.addEventListener('change', () => { setPref('reduceMotion', motionSelect.value); showTick(tickFor(motionRow.controlWrap)); });
    addRow(host, motionRow);

    const glassSelect = h('select', { class: 'input select', id: 'set-glass' }, [
      h('option', { value: 'normal', text: 'Normal' }),
      h('option', { value: 'solid', text: 'Solid' }),
    ]);
    glassSelect.value = state.prefs.glassIntensity === 'solid' ? 'solid' : 'normal';
    const glassRow = makeRow('Glass intensity', glassSelect, { labelFor: 'set-glass', hint: 'Solid replaces glass blur with an opaque surface' });
    glassSelect.addEventListener('change', () => { setPref('glassIntensity', glassSelect.value); showTick(tickFor(glassRow.controlWrap)); });
    addRow(host, glassRow);
  }

  function buildAbout(host) {
    host.appendChild(h('h2', { text: 'About' }));
    addRow(host, makeRow('Engine version', h('span', { id: 'set-engine-version', text: pingVersion || '—' }), { hint: 'Reported by the engine (ping)' }));
    addRow(host, makeRow('License', h('span', { text: 'Apache-2.0' })));
    host.appendChild(h('div', { class: 'about-row' }, [
      h('img', { src: LOGO_128, alt: 'Blood IDM', width: '96', height: '96' }),
      h('div', {}, [
        h('h3', { text: 'Blood IDM' }),
        h('p', { class: 'muted', text: 'Glass desktop frontend — rendered on a dark glass surface.' }),
      ]),
    ]));
  }

  function renderSection() {
    if (!navEl || !contentEl) return;
    lastOffline = store.offline;
    for (const b of navEl.querySelectorAll('button[data-section]')) b.setAttribute('aria-current', b.dataset.section === state.settingsSection ? 'true' : 'false');
    contentEl.textContent = '';
    const builders = { downloads: buildDownloads, network: buildNetwork, capture: buildCapture, appearance: buildAppearance, about: buildAbout };
    (builders[state.settingsSection] || buildDownloads)(contentEl);
    if (store.offline) {
      for (const el of contentEl.querySelectorAll('input, select, textarea, button')) el.disabled = true;
    }
  }

  function buildContent() {
    rootEl.textContent = '';
    navEl = h('nav', { class: 'settings-nav', 'aria-label': 'Settings sections' });
    for (const s of SECTIONS) {
      const navBtn = h('button', { type: 'button', class: 'btn btn-sm btn-ghost', 'data-section': s.id, text: s.label });
      navBtn.addEventListener('click', () => { state.settingsSection = s.id; renderSection(); });
      navEl.appendChild(navBtn);
    }
    contentEl = h('div', { class: 'card settings-section' });
    rootEl.appendChild(h('div', { class: 'settings-layout' }, [navEl, contentEl]));
    renderSection();
  }

  async function load() {
    loading = true;
    error = null;
    showSkel = false;
    mode = '';
    skelTimer = setTimeout(() => { if (mounted && loading) { showSkel = true; paint(); } }, SKELETON_DELAY_MS);
    const [res, ping] = await Promise.all([store.refreshSettings(ENGINE_KEYS), store.actions.ping()]);
    if (skelTimer) clearTimeout(skelTimer);
    loading = false;
    showSkel = false;
    if (!res || !res.ok) { error = (res && res.error) || { message: 'Could not load settings' }; paint(); return; }
    engine = { ...store.settings };
    pingVersion = ping && ping.ok && ping.result && ping.result.engine ? String(ping.result.engine) : '';
    paint();
  }

  function paint() {
    if (!rootEl) return;
    let next;
    if (loading) next = showSkel ? 'skeleton' : 'blank';
    else if (error) next = 'error';
    else next = 'content';
    if (next === mode) {
      if (next === 'content' && store.offline !== lastOffline) renderSection();
      return;
    }
    mode = next;
    rootEl.setAttribute('aria-busy', next === 'skeleton' ? 'true' : 'false');
    if (next === 'blank') { rootEl.textContent = ''; return; }
    if (next === 'skeleton') {
      rootEl.textContent = '';
      for (const node of skeletonBlock('field', 8)) rootEl.appendChild(node);
      return;
    }
    if (next === 'error') {
      rootEl.textContent = '';
      rootEl.appendChild(errorPanel('Couldn’t load settings', error ? error.message : ''));
      return;
    }
    buildContent();
  }

  screen.mount = (root) => {
    rootEl = root;
    mounted = true;
    mode = '';
    navEl = null;
    contentEl = null;
    void load();
  };

  screen.update = () => {
    if (!mounted) return;
    if (mode === 'content' && store.offline !== lastOffline) renderSection();
  };

  screen.reload = load;

  screen.destroy = () => {
    mounted = false;
    if (skelTimer) clearTimeout(skelTimer);
  };

  return screen;
}

/* ---------------- categories delete action ---------------- */

async function deleteCategoryByName(name) {
  if (!name) return;
  if (store.offline) { toast('Engine disconnected — editing is disabled until it reconnects', { kind: 'error' }); return; }
  const answer = await confirmDialog({
    title: 'Delete category?',
    text: `Delete category "${name}"? Downloaded files are not deleted.`,
    confirmLabel: 'Delete category',
    danger: true,
  });
  if (!answer.confirmed) return;
  const res = await store.actions.categoryRemove(name);
  if (!handleResult(res, `Category "${name}" deleted`)) return;
  await afterMutation();
}

/* ---------------- routing, shell chrome and keyboard ---------------- */

const SCREEN_FACTORIES = {
  dashboard: createDashboardScreen,
  active: createActiveScreen,
  completed: createCompletedScreen,
  categories: createCategoriesScreen,
  scheduler: createSchedulerScreen,
  settings: createSettingsScreen,
};

const SEARCH_PLACEHOLDERS = {
  dashboard: 'Search…',
  active: 'Search active downloads…',
  completed: 'Search completed downloads…',
  categories: 'Search categories…',
  scheduler: 'Search…',
  settings: 'Search…',
};

function routeFromHash() {
  const raw = String(location.hash || '').replace(/^#\/?/, '').split(/[?]/)[0].toLowerCase();
  return K.ROUTES.includes(raw) ? raw : null;
}

function navigate(route) {
  const next = K.ROUTES.includes(route) ? route : 'dashboard';
  state.route = next;
  state.query = '';
  const search = byId('search-input');
  if (search) { search.value = ''; search.placeholder = SEARCH_PLACEHOLDERS[next] || 'Search…'; }
  for (const a of document.querySelectorAll('.nav-link[data-route]')) {
    if (a.dataset.route === next) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  }
  const title = K.SCREEN_TITLES[next] || 'Dashboard';
  byId('screen-title').textContent = title;
  document.title = `${title} — Blood IDM`;
  if (currentScreen && typeof currentScreen.destroy === 'function') currentScreen.destroy();
  closeContextMenu(false);
  state.selection = new Set();
  state.focusId = null;
  state.anchorId = null;
  if (state.inspectorId) closeInspector(false);
  const root = byId('screen');
  root.textContent = '';
  root.setAttribute('aria-busy', 'false');
  const screen = SCREEN_FACTORIES[next]();
  currentScreen = screen;
  screen.mount(root);
  motion.screenEnter(root, [...root.children]);
  scheduleFrame();
  updateShellChrome();
}

let offlineAt = 0;
let offlineDelay = 1000;

function updateOfflineBanner() {
  const banner = byId('offline-banner');
  if (!store.offline) {
    if (!banner.hidden) banner.hidden = true;
    return;
  }
  const remaining = Math.max(0, offlineDelay - (Date.now() - offlineAt));
  const n = Math.max(1, Math.ceil(remaining / 1000));
  const text = `Engine disconnected — retrying in ${n} s`;
  const label = byId('offline-text');
  if (label.textContent !== text) label.textContent = text;
  if (banner.hidden) banner.hidden = false;
}

function updateShellChrome() {
  const badge = byId('active-badge');
  const count = R.activeBadgeCount(store.jobs);
  if (badge.textContent !== String(count)) badge.textContent = String(count);
  badge.hidden = count === 0;
  const status = byId('engine-status');
  if (store.offline) { status.textContent = 'Engine disconnected — retrying'; status.dataset.status = 'unavailable'; }
  else if (store.lastOkAt !== null) { status.textContent = 'Engine connected'; status.dataset.status = 'ready'; }
  else if (store.lastError) { status.textContent = 'Engine unavailable'; status.dataset.status = 'unavailable'; }
  else { status.textContent = 'Checking engine…'; status.dataset.status = ''; }
  updateOfflineBanner();
}

function initKeyboard() {
  document.addEventListener('keydown', (ev) => {
    if (!menu().hidden) return; // the menu handles its own keys and Esc
    if (ev.key === 'Escape' && !isModalOpen()) {
      if (state.inspectorId) { ev.preventDefault(); closeInspector(true); return; }
      return;
    }
    const action = K.mapGlobalKey(ev, { editable: K.isEditableTarget(ev.target), modalOpen: isModalOpen() });
    if (!action || action === 'escape') return; // Esc inside a dialog is handled natively (restores focus)
    if (action === 'open-add-url') {
      if (!isModalOpen()) { ev.preventDefault(); void openAddUrlDialog(); }
      return;
    }
    ev.preventDefault();
    if (action === 'focus-search') {
      const s = byId('search-input');
      if (s) { s.focus(); s.select(); }
    } else if (action.startsWith('route:')) {
      const r = action.slice('route:'.length);
      if (K.ROUTES.includes(r)) location.hash = `#/${r}`;
    }
  });
}

function initDragDrop() {
  window.addEventListener('dragover', (ev) => { ev.preventDefault(); });
  window.addEventListener('drop', (ev) => {
    ev.preventDefault();
    if (isModalOpen()) return;
    const dt = ev.dataTransfer;
    const text = dt ? (dt.getData('text/uri-list') || dt.getData('text/plain')) : '';
    const urls = String(text || '').split(/\r?\n/).map((s) => s.trim()).filter((s) => s && !s.startsWith('#'));
    if (!urls.length) return;
    void openAddUrlDialog({ prefill: urls.join('\n') });
  });
}

function onScreenClick(ev) {
  const btn = ev.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;
  if (action === 'retry-load') {
    void store.retryNow().then(() => {
      if (currentScreen && typeof currentScreen.reload === 'function') return currentScreen.reload();
      return null;
    }).then(() => scheduleFrame());
    return;
  }
  if (action === 'add-url' || action === 'quick-add-url') { void openAddUrlDialog(); return; }
  if (action === 'pause-all' || action === 'resume-all' || action === 'stop-all') { void runAction(action, []); return; }
  if (action === 'new-queue') { openNewQueueDialog(); return; }
  if (action === 'add-category') { openCategoryDialog(); return; }
  if (action === 'edit-category') { openCategoryDialog({ name: btn.dataset.name }); return; }
  if (action === 'delete-category') { void deleteCategoryByName(btn.dataset.name); return; }
}

function initDialogs() {
  for (const dlg of document.querySelectorAll('dialog')) {
    dlg.addEventListener('click', (ev) => {
      if (ev.target.closest('[data-close-dialog]')) closeDialog(dlg);
    });
  }
  byId('confirm-ok').addEventListener('click', () => {
    const result = { confirmed: true, checked: byId('confirm-check').checked };
    closeDialog(byId('dlg-confirm'));
    resolveConfirm(result);
  });
  byId('dlg-confirm').addEventListener('close', () => { resolveConfirm({ confirmed: false, checked: false }); });

  byId('add-url-form').addEventListener('submit', (ev) => { ev.preventDefault(); void submitAddUrl(); });
  byId('add-category').addEventListener('change', () => {
    const sel = byId('add-category');
    if (sel.value !== '__new__') return;
    state.addUrlDraft = byId('add-urls').value;
    closeDialog(byId('dlg-add-url'));
    openCategoryDialog({ returnToAdd: true });
  });
  byId('add-url-btn').addEventListener('click', () => { void openAddUrlDialog(); });
  byId('dup-resume').addEventListener('click', () => { void resumeDuplicate(); });

  byId('cat-site-only').addEventListener('change', () => {
    byId('cat-sites-field').hidden = !byId('cat-site-only').checked;
  });
  byId('cat-browse').addEventListener('click', async () => {
    const picked = await pickFolder(byId('cat-folder').value);
    if (picked) byId('cat-folder').value = picked;
  });
  byId('cat-form').addEventListener('submit', (ev) => { ev.preventDefault(); void submitCategoryForm(); });

  byId('move-ok').addEventListener('click', () => { void submitMove(); });
  byId('queue-form').addEventListener('submit', (ev) => { ev.preventDefault(); void submitNewQueue(); });

  const search = byId('search-input');
  search.addEventListener('input', () => { state.query = search.value; scheduleFrame(); });

  byId('offline-retry').addEventListener('click', () => { void store.retryNow().then(() => scheduleFrame()); });

  const m = menu();
  m.addEventListener('keydown', menuKeydown);
  m.addEventListener('click', handleMenuClick);
  document.addEventListener('pointerdown', (ev) => {
    if (!m.hidden && !m.contains(ev.target)) closeContextMenu(false);
  }, true);

  const panel = byId('inspector');
  panel.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-action]');
    if (!btn || btn.disabled) return;
    const act = btn.dataset.action;
    if (act === 'close-inspector') { closeInspector(true); return; }
    if (act === 'toggle-keep-cap') {
      const next = !(state.prefs.keepSpeedCap !== false);
      setPref('keepSpeedCap', next);
      btn.setAttribute('aria-checked', next ? 'true' : 'false');
      scheduleFrame();
      return;
    }
    void runAction(act, [btn.dataset.job || state.inspectorId]);
  });
  panel.addEventListener('submit', (ev) => {
    if (ev.target && ev.target.id === 'insp-limits-form') { ev.preventDefault(); handleInspectorSubmit(); }
  });
  panel.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape' && !isModalOpen()) { ev.preventDefault(); closeInspector(true); }
  });

  byId('screen').addEventListener('click', onScreenClick);
}

function initStoreEvents() {
  store.on('change', () => { trackChanges(); scheduleFrame(); });
  store.on('offline', (info) => {
    offlineAt = Date.now();
    offlineDelay = info && info.delay ? info.delay : 1000;
    updateShellChrome();
  });
  store.on('reconnect', () => { toast('Reconnected'); updateShellChrome(); });
  store.on('details', () => { if (state.inspectorId) renderInspector(); scheduleFrame(); });
  store.on('loading', () => scheduleFrame());
}

function boot() {
  loadPrefs();
  html.dataset.hidden = document.hidden ? 'true' : 'false';
  document.addEventListener('visibilitychange', () => {
    html.dataset.hidden = document.hidden ? 'true' : 'false';
    scheduleFrame();
  });

  byId('add-url-glyph').appendChild(R.icon('arrowDown', 'icon icon-sm'));
  byId('add-url-btn').addEventListener('mouseenter', () => motion.arrowNudge(byId('add-url-glyph')));

  // M7 — press feedback on every button through the motion gate
  document.addEventListener('pointerdown', (ev) => {
    const b = ev.target.closest && ev.target.closest('.btn');
    if (b && !b.disabled) motion.pressDown(b);
  });
  document.addEventListener('pointerup', (ev) => {
    const b = ev.target.closest && ev.target.closest('.btn');
    if (b && !b.disabled) motion.pressUp(b);
  });

  initDialogs();
  initStoreEvents();
  initKeyboard();
  initDragDrop();

  window.addEventListener('hashchange', () => {
    const r = routeFromHash();
    if (!r) { history.replaceState(null, '', '#/dashboard'); navigate('dashboard'); return; }
    if (r !== state.route) navigate(r);
  });

  const initial = routeFromHash();
  if (!initial) history.replaceState(null, '', '#/dashboard');
  navigate(initial || 'dashboard');
  store.start();
  updateShellChrome();
  setInterval(() => { if (store.offline) updateShellChrome(); }, 500);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();

// ---- Blood-native glass v0.3 (T4 fallback): frameless title bar wiring ----
// The shell (ui/shell/Program.cs) applies the real DWM acrylic behind the window.
(() => {
  const send = (type) => { try { window.chrome?.webview?.postMessage({ type }); } catch { /* plain browser: no window controls */ } };
  const bar = document.getElementById("glass-titlebar");
  if (!bar) return;
  bar.addEventListener("mousedown", (e) => {
    if (e.button !== 0 || e.target.closest("[data-no-drag]")) return;
    send("windowDrag");
  });
  bar.addEventListener("dblclick", (e) => {
    if (e.target.closest("[data-no-drag]")) return;
    send("windowToggleMax");
  });
  document.getElementById("glass-min")?.addEventListener("click", () => send("windowMinimize"));
  document.getElementById("glass-max")?.addEventListener("click", () => send("windowToggleMax"));
  document.getElementById("glass-close")?.addEventListener("click", () => send("windowClose"));
})();
