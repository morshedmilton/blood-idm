// Formatters, state/action mapping and keyed DOM updates for the glass UI.
// Pure functions are exported for node tests; DOM helpers only run in the browser.

export const MAX_ROW_ERROR_CHARS = 80;
export const MAX_TOAST_ERROR_CHARS = 300;

/* ---------------- formatters ---------------- */

export function formatBytes(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '—';
  if (n < 1000) return `${Math.round(n)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1000;
  let i = 0;
  while (v >= 1000 && i < units.length - 1) { v /= 1000; i += 1; }
  const text = v < 100 ? v.toFixed(1) : v.toFixed(0);
  return `${text} ${units[i]}`;
}

export function formatRate(bps) {
  if (typeof bps !== 'number' || !Number.isFinite(bps) || bps <= 0) return '0 B/s';
  return `${formatBytes(bps)}/s`;
}

export function etaSeconds(job) {
  if (!job || job.bytesTotal === null || job.bytesTotal === undefined) return null;
  if (typeof job.speedBps !== 'number' || job.speedBps <= 0) return null;
  if (job.state !== 'downloading' && job.state !== 'connecting') return null;
  const remaining = Math.max(0, job.bytesTotal - job.bytesDone);
  return Math.ceil(remaining / job.speedBps);
}

export function formatEta(seconds) {
  if (seconds === null || seconds === undefined || !Number.isFinite(seconds) || seconds < 0) return '—';
  if (seconds < 60) return `${seconds}s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m < 60) return `${m}m ${String(s).padStart(2, '0')}s`;
  const h = Math.floor(m / 60);
  return `${h}h ${String(m % 60).padStart(2, '0')}m`;
}

export function percentValue(job) {
  if (!job || job.bytesTotal === null || job.bytesTotal === undefined) return null;
  if (job.bytesTotal <= 0) return job.state === 'complete' ? 1 : 0;
  return Math.min(1, Math.max(0, job.bytesDone / job.bytesTotal));
}

export function formatPercent(job) {
  const p = percentValue(job);
  if (p === null) return '—';
  return `${Math.round(p * 100)}%`;
}

export function formatClock(ms) {
  const d = new Date(ms);
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function formatDateTime(sec) {
  if (typeof sec !== 'number' || !Number.isFinite(sec) || sec <= 0) return '—';
  const d = new Date(sec * 1000);
  const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  return `${date} ${time}`;
}

export function shortError(message, max = MAX_ROW_ERROR_CHARS) {
  const text = typeof message === 'string' ? message : '';
  if (text.length <= max) return text;
  return `${text.slice(0, max)}…`;
}

export function shortToast(message) {
  return shortError(message, MAX_TOAST_ERROR_CHARS);
}

/* ---------------- settings / schedule input parsing ---------------- */

export function parseSpeedCapInput(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text === '') return { ok: true, value: null };
  if (!/^\d+$/.test(text)) return { ok: false, error: 'Enter a whole number of KB/s, or leave blank for no cap' };
  const kbps = Number(text);
  if (kbps === 0) return { ok: false, error: '0 is not valid — leave blank for no cap' };
  if (!Number.isSafeInteger(kbps) || kbps > 1000000000) return { ok: false, error: 'Speed cap must be 1–1000000000 KB/s' };
  return { ok: true, value: kbps * 1000 };
}

export function formatSpeedCapKbps(bps) {
  if (bps === null || bps === undefined) return '';
  const kbps = Math.floor(bps / 1000);
  if (kbps === 0) return bps > 0 ? '1' : '';
  return String(kbps);
}

export function parseMaxConnectionsInput(raw, { min = 1, max = 16 } = {}) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (text === '') return { ok: true, value: null };
  if (!/^\d+$/.test(text)) return { ok: false, error: `Enter a whole number ${min}–${max}, or leave blank for the default` };
  const n = Number(text);
  if (n < min || n > max) return { ok: false, error: `Must be ${min}–${max}, or blank for the default` };
  return { ok: true, value: n };
}

export function parseHHMM(raw) {
  if (typeof raw !== 'string') return null;
  const m = raw.trim().match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h < 0 || h > 23 || min < 0 || min > 59) return null;
  return h * 60 + min;
}

export function formatHHMM(minutes) {
  if (typeof minutes !== 'number' || !Number.isFinite(minutes)) return '00:00';
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function splitList(raw, { stripDot = false, lower = true } = {}) {
  if (Array.isArray(raw)) return raw.map((s) => String(s).trim()).filter(Boolean);
  if (typeof raw !== 'string') return [];
  return raw.split(/[,\n]/).map((s) => s.trim()).filter(Boolean).map((s) => {
    let out = lower ? s.toLowerCase() : s;
    if (stripDot) out = out.replace(/^\.+/, '');
    return out;
  });
}

export function joinList(items) {
  return Array.isArray(items) ? items.join(', ') : '';
}

/* Weekday bits: bit i (0..6) = Date.getDay() (0 = Sunday .. 6 = Saturday). */
export const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function dayBitEnabled(days, weekday) {
  return Boolean(days & (1 << weekday));
}

export function computeNextStart(schedule, nowMs) {
  if (!schedule || !schedule.enabledStart) return { at: null, label: 'Start disabled' };
  const startMinute = Number.isInteger(schedule.startMinute) ? schedule.startMinute : 0;
  const now = new Date(nowMs);
  if (typeof schedule.oneTime === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(schedule.oneTime)) {
    const [y, m, d] = schedule.oneTime.split('-').map(Number);
    const at = new Date(y, m - 1, d, Math.floor(startMinute / 60), startMinute % 60, 0, 0);
    if (at.getTime() > nowMs) return { at: at.getTime(), label: `One-time start ${formatDateTime(at.getTime() / 1000)}` };
    return { at: null, label: 'One-time start already passed' };
  }
  const days = Number.isInteger(schedule.days) ? schedule.days : 0;
  for (let offset = 0; offset < 8; offset += 1) {
    const day = new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, Math.floor(startMinute / 60), startMinute % 60, 0, 0);
    if (day.getTime() <= nowMs) continue;
    if (!dayBitEnabled(days, day.getDay())) continue;
    return { at: day.getTime(), label: `Next start ${formatDateTime(day.getTime() / 1000)}` };
  }
  return { at: null, label: 'No upcoming start in the next 7 days' };
}

/* ---------------- state and actions (§3) ---------------- */

export function uiStateOf(wireState) {
  switch (wireState) {
    case 'queued': return 'queued';
    case 'connecting':
    case 'downloading':
    case 'assembling': return 'downloading';
    case 'paused': return 'paused';
    case 'complete': return 'complete';
    case 'error': return 'error';
    case 'cancelled': return 'cancelled';
    default: return 'queued';
  }
}

export function stateView(job, { queueActive = true } = {}) {
  const wire = job && job.state;
  const ui = uiStateOf(wire);
  let label = 'Queued';
  let sublabel = '';
  let glyph = 'clock';
  if (wire === 'queued') {
    label = 'Queued';
    sublabel = queueActive ? 'Waiting for queue slot' : 'Stopped';
    glyph = 'clock';
  } else if (wire === 'connecting') {
    label = 'Downloading';
    sublabel = 'Connecting';
    glyph = 'arrowDown';
  } else if (wire === 'downloading') {
    label = 'Downloading';
    sublabel = 'Downloading';
    glyph = 'arrowDown';
  } else if (wire === 'assembling') {
    label = 'Downloading';
    sublabel = 'Finishing parts';
    glyph = 'arrowDown';
  } else if (wire === 'paused') {
    label = 'Paused';
    sublabel = 'Paused';
    glyph = 'pause';
  } else if (wire === 'complete') {
    label = 'Complete';
    sublabel = 'Complete';
    glyph = 'check';
  } else if (wire === 'error') {
    label = 'Error';
    sublabel = (job.error && job.error.message) || 'Error';
    glyph = 'alert';
  } else if (wire === 'cancelled') {
    label = 'Cancelled';
    sublabel = 'Cancelled';
    glyph = 'x';
  }
  return { ui, wire, label, sublabel, glyph };
}

const ACTION_DEFS = {
  start: { id: 'start', label: 'Start', glyph: 'play', api: 'queue.start' },
  pause: { id: 'pause', label: 'Pause', glyph: 'pause', api: 'job.pause' },
  resume: { id: 'resume', label: 'Resume', glyph: 'play', api: 'job.resume' },
  retry: { id: 'retry', label: 'Retry', glyph: 'refresh', api: 'job.resume' },
  cancel: { id: 'cancel', label: 'Cancel', glyph: 'x', api: 'job.cancel', confirm: true },
  move: { id: 'move', label: 'Move to queue…', glyph: 'queue' },
  properties: { id: 'properties', label: 'Properties', glyph: 'external' },
  'open-file': { id: 'open-file', label: 'Open file', glyph: 'file' },
  'open-folder': { id: 'open-folder', label: 'Open folder', glyph: 'folder' },
  redownload: { id: 'redownload', label: 'Re-download', glyph: 'refresh' },
  remove: { id: 'remove', label: 'Remove', glyph: 'trash', api: 'job.remove', confirm: true },
  'copy-url': { id: 'copy-url', label: 'Copy URL', glyph: 'copy' },
};

const ROW_ACTION_IDS = {
  queued: ['start', 'pause', 'cancel', 'move', 'properties'],
  downloading: ['pause', 'cancel', 'properties'],
  paused: ['resume', 'cancel', 'move', 'properties'],
  complete: ['open-file', 'open-folder', 'redownload', 'properties', 'remove'],
  error: ['retry', 'remove', 'properties'],
  cancelled: ['remove'],
};

export function actionDef(id) {
  return ACTION_DEFS[id] || null;
}

export function actionIsLegal(job, id) {
  const wire = job && job.state;
  const ui = uiStateOf(wire);
  switch (id) {
    case 'start': return wire === 'queued';
    case 'pause': return wire === 'queued' || wire === 'connecting' || wire === 'downloading';
    case 'resume': return wire === 'paused';
    case 'retry': return wire === 'error';
    case 'cancel': return wire === 'queued' || wire === 'connecting' || wire === 'downloading' || wire === 'paused';
    case 'move': return wire === 'queued' || wire === 'paused';
    case 'remove': return wire === 'complete' || wire === 'error' || wire === 'cancelled';
    case 'properties': return true;
    case 'open-file':
    case 'open-folder':
    case 'redownload': return wire === 'complete';
    case 'copy-url': return true;
    default: return ui === 'queued' ? false : false;
  }
}

export function rowActions(job, { queueActive = true } = {}) {
  const ui = uiStateOf(job && job.state);
  const assembling = job && job.state === 'assembling';
  const ids = ROW_ACTION_IDS[ui] || [];
  return ids.map((id) => {
    const def = { ...ACTION_DEFS[id] };
    if (assembling && (id === 'pause' || id === 'cancel')) {
      def.disabled = true;
      def.reason = 'Finishing parts — wait for it to complete';
    }
    if (id === 'start' && !queueActive) {
      def.label = 'Start queue';
    }
    return def;
  });
}

/// Context-menu actions for the selection (§7.1): single -> state actions + Copy URL + Properties;
/// multiple -> only the commands legal for every selected job.
export function contextActionsForSelection(jobs) {
  const list = Array.isArray(jobs) ? jobs.filter(Boolean) : [];
  if (list.length === 0) return [];
  if (list.length === 1) {
    const job = list[0];
    const base = rowActions(job).map((a) => ({ ...a }));
    const seen = new Set(base.map((a) => a.id));
    if (!seen.has('copy-url')) base.push({ ...ACTION_DEFS['copy-url'] });
    if (!seen.has('properties')) base.push({ ...ACTION_DEFS.properties });
    return base;
  }
  const out = [];
  for (const id of ['pause', 'resume', 'retry', 'cancel', 'move', 'remove']) {
    if (!list.every((j) => actionIsLegal(j, id))) continue;
    const def = { ...ACTION_DEFS[id] };
    if (id === 'cancel' || id === 'remove') def.confirm = true;
    out.push(def);
  }
  return out;
}

/* ---------------- sorting / filtering / stats ---------------- */

export function jobDisplayName(job) {
  if (!job) return '';
  return job.filename || job.url || job.id;
}

export function activeBadgeCount(jobs) {
  let n = 0;
  for (const j of jobs || []) {
    if (uiStateOf(j.state) === 'downloading' || j.state === 'queued') n += 1;
  }
  return n;
}

export function computeStats(jobs) {
  let active = 0;
  let queued = 0;
  let paused = 0;
  let error = 0;
  let complete = 0;
  let cancelled = 0;
  let totalSpeedBps = 0;
  for (const j of jobs || []) {
    const ui = uiStateOf(j.state);
    if (ui === 'downloading') { active += 1; totalSpeedBps += Math.max(0, Number(j.speedBps) || 0); }
    else if (ui === 'queued') queued += 1;
    else if (ui === 'paused') paused += 1;
    else if (ui === 'error') error += 1;
    else if (ui === 'complete') complete += 1;
    else if (ui === 'cancelled') cancelled += 1;
  }
  return { active, queued, paused, error, complete, cancelled, totalSpeedBps, activeBadge: active + queued };
}

export function filterJobs(jobs, { query = '', chip = 'all', queue = '' } = {}) {
  const q = String(query || '').trim().toLowerCase();
  const out = [];
  for (const j of jobs || []) {
    const ui = uiStateOf(j.state);
    if (chip !== 'all' && ui !== chip) continue;
    if (queue && j._queueName !== queue) continue;
    if (q) {
      const hay = `${jobDisplayName(j)} ${j.url || ''} ${j._category || ''} ${j._queueName || ''}`.toLowerCase();
      if (!hay.includes(q)) continue;
    }
    out.push(j);
  }
  return out;
}

export function sortJobs(jobs, { key = 'name', dir = 'asc' } = {}) {
  const mul = dir === 'desc' ? -1 : 1;
  const val = (j) => {
    switch (key) {
      case 'name': return jobDisplayName(j).toLowerCase();
      case 'category': return String(j._category || '').toLowerCase();
      case 'progress': return percentValue(j) === null ? -1 : percentValue(j);
      case 'speed': return Number(j.speedBps) || 0;
      case 'eta': return etaSeconds(j) === null ? Number.MAX_SAFE_INTEGER : etaSeconds(j);
      case 'queue': return String(j._queueName || '').toLowerCase();
      case 'state': return `${uiStateOf(j.state)} ${j.state || ''}`;
      case 'size': return j.bytesTotal === null || j.bytesTotal === undefined ? -1 : j.bytesTotal;
      case 'completed': return j._updatedAtS || 0;
      case 'folder': return String(j._destPath || '').toLowerCase();
      default: return jobDisplayName(j).toLowerCase();
    }
  };
  return [...(jobs || [])].sort((a, b) => {
    const va = val(a);
    const vb = val(b);
    if (va < vb) return -1 * mul;
    if (va > vb) return 1 * mul;
    return String(a.id).localeCompare(String(b.id), undefined, { numeric: true });
  });
}

/* ---------------- icons ---------------- */

const ICONS = {
  clock: [{ tag: 'circle', cx: 12, cy: 12, r: 9 }, { tag: 'path', d: 'M12 7v5l3 2' }],
  arrowDown: [{ tag: 'path', d: 'M12 4v14M6 12l6 6 6-6' }],
  pause: [{ tag: 'path', d: 'M9 5v14M15 5v14' }],
  play: [{ tag: 'path', d: 'M7 5l12 7-12 7z' }],
  check: [{ tag: 'path', d: 'M5 12l5 5 9-10' }],
  alert: [{ tag: 'path', d: 'M12 4l9 16H3zM12 10v4M12 17h.01' }],
  x: [{ tag: 'path', d: 'M6 6l12 12M18 6L6 18' }],
  plus: [{ tag: 'path', d: 'M12 5v14M5 12h14' }],
  copy: [{ tag: 'path', d: 'M9 9h10v10H9zM5 15V5h10' }],
  folder: [{ tag: 'path', d: 'M3 7h6l2 2h10v9H3z' }],
  file: [{ tag: 'path', d: 'M6 3h8l4 4v14H6zM14 3v4h4' }],
  refresh: [{ tag: 'path', d: 'M20 12a8 8 0 1 1-2.3-5.6M20 4v5h-5' }],
  trash: [{ tag: 'path', d: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13' }],
  edit: [{ tag: 'path', d: 'M4 20h4L20 8l-4-4L4 16z' }],
  more: [{ tag: 'circle', cx: 5, cy: 12, r: 1.5 }, { tag: 'circle', cx: 12, cy: 12, r: 1.5 }, { tag: 'circle', cx: 19, cy: 12, r: 1.5 }],
  search: [{ tag: 'circle', cx: 11, cy: 11, r: 7 }, { tag: 'path', d: 'M20 20l-4-4' }],
  chevron: [{ tag: 'path', d: 'M6 9l6 6 6-6' }],
  external: [{ tag: 'path', d: 'M14 4h6v6M20 4l-9 9M11 5H5v14h14v-6' }],
  upload: [{ tag: 'path', d: 'M12 19V5M6 11l6-6 6 6' }],
  queue: [{ tag: 'path', d: 'M4 6h16M4 12h16M4 18h10' }],
  download: [{ tag: 'path', d: 'M12 4v12M6 10l6 6 6-6M4 20h16' }],
};

export function icon(name, cls = 'icon') {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.75');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', cls);
  for (const item of ICONS[name] || []) {
    const child = document.createElementNS(ns, item.tag);
    for (const [k, v] of Object.entries(item)) {
      if (k !== 'tag') child.setAttribute(k, String(v));
    }
    svg.appendChild(child);
  }
  return svg;
}

/* ---------------- DOM helpers ---------------- */

export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k === 'class') node.className = v;
    else if (k === 'text') node.textContent = v;
    else if (k === 'dataset') Object.assign(node.dataset, v);
    else if (v === true) node.setAttribute(k, '');
    else node.setAttribute(k, String(v));
  }
  for (const c of Array.isArray(children) ? children : [children]) {
    if (c === null || c === undefined || c === false) continue;
    node.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
  }
  return node;
}

export function createBadge(job, viewOpts) {
  const v = stateView(job, viewOpts);
  const badge = el('span', { class: 'badge', 'data-state': v.ui, title: v.sublabel || v.label }, [icon(v.glyph, 'icon icon-sm'), el('span', { text: v.label })]);
  return badge;
}

export function createProgress(uiState) {
  const fill = el('div', { class: 'progress-fill' });
  const bar = el('div', {
    class: 'progress',
    role: 'progressbar',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    'aria-valuenow': '0',
    'aria-valuetext': '0 percent',
  }, [fill]);
  bar.dataset.uiState = uiState;
  bar.dataset.indeterminate = 'false';
  bar.dataset.downloading = 'false';
  return bar;
}

export function updateProgress(bar, job, nowMs, { interpolated, force = false, visible = true } = {}) {
  const ui = uiStateOf(job.state);
  const downloading = ui === 'downloading';
  if (bar.dataset.uiState !== ui) bar.dataset.uiState = ui;
  const dl = String(downloading && visible);
  if (bar.dataset.downloading !== dl) bar.dataset.downloading = dl;
  const total = job.bytesTotal;
  let p = 0;
  if (total !== null && total !== undefined && total > 0) {
    const done = Math.min(typeof interpolated === 'number' ? interpolated : job.bytesDone, total);
    p = Math.min(1, Math.max(0, done / total));
    bar.dataset.indeterminate = 'false';
    bar.style.setProperty('--p', String(p));
  } else {
    bar.dataset.indeterminate = ui === 'downloading' ? 'true' : 'false';
    bar.style.setProperty('--p', ui === 'complete' ? '1' : '0');
    p = ui === 'complete' ? 1 : 0;
  }
  const stateChanged = bar._ariaState !== job.state;
  if (force || stateChanged || !bar._ariaAt || nowMs - bar._ariaAt >= 1000) {
    bar._ariaAt = nowMs;
    bar._ariaState = job.state;
    const pct = Math.round(p * 100);
    bar.setAttribute('aria-valuenow', String(pct));
    if (total === null || total === undefined) {
      bar.setAttribute('aria-valuetext', 'size unknown');
    } else {
      const done = Math.min(typeof interpolated === 'number' ? interpolated : job.bytesDone, total);
      bar.setAttribute('aria-valuetext', `${pct} percent, ${formatBytes(done)} of ${formatBytes(total)}`);
    }
    bar.setAttribute('aria-label', jobDisplayName(job));
  }
}

export function createJobRow(job, ctx) {
  const tr = el('tr', { tabindex: '-1', 'aria-selected': 'false', dataset: { id: String(job.id) } });
  const badgeCell = el('td', { class: 'name-cell' }, [
    el('div', { class: 'name-line' }, []),
    el('div', { class: 'cell-stack' }, []),
  ]);
  const progressCell = el('td', { class: 'progress-cell' }, []);
  const speedCell = el('td', { class: 'speed', text: '—' });
  const etaCell = el('td', { class: 'eta', text: '—' });
  const categoryCell = el('td', { class: 'category-cell truncate', text: '—' });
  const queueCell = el('td', { class: 'queue-cell truncate', text: '—' });
  const actionsCell = el('td', { class: 'col-actions' });
  tr.append(badgeCell, categoryCell, progressCell, speedCell, etaCell, queueCell, actionsCell);
  const bar = createProgress(uiStateOf(job.state));
  const metaDone = el('span', { class: 'pct' });
  progressCell.append(bar, el('div', { class: 'progress-meta' }, [metaDone]));
  tr._parts = { badgeCell, progressCell, speedCell, etaCell, categoryCell, queueCell, actionsCell, bar, metaDone };
  tr._textAt = 0;
  tr._state = '';
  updateJobRow(tr, job, ctx, true);
  if (ctx && ctx.motion) ctx.motion.rowIn(tr);
  return tr;
}

export function updateJobRow(tr, job, ctx, force = false) {
  const nowMs = ctx && ctx.now ? ctx.now() : Date.now();
  const p = tr._parts;
  const viewOpts = { queueActive: job._queueActive !== false };
  const view = stateView(job, viewOpts);
  const stateChanged = tr._state !== job.state;
  const visible = tr.dataset.visible !== 'false';
  const interp = ctx && typeof ctx.interpolated === 'function' ? ctx.interpolated(job, nowMs) : job.bytesDone;
  updateProgress(p.bar, job, nowMs, { interpolated: interp, force: force || stateChanged, visible });
  if (force || stateChanged || nowMs - tr._textAt >= 1000) {
    tr._textAt = nowMs;
    tr._state = job.state;
    // name + badge + sub label — rebuilt only when the visible content key changes (keeps DOM identity)
    const line = p.badgeCell.firstChild;
    const name = jobDisplayName(job);
    const errMsg = job.state === 'error' && job.error ? job.error.message : '';
    const nameKey = `${job.state}|${name}|${errMsg}|${viewOpts.queueActive}`;
    if (tr._nameKey !== nameKey) {
      tr._nameKey = nameKey;
      line.textContent = '';
      const badge = createBadge(job, viewOpts);
      badge.dataset.badgeFor = String(job.id);
      line.append(badge, el('span', { class: 'name-text', text: name, title: name }));
      const stack = p.badgeCell.lastChild;
      stack.textContent = '';
      if (job.state === 'error' && job.error) {
        stack.append(el('span', { class: 'inline-error', text: shortError(job.error.message), title: job.error.message }));
      } else if (job.state === 'assembling') {
        stack.append(el('span', { class: 'state-sub', text: 'Finishing parts' }));
      }
      if (stateChanged && ctx && ctx.motion && badge) ctx.motion.badgePop(badge);
    }
    // progress text
    const total = job.bytesTotal;
    const done = Math.min(interp, total === null || total === undefined ? interp : total);
    p.metaDone.textContent = total === null || total === undefined
      ? `${formatBytes(done)} · size unknown`
      : `${formatBytes(done)} of ${formatBytes(total)} · ${formatPercent({ bytesDone: done, bytesTotal: total, state: job.state })}`;
    // other cells
    p.speedCell.textContent = job.state === 'downloading' || job.state === 'connecting' ? formatRate(job.speedBps) : '—';
    p.etaCell.textContent = formatEta(etaSeconds({ ...job, bytesDone: done }));
    p.categoryCell.textContent = job._category || '—';
    p.categoryCell.title = job._category || '';
    p.queueCell.textContent = job._queueName || '—';
    p.queueCell.title = job._queueName || '';
    // actions — rebuilt only when the state/action signature changes (keeps button focus during polling)
    const actions = rowActions(job, { queueActive: viewOpts.queueActive });
    const actionsSig = `${job.state}|${actions.map((a) => `${a.id}${a.disabled ? '!' : ''}`).join(',')}`;
    if (tr._actionsSig !== actionsSig) {
      tr._actionsSig = actionsSig;
      p.actionsCell.textContent = '';
      for (const a of actions) {
        if (a.id === 'properties') continue;
        const btn = el('button', {
          type: 'button',
          class: 'btn btn-icon row-action',
          'data-action': a.id,
          'data-job': String(job.id),
          'aria-label': `${a.label}: ${name}`,
          title: a.disabled ? `${a.label} — ${a.reason}` : a.label,
          'aria-disabled': a.disabled ? 'true' : null,
          disabled: a.disabled ? true : null,
        }, [icon(a.glyph, 'icon icon-sm')]);
        p.actionsCell.appendChild(btn);
      }
    }
  }
}

/// Keyed in-place table body update: rows keep DOM identity; only dirty/due rows are written.
export function syncJobRows(tbody, jobs, ctx) {
  const rows = tbody._rows || (tbody._rows = new Map());
  const seen = new Set();
  for (const job of jobs) {
    const id = String(job.id);
    seen.add(id);
    let tr = rows.get(id);
    if (!tr) {
      tr = createJobRow(job, ctx);
      rows.set(id, tr);
    } else {
      updateJobRow(tr, job, ctx);
    }
    if (ctx && ctx.isDirty && !ctx.isDirty(job.id) && tr._textAt > 0) {
      // Offscreen rows outside rAF sync are synced when they scroll in; cheap update here still respects 1 Hz text.
    }
  }
  for (const [id, tr] of [...rows.entries()]) {
    if (seen.has(id)) continue;
    rows.delete(id);
    if (ctx && ctx.motion) ctx.motion.rowOut(tr, () => { if (tr.parentNode) tr.parentNode.removeChild(tr); });
    else if (tr.parentNode) tr.parentNode.removeChild(tr);
  }
  jobs.forEach((job, i) => {
    const tr = rows.get(String(job.id));
    const current = tbody.children[i] || null;
    if (tr && tr !== current) tbody.insertBefore(tr, current);
  });
}

/* ---------------- dashboard helpers ---------------- */

export function renderKpis(container, stats, { quota, offline, lastOkMs } = {}) {
  container.textContent = '';
  const dim = offline ? 'true' : 'false';
  const card = (label, value, extra = {}) => el('div', { class: `card kpi ${extra.cls || ''}` }, [
    el('span', { class: 'kpi-label', text: label }),
    el('span', { class: 'kpi-value', text: value, dataset: { dim, kpi: extra.key || label.toLowerCase() } }),
  ]);
  container.append(
    card('Active', String(stats.active), { key: 'active' }),
    card('Total speed', formatRate(stats.totalSpeedBps), { key: 'speed' }),
    card('Queued', String(stats.queued), { key: 'queued' }),
    card('Completed', String(stats.complete), { key: 'complete' }),
  );
  if (quota && quota.enabled) {
    const p = quota.limitBytes > 0 ? Math.min(1, quota.usedBytes / quota.limitBytes) : 0;
    const bar = el('div', { class: 'progress quota-bar', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p * 100)), 'aria-label': 'Traffic quota usage' }, [
      el('div', { class: 'progress-fill' }),
    ]);
    bar.style.setProperty('--p', String(p));
    bar.dataset.uiState = quota.exceeded ? 'error' : 'downloading';
    container.append(el('div', { class: 'card kpi kpi-quota' }, [
      el('span', { class: 'kpi-label', text: 'Quota usage' }),
      el('span', { class: 'kpi-value', text: `${formatBytes(quota.usedBytes)} / ${formatBytes(quota.limitBytes)}`, dataset: { dim, kpi: 'quota' } }),
      bar,
      el('span', { class: 'quota-note', dataset: { exceeded: quota.exceeded ? 'true' : 'false' }, text: quota.exceeded ? 'Quota exceeded — downloads are waiting' : 'Rolling window usage' }),
    ]));
  }
  const footer = container.parentElement && container.parentElement.querySelector('.dashboard-updated');
  if (footer && lastOkMs) footer.textContent = `Last updated ${formatClock(lastOkMs)}`;
}

export function ensureSpeedGraph(wrap) {
  if (wrap._svg) return wrap._svg;
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('class', 'speed-graph');
  svg.setAttribute('viewBox', '0 0 600 160');
  svg.setAttribute('preserveAspectRatio', 'none');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'Total download speed, last 60 seconds');
  for (const y of [10, 80, 150]) {
    const line = document.createElementNS(ns, 'line');
    line.setAttribute('class', 'graph-grid');
    line.setAttribute('x1', '0'); line.setAttribute('x2', '600');
    line.setAttribute('y1', String(y)); line.setAttribute('y2', String(y));
    svg.appendChild(line);
  }
  const area = document.createElementNS(ns, 'path');
  area.setAttribute('class', 'graph-area');
  const line = document.createElementNS(ns, 'polyline');
  line.setAttribute('class', 'graph-line');
  svg.appendChild(area);
  svg.appendChild(line);
  wrap.appendChild(svg);
  const table = el('table', { class: 'visually-hidden' }, [
    el('caption', { text: 'Total speed samples, last 60 seconds' }),
    el('thead', {}, [el('tr', {}, [el('th', { scope: 'col', text: 'Time offset' }), el('th', { scope: 'col', text: 'Speed' })])]),
    el('tbody', { class: 'graph-samples' }),
  ]);
  wrap.appendChild(table);
  wrap._svg = svg;
  return svg;
}

export function renderSpeedGraph(wrap, samples, { motion, animate = false, nowMs = Date.now() } = {}) {
  const svg = ensureSpeedGraph(wrap);
  const line = svg.querySelector('.graph-line');
  const area = svg.querySelector('.graph-area');
  const series = Array.isArray(samples) ? samples.slice(-60) : [];
  const padded = new Array(Math.max(0, 60 - series.length)).fill(0).concat(series);
  const maxV = Math.max(1, ...padded);
  const pts = padded.map((v, i) => {
    const x = (i / 59) * 600;
    const y = 150 - (Math.max(0, v) / maxV) * 138;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  });
  line.setAttribute('points', pts.join(' '));
  area.setAttribute('d', `M0,150 L${pts.join(' L')} L600,150 Z`);
  const latest = series.length ? series[series.length - 1] : 0;
  if (!svg._ariaAt || nowMs - svg._ariaAt >= 1000 || animate) {
    svg._ariaAt = nowMs;
    svg.setAttribute('aria-label', `Total download speed, last 60 seconds, now ${formatRate(latest)}`);
  }
  const tbody = wrap.querySelector('.graph-samples');
  if (tbody) {
    tbody.textContent = '';
    for (let k = 0; k < 12; k += 1) {
      const idx = padded.length - 1 - k * 5;
      const v = idx >= 0 ? padded[idx] : 0;
      tbody.appendChild(el('tr', {}, [
        el('td', { text: k === 0 ? 'now' : `-${k * 5}s` }),
        el('td', { text: formatRate(v) }),
      ]));
    }
  }
  if (animate && motion) {
    let len = 0;
    try { len = typeof line.getTotalLength === 'function' ? line.getTotalLength() : 0; } catch { len = 0; }
    motion.graphDraw(line, area, len);
  } else {
    line.style.strokeDasharray = '';
    line.style.strokeDashoffset = '';
    area.style.opacity = '1';
  }
}

/* ---------------- inspector ---------------- */

export function renderInspectorPanel(panel, { job, details, keepSpeedCap = true, queueName = '' } = {}) {
  panel.textContent = '';
  if (!job) return;
  const view = stateView(job);
  const d = details || null;
  const head = el('div', { class: 'inspector-head' }, [
    el('div', { class: 'cell-stack' }, [
      el('h2', { class: 'inspector-title', text: jobDisplayName(job) }),
      el('div', {}, [createBadge(job)]),
    ]),
    el('button', { type: 'button', class: 'btn btn-icon inspector-close', 'data-action': 'close-inspector', 'aria-label': 'Close inspector', title: 'Close' }, [icon('x')]),
  ]);
  panel.appendChild(head);

  const urlBlock = el('div', { class: 'inspector-section' }, [
    el('h3', { text: 'Source' }),
    el('div', { class: 'copy-row' }, [
      el('span', { class: 'mono', text: job.url, title: job.url }),
      el('button', { type: 'button', class: 'btn btn-icon', 'data-action': 'copy-url', 'data-job': String(job.id), 'aria-label': 'Copy URL', title: 'Copy URL' }, [icon('copy', 'icon icon-sm')]),
    ]),
  ]);
  panel.appendChild(urlBlock);

  const kv = el('dl', { class: 'kv' });
  const addKv = (k, v, title) => {
    kv.append(el('dt', { text: k }), el('dd', { text: v === null || v === undefined || v === '' ? '—' : String(v), title: title || '' }));
  };
  if (d) {
    addKv('Destination', d.destPath || '—', d.destPath || '');
    addKv('Category', d.category || '—');
    addKv('Queue', d.queue || queueName || '—');
    addKv('Size known', d.sizeKnown ? 'yes' : 'no');
    addKv('Connections', d.maxConnections);
    addKv('Speed cap', d.speedCapBps ? `${formatSpeedCapKbps(d.speedCapBps)} KB/s` : 'No cap');
    addKv('Attempts', d.attempts);
    addKv('Added', formatDateTime(d.createdAtS));
    addKv('Updated', formatDateTime(d.updatedAtS));
  } else {
    addKv('Details', 'Loading…');
  }
  panel.appendChild(el('div', { class: 'inspector-section' }, [el('h3', { text: 'Details' }), kv]));

  if (job.state === 'error' && job.error) {
    panel.appendChild(el('div', { class: 'error-block', text: job.error.message }));
  }
  if (d && d.rangesSupported === false) {
    panel.appendChild(el('p', { class: 'warn-note', text: 'This server does not support ranged requests — the file will restart from the beginning.' }));
  }

  // limits form
  const capInput = el('input', { id: 'insp-speed-cap', class: 'input', type: 'text', inputmode: 'numeric', value: d && d.speedCapBps ? formatSpeedCapKbps(d.speedCapBps) : '', placeholder: 'No cap', 'aria-describedby': 'insp-cap-hint' });
  const mcInput = el('input', { id: 'insp-max-conn', class: 'input', type: 'text', inputmode: 'numeric', value: d ? String(d.maxConnections) : '', placeholder: 'Default', 'aria-describedby': 'insp-mc-hint' });
  const capErr = el('p', { class: 'field-error', id: 'insp-cap-error', hidden: true });
  const mcErr = el('p', { class: 'field-error', id: 'insp-mc-error', hidden: true });
  const keepSwitch = el('button', { type: 'button', class: 'switch', role: 'switch', 'aria-checked': keepSpeedCap ? 'true' : 'false', id: 'insp-keep-cap', 'data-action': 'toggle-keep-cap' }, [
    el('span', { class: 'switch-track' }, [el('span', { class: 'switch-knob' })]),
    el('span', { text: 'Keep speed cap after pause/resume' }),
  ]);
  const limitsForm = el('form', { class: 'inspector-section', id: 'insp-limits-form' }, [
    el('h3', { text: 'Limits' }),
    el('div', { class: 'field' }, [el('label', { class: 'field-label', for: 'insp-speed-cap', text: 'Speed cap (KB/s, blank = no cap)' }), capInput, capErr]),
    el('div', { class: 'field' }, [el('label', { class: 'field-label', for: 'insp-max-conn', text: 'Max connections (blank = default)' }), mcInput, mcErr]),
    keepSwitch,
    el('div', { class: 'inspector-actions' }, [el('button', { type: 'submit', class: 'btn btn-primary btn-sm', id: 'insp-apply-limits', text: 'Apply limits' })]),
  ]);
  panel.appendChild(limitsForm);

  if (job.state === 'error') {
    panel.appendChild(el('p', { class: 'field-hint', text: 'Auto-retry may run while the queue is active; error stays until a retry succeeds.' }));
  }

  if (d && Array.isArray(d.segments) && d.segments.length > 0) {
    const list = el('ul', { class: 'segment-list' });
    for (const seg of d.segments) {
      const len = seg.end === null || seg.end === undefined ? null : seg.end - seg.start + 1;
      const p = len && len > 0 ? Math.min(1, seg.done / len) : 0;
      const bar = el('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': String(Math.round(p * 100)), 'aria-label': `Segment ${seg.id}` }, [
        el('div', { class: 'progress-fill' }),
      ]);
      bar.style.setProperty('--p', String(p));
      bar.dataset.uiState = seg.state === 'done' ? 'complete' : seg.state === 'active' ? 'downloading' : 'queued';
      list.appendChild(el('li', { class: 'segment-item' }, [
        el('div', { class: 'segment-head' }, [
          el('span', { class: 'mono', text: `#${seg.id} ${formatBytes(seg.start)}–${len === null ? '∞' : formatBytes(seg.end)}` }),
          el('span', { class: 'mono', text: `${formatBytes(seg.done)} · ${seg.state}` }),
        ]),
        bar,
      ]));
    }
    panel.appendChild(el('div', { class: 'inspector-section' }, [el('h3', { text: `Segments (${d.segments.length})` }), list]));
  }

  const actions = rowActions(job).filter((a) => a.id !== 'properties');
  const actionRow = el('div', { class: 'inspector-actions' });
  for (const a of actions) {
    actionRow.appendChild(el('button', {
      type: 'button',
      class: `btn btn-sm ${a.id === 'remove' || a.id === 'cancel' ? 'btn-danger' : 'btn-ghost'}`,
      'data-action': a.id,
      'data-job': String(job.id),
      disabled: a.disabled ? true : null,
      'aria-disabled': a.disabled ? 'true' : null,
      title: a.disabled ? a.reason : a.label,
      text: a.label,
    }));
  }
  panel.appendChild(actionRow);
}
