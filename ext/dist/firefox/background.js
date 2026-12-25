// Background context (MV3 service worker in Chrome, event page in Firefox).
// Only this module talks to the native messaging host; content scripts use the fixed message schema.
import { api, isFirefox } from './platform.js';
import { createNmhClient } from './nmh-client.js';
import { createTakeover } from './core/takeover.js';
import { createMediaStore } from './core/media-store.js';
import { classifyCandidate } from './core/media-kind.js';
import { buildMediaFoundParams, buildMediaDownloadRecord } from './core/media.js';
import { buildHandoffRecord } from './core/handoff.js';
import { planBatch } from './core/batch.js';
import { resolveMenuEntries } from './core/menu.js';
import { validateContentMessage, validateContentReply, validatePageMessage } from './core/protocol.js';
import { handoffAllowed, isHttpUrl } from './core/url-guard.js';

const UA = typeof navigator !== 'undefined' && navigator.userAgent ? navigator.userAgent : '';
const client = createNmhClient({
  connectNative: (name) => api.runtime.connectNative(name),
  clientName: isFirefox ? 'blood-ext-firefox' : 'blood-ext-chrome',
});
const mediaStore = createMediaStore();
const popupPorts = new Set();
let popupPingTimer = null;

const MENU_SINGLE = 'blood-download';
const MENU_ALL = 'blood-all-links';
const PING_INTERVAL_MS = 20000;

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

async function syncMenus(status) {
  const enabled = status === 'ready';
  for (const id of [MENU_SINGLE, MENU_ALL]) {
    try {
      const p = api.contextMenus.update(id, { enabled });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* menu not created yet */
    }
  }
}

async function ensureEngineReady() {
  // Re-check a stale "unavailable" hello with one ping: the engine may have started since the port opened.
  let st = await client.ensureHello();
  if (st !== 'ready') {
    await client.ping();
    st = client.status;
  }
  return st;
}

client.onStatus((status) => {
  void syncMenus(status);
  if (status === 'ready') void flushAllMedia();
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

// --- hand-off helpers ---

async function cookiesFor(url) {
  try {
    return await api.cookies.getAll({ url });
  } catch {
    return [];
  }
}

async function handoffOne(entry, pageUrl) {
  const cookieList = await cookiesFor(entry.url);
  return buildHandoffRecord({
    url: entry.url,
    referer: pageUrl,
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

// --- context menus (FR-42) ---

function createMenus() {
  api.contextMenus.removeAll(() => {
    api.contextMenus.create({
      id: MENU_SINGLE,
      title: 'Download with Blood IDM',
      contexts: ['link', 'image', 'video', 'audio', 'selection'],
    });
    api.contextMenus.create({ id: MENU_ALL, title: 'Download all links…', contexts: ['page'] });
  });
}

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
    const rec = await handoffOne(entry, pageUrl);
    if (!rec) continue;
    const resp = await client.call('download.add', rec, 5000);
    if (resp && !resp.ok && resp.error && resp.error.code === 'E_DUPLICATE') {
      const jobId = resp.error.data && resp.error.data.jobId ? resp.error.data.jobId : null;
      await rememberDuplicate(jobId, rec.url);
    }
  }
}

async function handleMenuClick(info, tab) {
  if (!tab || typeof tab.id !== 'number' || !info) return;
  client.acquire('menu');
  try {
    if (info.menuItemId === MENU_ALL) await handleAllLinks(tab);
    else if (info.menuItemId === MENU_SINGLE) await handleSingleMenu(info, tab);
  } finally {
    client.release('menu');
  }
}

// --- browser download takeover (FR-41) ---

const takeover = createTakeover({
  downloads: api.downloads,
  cookies: { getAll: (url) => cookiesFor(url) },
  nmh: { call: (method, params, timeoutMs) => client.call(method, params, timeoutMs) },
  ensureEngine: ensureEngineReady,
  userAgent: UA,
  onDuplicate: (dup) => { void rememberDuplicate(dup.jobId, dup.url); },
  onJob: () => { broadcastPopups(); },
});

// --- popup port (FR-43, FR-44) ---

function popupState(rec) {
  return {
    engineStatus: client.status,
    engineVersion: client.engineVersion,
    candidates: rec.tabId != null ? mediaStore.list(rec.tabId) : [],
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
  client.acquire('popup-download');
  try {
    const cookieList = await cookiesFor(url);
    const req = buildMediaDownloadRecord({ url, pageUrl, userAgent: UA, cookieList });
    if (!req) {
      fail({ code: 'E_INVALID_PARAM', message: 'invalid parameter' });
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
  await ensureEngineReady();
  void sendPopupState(rec);
}

// --- event wiring ---

api.runtime.onInstalled.addListener(() => {
  createMenus();
  void syncMenus(client.status);
});
api.runtime.onStartup.addListener(() => {
  createMenus();
});

api.downloads.onCreated.addListener((item) => {
  client.acquire('takeover');
  void takeover.handleCreated(item).finally(() => client.release('takeover'));
});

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
