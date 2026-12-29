// Background context (MV3 service worker in Chrome/Edge, event page in Firefox).
// Only this module talks to the native messaging host; content scripts use the fixed message schema.
// All browser event listeners are registered synchronously at the top level so a cold-started
// worker still intercepts downloads, clicks, menus and webRequest headers.
import { api, isFirefox } from './platform.js';
import { createNmhClient } from './nmh-client.js';
import { createTakeover } from './core/takeover.js';
import { createMediaStore } from './core/media-store.js';
import { classifyCandidate, isSabrMediaUrl } from './core/media-kind.js';
import { buildMediaFoundParams, buildMediaDownloadRecord } from './core/media.js';
import { buildYouTubeListing } from './core/youtube-format.js';
import { buildHandoffRecord } from './core/handoff.js';
import { planBatch } from './core/batch.js';
import { resolveMenuEntries } from './core/menu.js';
import { validateContentMessage, validateContentReply, validatePageMessage } from './core/protocol.js';
import { handoffAllowed, isHttpUrl, stripFragment, hostOf } from './core/url-guard.js';
import { DEFAULT_SETTINGS, normalizeSettings, isSiteExcluded } from './core/settings.js';
import { createRequestCapture, parseCookieHeader, mergeCookies } from './core/capture.js';
import { enqueuePending } from './core/queue.js';
import { createRedirectMap } from './core/redirect.js';

const UA = typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '';
const client = createNmhClient({
  connectNative: (name) => api.runtime.connectNative(name),
  clientName: isFirefox ? 'blood-ext-firefox' : 'blood-ext-chrome',
});
const mediaStore = createMediaStore();
const capture = createRequestCapture();
const redirects = createRedirectMap();
const popupPorts = new Set();
let popupPingTimer = null;

const MENU_SINGLE = 'blood-download';
const MENU_ALL = 'blood-all-links';
const PING_INTERVAL_MS = 20000;
const QUEUE_KEY = 'pendingDownloads';
const SETTINGS_KEY = 'bloodSettings';
const ENGINE_START_TIMEOUT_MS = 3000;
const ENGINE_POLL_DELAYS_MS = [300, 600, 1000, 1500];

let settings = normalizeSettings(DEFAULT_SETTINGS);
let pendingQueue = [];
let queueLoaded = false;
let flushing = false;
let keepaliveTimer = null;

function storageLocal() {
  return api.storage && api.storage.local ? api.storage.local : null;
}

function sessionArea() {
  return api.storage && api.storage.session ? api.storage.session : api.storage.local;
}

async function sessionGet(key) {
  try {
    const got = await sessionArea().get(key);
    return got ? got[key] : undefined;
  } catch {
    return undefined;
  }
}

async function sessionSet(obj) {
  try {
    await sessionArea().set(obj);
  } catch {
    /* storage is best-effort */
  }
}

async function loadSettings() {
  const area = storageLocal();
  if (!area) return settings;
  try {
    const got = await area.get(SETTINGS_KEY);
    settings = normalizeSettings(got && got[SETTINGS_KEY]);
  } catch {
    settings = normalizeSettings(DEFAULT_SETTINGS);
  }
  return settings;
}

async function loadQueue() {
  const area = storageLocal();
  if (area) {
    try {
      const got = await area.get(QUEUE_KEY);
      const list = got && Array.isArray(got[QUEUE_KEY]) ? got[QUEUE_KEY] : [];
      pendingQueue = list.filter((r) => r && typeof r.url === 'string' && r.url.length > 0);
    } catch {
      pendingQueue = [];
    }
  }
  queueLoaded = true;
}

async function saveQueue() {
  const area = storageLocal();
  if (!area) return;
  try {
    await area.set({ [QUEUE_KEY]: pendingQueue });
  } catch {
    /* queue persistence is best-effort */
  }
}

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function queueBadge() {
  if (!api.action || typeof api.action.setBadgeText !== 'function') return;
  const count = pendingQueue.length;
  try {
    const p = api.action.setBadgeText({ text: count > 0 ? String(count) : '' });
    if (p && typeof p.catch === 'function') p.catch(() => {});
    if (count > 0) {
      const c = api.action.setBadgeBackgroundColor({ color: '#b71c1c' });
      if (c && typeof c.catch === 'function') c.catch(() => {});
    }
  } catch {
    /* badge is best-effort */
  }
}

async function setBadge(tabId, count) {
  try {
    await api.action.setBadgeText({ tabId, text: count > 0 ? String(count) : '' });
    if (count > 0) await api.action.setBadgeBackgroundColor({ tabId, color: '#b71c1c' });
  } catch {
    /* tab may be gone */
  }
}

async function rememberDuplicate(jobId, url) {
  await sessionSet({ lastDuplicate: { jobId: jobId || null, url: url || '', at: Date.now() } });
  broadcastPopups();
}

// --- always-enabled context menus (FR-42): never disabled, engine state is handled on click ---

function createMenus() {
  api.contextMenus.removeAll(() => {
    api.contextMenus.create({
      id: MENU_SINGLE,
      title: 'Download with Blood IDM',
      enabled: true,
      contexts: ['link', 'image', 'video', 'audio', 'selection', 'page'],
    });
    api.contextMenus.create({ id: MENU_ALL, title: 'Download all links…', enabled: true, contexts: ['page'] });
  });
}

// --- engine lifecycle: optional engine.start via NMH, warm port keepalive, reconnect ---

async function ensureEngineReady() {
  let st = 'unavailable';
  try {
    st = await client.ensureHello();
  } catch {
    st = 'unavailable';
  }
  if (st === 'ready') {
    // A cached hello status can be stale after the engine crashed: confirm with a fast ping.
    try { await client.ping(); } catch { /* treat as unavailable */ }
    if (client.status === 'ready') return 'ready';
  }
  // Ask the native host to start the engine. Old hosts answer E_UNKNOWN_METHOD: nothing to wait for.
  let startResp = null;
  try {
    startResp = await client.call('engine.start', {}, ENGINE_START_TIMEOUT_MS);
  } catch {
    startResp = { ok: false, error: { code: 'E_TIMEOUT', message: 'engine did not answer in time' } };
  }
  if (startResp && !startResp.ok && startResp.error && startResp.error.code === 'E_UNKNOWN_METHOD') {
    return client.status === 'ready' ? 'ready' : 'unavailable';
  }
  for (const d of ENGINE_POLL_DELAYS_MS) {
    await delay(d);
    try {
      await client.ping();
    } catch {
      /* keep polling */
    }
    if (client.status === 'ready') return 'ready';
    if (client.helloDone) {
      try { st = await client.ensureHello(); } catch { st = 'unavailable'; }
      if (st === 'ready') return 'ready';
    }
  }
  return client.status === 'ready' ? 'ready' : 'unavailable';
}

function startKeepalive() {
  if (keepaliveTimer) return;
  client.acquire('keepalive');
  void ensureEngineReady().then(() => broadcastPopups()).catch(() => {});
  keepaliveTimer = setInterval(() => {
    if (client.status === 'ready') {
      void client.ping().then(() => {
        if (client.status === 'ready') void flushQueue();
        broadcastPopups();
      });
    } else {
      void ensureEngineReady().then(() => broadcastPopups()).catch(() => {});
    }
  }, PING_INTERVAL_MS);
}

async function enqueueDownload(record) {
  if (!queueLoaded) await loadQueue();
  const res = enqueuePending(pendingQueue, record);
  if (!res.added) return false;
  pendingQueue = res.pending;
  await saveQueue();
  queueBadge();
  broadcastPopups();
  return true;
}

async function flushQueue() {
  if (flushing || client.status !== 'ready') return;
  if (!queueLoaded) await loadQueue();
  if (pendingQueue.length === 0) return;
  flushing = true;
  try {
    while (pendingQueue.length > 0 && client.status === 'ready') {
      const record = pendingQueue[0];
      let resp;
      try {
        resp = await client.call('download.add', record, 5000);
      } catch {
        break;
      }
      if (resp && resp.ok) {
        pendingQueue.shift();
      } else if (resp && resp.error && resp.error.code === 'E_DUPLICATE') {
        const jobId = resp.error.data && resp.error.data.jobId ? resp.error.data.jobId : null;
        await rememberDuplicate(jobId, record.url);
        pendingQueue.shift();
      } else {
        break;
      }
      await saveQueue();
      queueBadge();
      broadcastPopups();
    }
  } finally {
    flushing = false;
  }
}

client.onStatus((status) => {
  if (status === 'ready') void flushQueue();
  broadcastPopups();
});

// --- media detection (FR-43) ---

async function sendMediaFound(tabId, pageUrl, item) {
  if (!item || item.mediaId) return;
  let cookieList = [];
  try {
    cookieList = await api.cookies.getAll({ url: item.url });
  } catch {
    cookieList = [];
  }
  const params = buildMediaFoundParams({
    url: item.url,
    pageUrl,
    kind: item.kind,
    title: item.title,
    mime: item.mime,
    size: item.size,
    userAgent: UA,
    cookieList,
  });
  if (!params) return;
  const resp = await client.call('media.found', params, 5000);
  if (resp.ok && resp.result && typeof resp.result.mediaId === 'string') {
    mediaStore.setMediaId(tabId, item.url, resp.result.mediaId);
  }
}

async function flushAllMedia() {
  if (client.status !== 'ready') return;
  for (const t of mediaStore.tabs()) {
    if (!isHttpUrl(t.pageUrl)) continue;
    for (const item of t.items) {
      if (!item.mediaId) await sendMediaFound(t.tabId, t.pageUrl, item);
    }
  }
}

async function addMediaCandidate(tabId, pageUrl, cand) {
  if (!isHttpUrl(pageUrl)) return null;
  if (isSabrMediaUrl(cand.url)) return null;
  const kind = classifyCandidate({
    url: cand.url,
    contentType: cand.contentType || cand.mime || '',
    elementTag: cand.elementTag || null,
  });
  if (!kind) return null;
  const res = mediaStore.add(tabId, pageUrl, {
    url: cand.url,
    kind,
    title: cand.title || '',
    mime: cand.mime || '',
    size: cand.size === undefined ? null : cand.size,
  });
  if (!res) return null;
  if (res.added) {
    await setBadge(tabId, res.count);
    void sendMediaFound(tabId, pageUrl, res.item).then(() => broadcastPopups()).catch(() => {});
    broadcastPopups();
  }
  return res;
}

async function handleMediaCandidates(tab, candidates) {
  const pageUrl = tab.url || '';
  if (!isHttpUrl(pageUrl)) return { ok: true, added: 0 };
  let added = 0;
  for (const c of candidates) {
    const res = await addMediaCandidate(tab.id, pageUrl, {
      url: c.url,
      title: c.title || tab.title || '',
      elementTag: c.tag,
    });
    if (res && res.added) added += 1;
  }
  return { ok: true, added };
}

// --- overlay (T1c): format menu and one-click hand-off ---

async function handleOverlayDownload(tab, msg) {
  const pageUrl = tab && typeof tab.url === 'string' ? tab.url : '';
  const rec = await handoffOne({ url: msg.url, name: msg.filename }, pageUrl);
  if (!rec) return { ok: false, error: { code: 'E_INVALID_PARAM', message: 'invalid parameter' } };
  const resp = await client.call('download.add', rec, 15000);
  if (resp && resp.ok) {
    const jobId = resp.result && resp.result.jobId !== undefined ? resp.result.jobId : null;
    return { ok: true, jobId };
  }
  const err = resp && resp.error ? resp.error : { code: 'E_INTERNAL', message: 'internal error' };
  if (err.code === 'E_DUPLICATE') {
    const jobId = err.data && err.data.jobId ? err.data.jobId : null;
    await rememberDuplicate(jobId, rec.url);
  }
  return { ok: false, error: err };
}

function handleOverlayFormats(tab, payload) {
  const pageTitle = tab && typeof tab.title === 'string' ? tab.title : '';
  const listing = buildYouTubeListing(payload, { pageTitle });
  return { ok: true, listing };
}

function handleGetPageMedia(tab) {
  if (!tab || typeof tab.id !== 'number') return { ok: true, items: [] };
  const items = mediaStore.list(tab.id).slice(0, 100).map((it) => ({
    url: it.url,
    kind: it.kind,
    title: it.title,
    mime: it.mime,
    size: it.size,
  }));
  return { ok: true, items };
}

// --- hand-off helpers ---

async function cookiesFor(url) {
  try {
    return await api.cookies.getAll({ url });
  } catch {
    return [];
  }
}

async function handoffOne(entry, pageUrl, captured = null) {
  let cookieList = await cookiesFor(entry.url);
  if (captured && captured.cookie) {
    cookieList = mergeCookies(cookieList, parseCookieHeader(captured.cookie, hostOf(entry.url)));
  }
  return buildHandoffRecord({
    url: entry.url,
    referer: (captured && captured.referer) || pageUrl,
    filename: entry.name,
    cookieList,
    userAgent: UA,
  });
}

// --- batch link download (FR-42) ---

async function handleBatchSend(pageUrl, items) {
  const slots = [];
  const records = [];
  for (const item of items) {
    const rec = await handoffOne(item, pageUrl);
    slots.push(rec ? records.length : -1);
    if (rec) records.push(rec);
  }
  if (records.length === 0) {
    return {
      ok: true,
      results: items.map(() => ({ ok: false, error: { code: 'E_INVALID_PARAM', message: 'invalid parameter' } })),
    };
  }
  const resp = await client.call('download.batch', { items: records }, 30000);
  if (!resp.ok) return { ok: false, error: resp.error };
  const engineResults = resp.result && Array.isArray(resp.result.results) ? resp.result.results : [];
  const results = [];
  for (let i = 0; i < items.length; i += 1) {
    const slot = slots[i];
    if (slot < 0) results.push({ ok: false, error: { code: 'E_INVALID_PARAM', message: 'invalid parameter' } });
    else results.push(engineResults[slot] || { ok: false, error: { code: 'E_INTERNAL', message: 'missing result' } });
  }
  for (let i = 0; i < results.length; i += 1) {
    const r = results[i];
    if (r && r.ok === false && r.error && r.error.code === 'E_DUPLICATE') await rememberDuplicate(null, items[i].url);
  }
  return { ok: true, results };
}

// --- context menu actions ---

async function handleAllLinks(tab) {
  let links = [];
  try {
    const reply = await api.tabs.sendMessage(tab.id, { type: 'ext.collectLinks' }, { frameId: 0 });
    const v = validateContentReply('links', reply);
    if (v.ok) links = v.links;
  } catch {
    links = [];
  }
  const plan = planBatch(links);
  await sessionSet({
    pendingBatch: {
      pageUrl: tab.url || '',
      items: plan.items,
      total: plan.total,
      truncated: plan.truncated,
      message: plan.message,
      createdAt: Date.now(),
    },
  });
  await api.tabs.create({ url: api.runtime.getURL('confirm.html') });
}

async function handleSingleMenu(info, tab) {
  let suggestion = {};
  try {
    const frameId = typeof info.frameId === 'number' ? info.frameId : 0;
    const reply = await api.tabs.sendMessage(tab.id, { type: 'ext.getContextSuggestion' }, { frameId });
    const v = validateContentReply('suggestion', reply);
    if (v.ok) suggestion = v.suggestion;
  } catch {
    suggestion = {};
  }
  const entries = resolveMenuEntries({ info, suggestion });
  const pageUrl = info.pageUrl || tab.url || '';
  for (const entry of entries) {
    const captured = capture.get(entry.url);
    const rec = await handoffOne(entry, pageUrl, captured);
    if (!rec) continue;
    const status = await ensureEngineReady();
    let resp = { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unavailable' } };
    if (status === 'ready') {
      try {
        resp = await client.call('download.add', rec, 5000);
      } catch {
        resp = { ok: false, error: { code: 'E_TIMEOUT', message: 'engine did not answer in time' } };
      }
    }
    if (resp && resp.ok) {
      broadcastPopups();
      continue;
    }
    if (resp && resp.error && resp.error.code === 'E_DUPLICATE') {
      const jobId = resp.error.data && resp.error.data.jobId ? resp.error.data.jobId : null;
      await rememberDuplicate(jobId, rec.url);
      continue;
    }
    // Engine unreachable or transient failure: queue it, nothing is silently lost.
    await enqueueDownload(rec);
  }
}

async function handleMenuClick(info, tab) {
  if (!tab || typeof tab.id !== 'number' || !info) return;
  startKeepalive();
  client.acquire('menu');
  try {
    if (info.menuItemId === MENU_ALL) await handleAllLinks(tab);
    else if (info.menuItemId === MENU_SINGLE) await handleSingleMenu(info, tab);
  } finally {
    client.release('menu');
  }
}

// --- content-script click net (T1a) ---

async function handleClickTakeover(sender, msg) {
  startKeepalive();
  const pageUrl = (sender.tab && sender.tab.url) || msg.pageUrl || '';
  if (!isHttpUrl(pageUrl)) return { ok: false, error: 'E_FORBIDDEN' };
  if (!handoffAllowed(msg.url)) return { ok: false, error: 'E_INVALID_PARAM' };
  if (!settings.enabled) return { ok: false, error: 'E_DISABLED' };
  if (isSiteExcluded(pageUrl, settings.excludedSites) || isSiteExcluded(msg.url, settings.excludedSites)) {
    return { ok: false, error: 'E_DISABLED' };
  }
  // Use a redirect observed by the browser (webRequest) when available; otherwise the engine follows it.
  const resolved = redirects.resolve(msg.url);
  const url = stripFragment(handoffAllowed(resolved) ? resolved : msg.url);
  const cap = capture.get(msg.url) || capture.get(url);
  let cookieList = await cookiesFor(url);
  if (cap && cap.cookie) cookieList = mergeCookies(cookieList, parseCookieHeader(cap.cookie, hostOf(url)));
  const record = buildHandoffRecord({
    url,
    referer: pageUrl,
    filename: msg.filename || msg.linkText,
    cookieList,
    userAgent: UA,
  });
  if (!record) return { ok: false, error: 'E_INVALID_PARAM' };
  const status = await ensureEngineReady();
  if (status !== 'ready') {
    await enqueueDownload(record);
    return { ok: true, queued: true };
  }
  let resp;
  try {
    resp = await client.call('download.add', record, 5000);
  } catch {
    resp = { ok: false, error: { code: 'E_TIMEOUT', message: 'engine did not answer in time' } };
  }
  if (resp && resp.ok) {
    broadcastPopups();
    return { ok: true, jobId: resp.result && resp.result.jobId };
  }
  if (resp && resp.error && resp.error.code === 'E_DUPLICATE') {
    const jobId = resp.error.data && resp.error.data.jobId ? resp.error.data.jobId : null;
    await rememberDuplicate(jobId, record.url);
    return { ok: true, duplicate: true, jobId };
  }
  await enqueueDownload(record);
  return { ok: true, queued: true };
}

// --- browser download takeover (FR-41 / T1a) ---

const takeover = createTakeover({
  downloads: {
    pause: (id) => api.downloads.pause(id),
    resume: (id) => api.downloads.resume(id),
    cancel: (id) => api.downloads.cancel(id),
  },
  cookies: { getAll: (url) => cookiesFor(url) },
  nmh: { call: (method, params, timeoutMs) => client.call(method, params, timeoutMs) },
  ensureEngine: () => ensureEngineReady(),
  userAgent: UA,
  getSettings: () => settings,
  getCaptured: (url) => capture.get(url),
  onQueue: (record) => enqueueDownload(record),
  onDuplicate: (dup) => { void rememberDuplicate(dup.jobId, dup.url); },
  onJob: () => { broadcastPopups(); },
});

function shouldTakeOverDownload(item) {
  const target = item && (item.finalUrl || item.url);
  if (typeof target !== 'string') return false;
  if (!handoffAllowed(target)) return false;
  if (!settings.enabled) return false;
  if (isSiteExcluded(target, settings.excludedSites)) return false;
  if (typeof item.referrer === 'string' && item.referrer && isSiteExcluded(item.referrer, settings.excludedSites)) return false;
  return true;
}

// --- popup port (FR-43, FR-44) ---

function popupState(rec) {
  return {
    engineStatus: client.status,
    engineVersion: client.engineVersion,
    candidates: rec.tabId != null ? mediaStore.list(rec.tabId) : [],
    settings: normalizeSettings(settings),
    queued: pendingQueue.length,
  };
}

async function sendPopupState(rec) {
  const dup = await sessionGet('lastDuplicate');
  const state = popupState(rec);
  state.duplicate = dup || null;
  try {
    rec.port.postMessage({ type: 'ext.popupState', state });
  } catch {
    /* popup closed */
  }
}

function broadcastPopups() {
  for (const rec of popupPorts) void sendPopupState(rec);
}

async function handlePopupMessage(rec, msg) {
  if (!msg || typeof msg !== 'object' || msg.type !== 'ext.popupDownload') return;
  const url = typeof msg.url === 'string' ? msg.url : '';
  const pageUrl = rec.pageUrl || (typeof msg.pageUrl === 'string' ? msg.pageUrl : '');
  const reply = (payload) => {
    try { rec.port.postMessage(Object.assign({ type: 'ext.popupResult', url }, payload)); } catch { /* closed */ }
  };
  const fail = (error) => reply({ ok: false, error });
  if (!isHttpUrl(pageUrl) || !handoffAllowed(url)) {
    fail({ code: 'E_INVALID_PARAM', message: 'invalid parameter' });
    return;
  }
  startKeepalive();
  client.acquire('popup-download');
  try {
    const cookieList = await cookiesFor(url);
    const req = buildMediaDownloadRecord({ url, pageUrl, userAgent: UA, cookieList });
    if (!req) {
      fail({ code: 'E_INVALID_PARAM', message: 'invalid parameter' });
      return;
    }
    const status = await ensureEngineReady();
    if (status !== 'ready') {
      await enqueueDownload(req);
      reply({ ok: true, queued: true });
      return;
    }
    const resp = await client.call('download.add', req, 5000);
    if (resp.ok) {
      reply({ ok: true, jobId: resp.result.jobId });
      return;
    }
    if (resp.error && resp.error.code === 'E_DUPLICATE') {
      const jobId = resp.error.data && resp.error.data.jobId ? resp.error.data.jobId : null;
      await rememberDuplicate(jobId, req.url);
      fail(resp.error);
      return;
    }
    if (resp.error && resp.error.code === 'E_ENGINE_UNAVAILABLE') {
      await enqueueDownload(req);
      reply({ ok: true, queued: true });
      return;
    }
    fail(resp.error || { code: 'E_INTERNAL', message: 'internal error' });
  } finally {
    client.release('popup-download');
  }
}

async function initPopupPort(rec) {
  try {
    const tabs = await api.tabs.query({ active: true, currentWindow: true });
    const tab = tabs && tabs[0];
    if (tab) {
      rec.tabId = tab.id;
      rec.pageUrl = tab.url || '';
    }
  } catch {
    /* ignore */
  }
  await loadSettings();
  await ensureEngineReady();
  void sendPopupState(rec);
}

// --- top-level event wiring (must stay synchronous) ---

api.runtime.onInstalled.addListener(() => {
  createMenus();
  void loadSettings();
  void loadQueue().then(queueBadge);
  startKeepalive();
});
api.runtime.onStartup.addListener(() => {
  createMenus();
  void loadSettings();
  void loadQueue().then(queueBadge);
  startKeepalive();
});

if (api.storage && api.storage.onChanged && api.storage.onChanged.addListener) {
  api.storage.onChanged.addListener((changes, area) => {
    if (area && area !== 'local') return;
    if (changes && changes[SETTINGS_KEY]) {
      settings = normalizeSettings(changes[SETTINGS_KEY].newValue);
      broadcastPopups();
    }
  });
}

// Chrome/Edge: onDeterminingFilename is the takeover point (suggest synchronously, then handle).
const hasDetermining = !!(api.downloads && api.downloads.onDeterminingFilename && api.downloads.onDeterminingFilename.addListener);
if (hasDetermining) {
  api.downloads.onDeterminingFilename.addListener((item, suggest) => {
    if (!shouldTakeOverDownload(item)) {
      try { if (typeof suggest === 'function') suggest(); } catch { /* ignore */ }
      return;
    }
    // Do NOT call suggest() before cancelling: for fast/small files that lets the browser finish first.
    // The suggest callback is only used if the cancel itself fails (browser download then continues).
    startKeepalive();
    client.acquire('takeover');
    void takeover.handleDetermining(item, suggest).finally(() => client.release('takeover'));
  });
} else if (api.downloads && api.downloads.onCreated && api.downloads.onCreated.addListener) {
  // Firefox (no onDeterminingFilename): pause -> hand off -> cancel/resume.
  api.downloads.onCreated.addListener((item) => {
    if (!shouldTakeOverDownload(item)) return;
    startKeepalive();
    client.acquire('takeover');
    void takeover.handleCreated(item).finally(() => client.release('takeover'));
  });
}

api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  handleIncoming(msg, sender)
    .then((res) => sendResponse(res))
    .catch(() => sendResponse({ ok: false, error: 'E_INTERNAL' }));
  return true;
});

async function handleIncoming(msg, sender) {
  if (!sender || sender.id !== api.runtime.id) return { ok: false, error: 'E_FORBIDDEN' };
  if (sender.tab && typeof sender.tab.id === 'number') {
    const v = validateContentMessage(msg);
    if (!v.ok) return { ok: false, error: v.error };
    if (v.type === 'ext.mediaCandidates') return handleMediaCandidates(sender.tab, v.candidates);
    if (v.type === 'ext.takeoverClick') return handleClickTakeover(sender, v);
    if (v.type === 'ext.overlayDownload') return handleOverlayDownload(sender.tab, v);
    if (v.type === 'ext.overlayFormats') return handleOverlayFormats(sender.tab, v.payload);
    if (v.type === 'ext.getPageMedia') return handleGetPageMedia(sender.tab);
    return { ok: false, error: 'E_UNKNOWN_TYPE' };
  }
  const pv = validatePageMessage(msg);
  if (!pv.ok) return { ok: false, error: pv.error };
  if (pv.type === 'ext.batchSend') return handleBatchSend(pv.pageUrl, pv.items);
  return { ok: false, error: 'E_UNKNOWN_TYPE' };
}

api.contextMenus.onClicked.addListener((info, tab) => { void handleMenuClick(info, tab); });

api.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo && changeInfo.url) {
    mediaStore.reset(tabId);
    void setBadge(tabId, 0);
    broadcastPopups();
  }
});
api.tabs.onRemoved.addListener((tabId) => { mediaStore.remove(tabId); });

// Read-only request-header capture: Referer and Cookie the browser actually sent (T1a).
if (api.webRequest && api.webRequest.onSendHeaders && api.webRequest.onSendHeaders.addListener) {
  const headerSpec = isFirefox ? ['requestHeaders'] : ['requestHeaders', 'extraHeaders'];
  try {
    api.webRequest.onSendHeaders.addListener((details) => {
      if (!details || !details.url || !/^https?:\/\//i.test(details.url)) return;
      let referer = '';
      let cookie = '';
      for (const h of details.requestHeaders || []) {
        const name = String(h && h.name ? h.name : '').toLowerCase();
        if (name === 'referer' && !referer) referer = String(h.value || '');
        if (name === 'cookie' && !cookie) cookie = String(h.value || '');
      }
      if (referer || cookie) capture.remember({ url: details.url, referer, cookie });
    }, { urls: ['http://*/*', 'https://*/*'] }, headerSpec);
  } catch {
    /* older browser without extraHeaders support: cookies still come from the cookies API */
  }
}

// Browser-observed redirects (read-only) for click-net resolution.
if (api.webRequest && api.webRequest.onBeforeRedirect && api.webRequest.onBeforeRedirect.addListener) {
  api.webRequest.onBeforeRedirect.addListener((details) => {
    if (!details || typeof details.url !== 'string' || typeof details.redirectUrl !== 'string') return;
    redirects.remember(details.url, details.redirectUrl);
  }, { urls: ['http://*/*', 'https://*/*'] }, ['responseHeaders']);
}

api.webRequest.onHeadersReceived.addListener((details) => {
  if (!details || details.tabId === undefined || details.tabId < 0) return;
  const url = details.url;
  if (!/^https?:\/\//i.test(url)) return;
  let mime = '';
  let size = null;
  for (const h of details.responseHeaders || []) {
    const name = String(h.name || '').toLowerCase();
    if (name === 'content-type' && !mime) mime = String(h.value || '').split(';')[0].trim().toLowerCase();
    if (name === 'content-length' && size === null) {
      const n = parseInt(h.value, 10);
      if (Number.isFinite(n) && n >= 0) size = n;
    }
  }
  void handleNetworkCandidate(details.tabId, url, mime, size);
}, { urls: ['http://*/*', 'https://*/*'] }, ['responseHeaders']);

async function handleNetworkCandidate(tabId, url, mime, size) {
  const kind = classifyCandidate({ url, contentType: mime, elementTag: null });
  if (!kind) return;
  let tab = null;
  try {
    tab = await api.tabs.get(tabId);
  } catch {
    tab = null;
  }
  if (!tab || !isHttpUrl(tab.url || '')) return;
  const res = await addMediaCandidate(tabId, tab.url, { url, mime, size, title: tab.title || '', elementTag: null });
  if (res && res.added) broadcastPopups();
}

api.runtime.onConnect.addListener((port) => {
  if (!port || port.name !== 'popup') return;
  const rec = { port, tabId: null, pageUrl: '' };
  popupPorts.add(rec);
  client.acquire('popup');
  if (!popupPingTimer) {
    popupPingTimer = setInterval(() => {
      void client.ping().then(() => broadcastPopups());
    }, PING_INTERVAL_MS);
  }
  port.onDisconnect.addListener(() => {
    popupPorts.delete(rec);
    if (popupPorts.size === 0 && popupPingTimer) {
      clearInterval(popupPingTimer);
      popupPingTimer = null;
    }
    client.release('popup');
  });
  port.onMessage.addListener((msg) => { void handlePopupMessage(rec, msg); });
  void initPopupPort(rec);
});
