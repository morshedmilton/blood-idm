import test from 'node:test';
import assert from 'node:assert/strict';

function makeEvent() {
  const fns = [];
  return { addListener: (fn) => fns.push(fn), fns };
}

test('background wires its listeners and keeps the native port lazy (FR-44)', async () => {
  const runtimeEvents = { onInstalled: makeEvent(), onStartup: makeEvent(), onMessage: makeEvent(), onConnect: makeEvent() };
  const downloadsEvents = { onCreated: makeEvent() };
  const contextEvents = { onClicked: makeEvent(), removeAll: (cb) => { if (cb) cb(); }, create: () => {}, update: () => {} };
  const tabsEvents = { onUpdated: makeEvent(), onRemoved: makeEvent() };
  const webRequestEvents = { onHeadersReceived: makeEvent() };
  const connectNativeCalls = [];
  globalThis.chrome = {
    runtime: {
      ...runtimeEvents,
      id: 'blood-ext-test',
      getURL: (p) => `chrome-extension://blood-ext-test/${p}`,
      connectNative: (name) => {
        connectNativeCalls.push(name);
        throw new Error('port must stay closed until a feature needs it');
      },
    },
    downloads: { ...downloadsEvents, pause: async () => {}, resume: async () => {}, cancel: async () => {} },
    contextMenus: contextEvents,
    tabs: { ...tabsEvents, query: async () => [], sendMessage: async () => ({}), create: async () => {}, get: async () => null },
    webRequest: webRequestEvents,
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
    storage: { session: { get: async () => ({}), set: async () => {} } },
    cookies: { getAll: async () => [] },
  };
  try {
    await import('../src/background.js');
    assert.equal(connectNativeCalls.length, 0, 'no native port on module load');
    assert.equal(runtimeEvents.onInstalled.fns.length, 1);
    assert.equal(runtimeEvents.onStartup.fns.length, 1);
    assert.equal(runtimeEvents.onMessage.fns.length, 1);
    assert.equal(runtimeEvents.onConnect.fns.length, 1);
    assert.equal(downloadsEvents.onCreated.fns.length, 1);
    assert.equal(contextEvents.onClicked.fns.length, 1);
    assert.equal(tabsEvents.onUpdated.fns.length, 1);
    assert.equal(tabsEvents.onRemoved.fns.length, 1);
    assert.equal(webRequestEvents.onHeadersReceived.fns.length, 1);
    // The webRequest listener is observational: no blocking extraInfoSpec (FR-45 AC4).
    const onMessage = runtimeEvents.onMessage.fns[0];
    const call = (msg, sender) =>
      new Promise((resolve) => {
        const ret = onMessage(msg, sender, resolve);
        assert.equal(ret, true);
      });
    const tabSender = { id: 'blood-ext-test', tab: { id: 1, url: 'https://example.com/page' } };
    const pageSender = { id: 'blood-ext-test' };
    // FR-45 AC1: unknown types, bad schemas and foreign senders are rejected before any engine call.
    assert.deepEqual(await call({ type: 'ext.unknown' }, tabSender), { ok: false, error: 'E_UNKNOWN_TYPE' });
    assert.deepEqual(await call({ type: 'ext.mediaCandidates', candidates: 'bad' }, tabSender), { ok: false, error: 'E_BAD_SCHEMA' });
    assert.deepEqual(await call({ type: 'ext.mediaCandidates', candidates: [] }, { id: 'someone-else', tab: { id: 1 } }), { ok: false, error: 'E_FORBIDDEN' });
    assert.deepEqual(await call({ type: 'ext.batchSend', pageUrl: 'file:///C:/x', items: [] }, pageSender), { ok: false, error: 'E_BAD_SCHEMA' });
    assert.deepEqual(await call({ type: 'ext.mediaCandidates', candidates: [] }, pageSender), { ok: false, error: 'E_UNKNOWN_TYPE' });
    assert.equal(connectNativeCalls.length, 0);
  } finally {
    delete globalThis.chrome;
  }
});

test('content script only answers its fixed message types and has no connectNative access (FR-45 AC1)', async () => {
  const listeners = [];
  const sent = [];
  const runtime = {
    id: 'blood-ext-test',
    sendMessage: (m) => {
      sent.push(m);
      return Promise.resolve();
    },
    onMessage: { addListener: (fn) => listeners.push(fn) },
  };
  const orig = {
    chrome: globalThis.chrome,
    browser: globalThis.browser,
    document: globalThis.document,
    MutationObserver: globalThis.MutationObserver,
    setTimeout: globalThis.setTimeout,
    Element: globalThis.Element,
  };
  const links = [
    {
      tagName: 'A',
      href: 'https://example.com/a.zip',
      textContent: 'A file',
      getAttribute: (n) => (n === 'href' ? '/a.zip' : n === 'download' ? 'renamed.zip' : null),
      closest: () => null,
      querySelectorAll: () => [],
    },
    {
      tagName: 'A',
      href: 'javascript:alert(1)',
      textContent: 'Bad',
      getAttribute: (n) => (n === 'href' ? 'javascript:alert(1)' : null),
      closest: () => null,
      querySelectorAll: () => [],
    },
  ];
  globalThis.browser = undefined;
  globalThis.chrome = { runtime };
  globalThis.Element = class {};
  globalThis.document = {
    title: 'Fixture',
    baseURI: 'https://example.com/page',
    documentElement: {},
    querySelectorAll: (sel) => (sel.includes('a[href]') ? links : []),
    addEventListener: () => {},
  };
  globalThis.MutationObserver = class {
    observe() {}
  };
  globalThis.setTimeout = () => 0;
  try {
    await import('../src/content/content.js');
    assert.equal(listeners.length, 1);
    const onMessage = listeners[0];
    let called = null;
    const sendResponse = (v) => { called = v; };
    // Unknown type and foreign sender: ignored outright.
    assert.equal(onMessage({ type: 'ext.unknown' }, { id: 'blood-ext-test' }, sendResponse), undefined);
    assert.equal(called, null);
    assert.equal(onMessage({ type: 'ext.collectLinks' }, { id: 'another-extension' }, sendResponse), undefined);
    assert.equal(called, null);
    // Fixed schema types are answered.
    called = null;
    assert.equal(onMessage({ type: 'ext.collectLinks' }, { id: 'blood-ext-test' }, sendResponse), true);
    assert.deepEqual(called.links, [{ url: 'https://example.com/a.zip', name: 'renamed.zip' }]);
    called = null;
    assert.equal(onMessage({ type: 'ext.getContextSuggestion' }, { id: 'blood-ext-test' }, sendResponse), true);
    assert.deepEqual(called, {});
    assert.equal(sent.length, 0);
    assert.equal(typeof runtime.connectNative, 'undefined');
  } finally {
    globalThis.chrome = orig.chrome;
    globalThis.browser = orig.browser;
    globalThis.document = orig.document;
    globalThis.MutationObserver = orig.MutationObserver;
    globalThis.setTimeout = orig.setTimeout;
    globalThis.Element = orig.Element;
  }
});
