import test from 'node:test';
import assert from 'node:assert/strict';

function makeEvent() {
  const fns = [];
  return { addListener: (fn) => fns.push(fn), fns };
}

const state = {
  engineReady: false,
  engineStartSupported: false,
  storage: {},
  calls: { connectNative: 0, cancel: [], pause: [], resume: [], menuCreate: [], menuUpdate: [], nmh: [], download: [] },
  msgs: [],
};

function makePort() {
  const onMessage = makeEvent();
  const onDisconnect = makeEvent();
  return {
    onMessage,
    onDisconnect,
    postMessage(env) {
      const reply = (body) => onMessage.fns.forEach((fn) => fn({ v: 1, id: env.id, type: 'response', ...body }));
      if (env.method === 'hello') {
        reply({ ok: true, result: { protocol: 1, host: { name: 'blood-nmh', version: '0.3.0' }, engine: { status: state.engineReady ? 'ready' : 'unavailable', version: state.engineReady ? '0.3.0' : null } } });
      } else if (env.method === 'engine.start') {
        if (state.engineStartSupported) reply({ ok: true, result: { engine: state.engineReady ? 'ready' : 'unavailable' } });
        else reply({ ok: false, error: { code: 'E_UNKNOWN_METHOD', message: 'unknown method' } });
      } else if (env.method === 'ping') {
        reply({ ok: true, result: { engine: state.engineReady ? 'ready' : 'unavailable' } });
      } else {
        state.calls.nmh.push({ method: env.method, params: env.params });
        if (state.addError) reply({ ok: false, error: state.addError });
        else reply({ ok: true, result: { jobId: 'job-' + state.calls.nmh.length } });
      }
    },
    disconnect() {},
  };
}

const ev = {
  runtime: { onInstalled: makeEvent(), onStartup: makeEvent(), onMessage: makeEvent(), onConnect: makeEvent() },
  downloads: { onDeterminingFilename: makeEvent(), onCreated: makeEvent() },
  contextMenus: {
    onClicked: makeEvent(),
    removeAll: (cb) => { if (cb) cb(); },
    create: (item) => state.calls.menuCreate.push(item),
    update: (id, props) => state.calls.menuUpdate.push([id, props]),
  },
  tabs: { onUpdated: makeEvent(), onRemoved: makeEvent() },
  webRequest: { onSendHeaders: makeEvent(), onBeforeRedirect: makeEvent(), onHeadersReceived: makeEvent() },
  storage: { local: null, session: null, onChanged: makeEvent() },
};

function area() {
  return {
    get: async (key) => {
      if (typeof key === 'string') return key in state.storage ? { [key]: state.storage[key] } : {};
      return {};
    },
    set: async (obj) => { Object.assign(state.storage, obj); },
  };
}
ev.storage.local = area();
ev.storage.session = area();

globalThis.chrome = {
  runtime: {
    ...ev.runtime,
    id: 'blood-ext-test',
    getURL: (p) => 'chrome-extension://blood-ext-test/' + p,
    connectNative: () => { state.calls.connectNative += 1; return makePort(); },
  },
  downloads: {
    ...ev.downloads,
    cancel: async (id) => { state.calls.cancel.push(id); },
    pause: async (id) => { state.calls.pause.push(id); },
    resume: async (id) => { state.calls.resume.push(id); },
  },
  contextMenus: ev.contextMenus,
  tabs: {
    ...ev.tabs,
    query: async () => [{ id: 1, url: 'https://example.com/page', title: 'Example' }],
    sendMessage: async () => ({}),
    create: async () => {},
    get: async () => ({ id: 1, url: 'https://example.com/page', title: 'Example' }),
  },
  webRequest: ev.webRequest,
  action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
  storage: { local: ev.storage.local, session: ev.storage.session, onChanged: ev.storage.onChanged },
  cookies: { getAll: async () => [{ name: 'sid', value: 'abc', domain: 'example.com' }] },
};

const realSetInterval = globalThis.setInterval;
const realClearInterval = globalThis.clearInterval;
globalThis.setInterval = () => 1;
globalThis.clearInterval = () => {};

await import('../src/background.js');

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const onInstalled = ev.runtime.onInstalled.fns[0];
const onDetermining = ev.downloads.onDeterminingFilename.fns[0];
const onMessage = ev.runtime.onMessage.fns[0];
const onStorageChanged = ev.storage.onChanged.fns[0];
const onMenuClick = ev.contextMenus.onClicked.fns[0];
const send = (msg, sender) => new Promise((resolve) => { onMessage(msg, sender, resolve); });
const tabSender = { id: 'blood-ext-test', tab: { id: 1, url: 'https://example.com/page' } };

test.after(() => {
  globalThis.setInterval = realSetInterval;
  globalThis.clearInterval = realClearInterval;
  delete globalThis.chrome;
});

onInstalled();
await tick();

test('T1a/T1b wiring: top-level listeners registered synchronously on import', () => {
  assert.equal(ev.downloads.onDeterminingFilename.fns.length, 1);
  assert.equal(ev.downloads.onCreated.fns.length, 0, 'Chrome path must not double-listen onCreated');
  assert.equal(ev.contextMenus.onClicked.fns.length, 1);
  assert.equal(ev.webRequest.onSendHeaders.fns.length, 1);
  assert.equal(ev.webRequest.onBeforeRedirect.fns.length, 1);
  assert.equal(ev.webRequest.onHeadersReceived.fns.length, 1);
  assert.equal(ev.storage.onChanged.fns.length, 1);
  assert.equal(ev.runtime.onMessage.fns.length, 1);
  assert.equal(typeof onDetermining, 'function');
});

test('T1b menus are created always enabled with every context, never disabled later', () => {
  assert.equal(state.calls.menuCreate.length, 2);
  const single = state.calls.menuCreate.find((m) => m.id === 'blood-download');
  assert.ok(single);
  assert.equal(single.enabled, true);
  for (const ctx of ['link', 'image', 'video', 'audio', 'selection', 'page']) {
    assert.equal(single.contexts.includes(ctx), true, 'missing context ' + ctx);
  }
  for (const item of state.calls.menuCreate) assert.notEqual(item.enabled, false);
  assert.equal(state.calls.menuUpdate.length, 0, 'menus are never toggled disabled on engine status');
  assert.ok(state.calls.connectNative >= 1, 'keepalive opens the native port on browser start');
});

test('T1a click net hands off a file link, queues while engine is unavailable, no dead end', async () => {
  const res = await send({ type: 'ext.takeoverClick', url: 'https://example.com/a.zip', pageUrl: 'https://example.com/page', filename: '', linkText: 'a.zip' }, tabSender);
  assert.deepEqual(res, { ok: true, queued: true });
  assert.ok(Array.isArray(state.storage.pendingDownloads));
  assert.equal(state.storage.pendingDownloads.length, 1);
  assert.equal(state.storage.pendingDownloads[0].url, 'https://example.com/a.zip');
  assert.equal(state.storage.pendingDownloads[0].referer, 'https://example.com/page');
});

test('T1a toggle OFF: determining listener leaves browser downloads alone and click net is disabled', async () => {
  onStorageChanged({ bloodSettings: { newValue: { enabled: false, excludedSites: [] } } }, 'local');
  let suggested = false;
  onDetermining({ id: 50, url: 'https://example.com/a.zip' }, () => { suggested = true; });
  await tick();
  assert.equal(suggested, true);
  assert.equal(state.calls.cancel.includes(50), false);
  const res = await send({ type: 'ext.takeoverClick', url: 'https://example.com/a.zip' }, tabSender);
  assert.deepEqual(res, { ok: false, error: 'E_DISABLED' });
});

test('T1a site exclusion: excluded page and excluded target are left alone', async () => {
  onStorageChanged({ bloodSettings: { newValue: { enabled: true, excludedSites: ['example.com'] } } }, 'local');
  let suggested = false;
  onDetermining({ id: 51, url: 'https://cdn.other.com/a.zip', referrer: 'https://example.com/page' }, () => { suggested = true; });
  await tick();
  assert.equal(suggested, true);
  assert.equal(state.calls.cancel.includes(51), false);
  const res = await send({ type: 'ext.takeoverClick', url: 'https://cdn.other.com/a.zip', pageUrl: 'https://example.com/page' }, tabSender);
  assert.deepEqual(res, { ok: false, error: 'E_DISABLED' });
});

test('T1a enabled + engine ready: cancel browser download, download.add, flush queued request', async () => {
  onStorageChanged({ bloodSettings: { newValue: { enabled: true, excludedSites: [] } } }, 'local');
  state.engineReady = true;
  state.engineStartSupported = true;
  let suggested = false;
  onDetermining({ id: 77, url: 'https://example.com/file.zip', referrer: 'https://example.com/page', filename: 'file.zip' }, () => { suggested = true; });
  await tick(650);
  assert.equal(suggested, false, 'suggest is held so the browser download cannot win the race');
  assert.ok(state.calls.cancel.includes(77));
  assert.ok(state.calls.nmh.some((c) => c.method === 'download.add' && c.params.url === 'https://example.com/file.zip'));
  assert.ok(state.calls.nmh.some((c) => c.method === 'download.add' && c.params.url === 'https://example.com/a.zip'), 'queued request flushed when ready');
  assert.equal((state.storage.pendingDownloads || []).length, 0);
});

test('T1b menu click works with engine ready and page context falls back to the page URL', async () => {
  state.calls.nmh.length = 0;
  onMenuClick({ menuItemId: 'blood-download', linkUrl: 'https://example.com/menu.zip', pageUrl: 'https://example.com/page' }, { id: 1, url: 'https://example.com/page' });
  await tick(60);
  assert.ok(state.calls.nmh.some((c) => c.method === 'download.add' && c.params.url === 'https://example.com/menu.zip'));
  onMenuClick({ menuItemId: 'blood-download', pageUrl: 'https://example.com/page' }, { id: 1, url: 'https://example.com/page' });
  await tick(60);
  assert.ok(state.calls.nmh.some((c) => c.method === 'download.add' && c.params.url === 'https://example.com/page'));
});

test('T1b menu click when engine is down queues the download instead of silently failing', async () => {
  onStorageChanged({ bloodSettings: { newValue: { enabled: true, excludedSites: [] } } }, 'local');
  state.engineReady = false;
  state.engineStartSupported = false;
  state.calls.nmh.length = 0;
  onMenuClick({ menuItemId: 'blood-download', linkUrl: 'https://example.com/later.zip', pageUrl: 'https://example.com/page' }, { id: 1, url: 'https://example.com/page' });
  await tick(80);
  assert.equal(state.calls.nmh.filter((c) => c.method === 'download.add').length, 0);
  assert.ok(state.storage.pendingDownloads.some((r) => r.url === 'https://example.com/later.zip'));
});
