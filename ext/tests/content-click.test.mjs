import test from 'node:test';
import assert from 'node:assert/strict';

const listeners = {};
const sent = [];
let storageListeners = [];
let stored = { enabled: true, excludedSites: [] };

class FakeElement {}
globalThis.Element = FakeElement;
globalThis.chrome = {
  runtime: {
    id: 'blood-ext-test',
    sendMessage: (m) => { sent.push(m); return Promise.resolve({ ok: true }); },
    onMessage: { addListener: () => {} },
  },
  storage: {
    local: { get: async () => ({ bloodSettings: stored }) },
    onChanged: { addListener: (fn) => storageListeners.push(fn) },
  },
};
globalThis.document = {
  title: 'Fixture',
  baseURI: 'https://example.com/page.html',
  documentElement: {},
  querySelectorAll: () => [],
  addEventListener: (type, fn) => { (listeners[type] = listeners[type] || []).push(fn); },
};
globalThis.MutationObserver = class { observe() {} };

await import('../src/content/content.js');
await new Promise((r) => setTimeout(r, 5));
const click = listeners.click[0];

function makeEvent(attrs) {
  const el = new FakeElement();
  const anchor = {
    href: attrs.href,
    textContent: attrs.text || 'file',
    getAttribute: (n) => (n === 'download' ? (attrs.download === undefined ? null : attrs.download) : null),
    closest: () => anchor,
  };
  el.closest = () => anchor;
  const ev = {
    defaultPrevented: false, button: 0, metaKey: false, ctrlKey: false, shiftKey: false, altKey: false,
    target: el,
    preventDefault() { this.defaultPrevented = true; },
    stopPropagation() {},
    stopImmediatePropagation() {},
  };
  return ev;
}

function setSettings(s) {
  stored = s;
  for (const fn of storageListeners) fn({ bloodSettings: { newValue: s } }, 'local');
}

test('click net intercepts direct file links and sends takeoverClick with pageUrl', () => {
  setSettings({ enabled: true, excludedSites: [] });
  sent.length = 0;
  const ev = makeEvent({ href: 'https://files.example.com/setup.zip' });
  click(ev);
  assert.equal(ev.defaultPrevented, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'ext.takeoverClick');
  assert.equal(sent[0].url, 'https://files.example.com/setup.zip');
  assert.equal(sent[0].pageUrl, 'https://example.com/page.html');
});

test('click net leaves normal page navigation, modified clicks and non-http links untouched', () => {
  setSettings({ enabled: true, excludedSites: [] });
  sent.length = 0;
  let ev = makeEvent({ href: 'https://example.com/article.html' });
  click(ev);
  assert.equal(ev.defaultPrevented, false);
  ev = makeEvent({ href: 'https://example.com/setup.zip' });
  ev.ctrlKey = true;
  click(ev);
  assert.equal(ev.defaultPrevented, false);
  ev = makeEvent({ href: 'https://example.com/setup.zip' });
  ev.button = 1;
  click(ev);
  assert.equal(ev.defaultPrevented, false);
  ev = makeEvent({ href: 'ftp://example.com/setup.zip' });
  click(ev);
  assert.equal(ev.defaultPrevented, false);
  assert.equal(sent.length, 0);
});

test('click net honors download attribute, toggle OFF and site exclusion', () => {
  setSettings({ enabled: true, excludedSites: [] });
  sent.length = 0;
  let ev = makeEvent({ href: 'https://example.com/download?id=42', download: 'file.bin' });
  click(ev);
  assert.equal(ev.defaultPrevented, true);
  assert.equal(sent.length, 1);

  setSettings({ enabled: false, excludedSites: [] });
  sent.length = 0;
  ev = makeEvent({ href: 'https://example.com/a.zip' });
  click(ev);
  assert.equal(ev.defaultPrevented, false);
  assert.equal(sent.length, 0);

  setSettings({ enabled: true, excludedSites: ['example.com'] });
  ev = makeEvent({ href: 'https://files.example.com/a.zip' });
  click(ev);
  assert.equal(ev.defaultPrevented, false);
  assert.equal(sent.length, 0);
});

test('click net skips loopback/private hosts as the background guard would', () => {
  setSettings({ enabled: true, excludedSites: [] });
  sent.length = 0;
  for (const href of ['http://127.0.0.1:8080/a.zip', 'http://localhost/a.zip', 'http://192.168.1.5/a.zip']) {
    const ev = makeEvent({ href });
    click(ev);
    assert.equal(ev.defaultPrevented, false, href);
  }
  assert.equal(sent.length, 0);
});
