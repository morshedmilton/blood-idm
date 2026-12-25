import test from 'node:test';
import assert from 'node:assert/strict';
import { backoffMs, createNmhClient, HELLO_TIMEOUT_MS, IDLE_CLOSE_MS, PING_TIMEOUT_MS } from '../src/nmh-client.js';
import { validateEnvelope } from '../src/core/protocol.js';

const flush = () => new Promise((resolve) => setImmediate(resolve));
async function settle(rounds = 5) {
  for (let i = 0; i < rounds; i += 1) await flush();
}

function makeTimers() {
  let now = 0;
  let seq = 0;
  const queue = new Map();
  return {
    setTimer(fn, ms) {
      seq += 1;
      queue.set(seq, { fn, at: now + ms });
      return seq;
    },
    clearTimer(id) {
      queue.delete(id);
    },
    advance(ms) {
      const target = now + ms;
      for (;;) {
        let key = null;
        let at = Infinity;
        for (const [k, v] of queue) {
          if (v.at <= target && v.at < at) { at = v.at; key = k; }
        }
        if (key === null) break;
        const v = queue.get(key);
        queue.delete(key);
        now = Math.max(now, v.at);
        v.fn();
      }
      now = target;
    },
    pending() { return queue.size; },
  };
}

function makePort() {
  const msgL = [];
  const disL = [];
  const posted = [];
  let disconnectCount = 0;
  return {
    posted,
    get disconnected() { return disconnectCount; },
    onMessage: { addListener: (fn) => msgL.push(fn) },
    onDisconnect: { addListener: (fn) => disL.push(fn) },
    postMessage: (m) => { posted.push(m); },
    disconnect: () => { disconnectCount += 1; disL.forEach((fn) => fn()); },
    deliver: (m) => { msgL.forEach((fn) => fn(m)); },
    drop: () => { disL.forEach((fn) => fn()); },
  };
}

function harness({ clientName = 'blood-ext-chrome' } = {}) {
  const ports = [];
  const connectCalls = [];
  const timers = makeTimers();
  const client = createNmhClient({
    connectNative: (name) => {
      connectCalls.push(name);
      const p = makePort();
      ports.push(p);
      return p;
    },
    clientName,
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });
  return { client, ports, connectCalls, timers, port: () => ports[ports.length - 1] };
}

function helloResponse(id, status = 'ready', version = '1.0.0') {
  return {
    v: 1,
    id,
    type: 'response',
    ok: true,
    result: { protocol: 1, host: { name: 'blood-nmh', version: '1.0.0' }, engine: { status, version: status === 'ready' ? version : null } },
  };
}

test('hello is sent first on a new port; requests correlate by id and follow §4 shapes', async () => {
  const h = harness({ clientName: 'blood-ext-firefox' });
  h.client.acquire('takeover');
  assert.equal(h.connectCalls.length, 1);
  assert.equal(h.connectCalls[0], 'com.bloodidm.nmh');
  const pending = h.client.call('download.add', { url: 'https://example.com/a.zip' }, 3000);
  await settle();
  const port = h.port();
  assert.equal(port.posted.length, 1);
  const hello = port.posted[0];
  assert.equal(validateEnvelope(hello).ok, true);
  assert.equal(hello.v, 1);
  assert.equal(hello.type, 'request');
  assert.equal(hello.method, 'hello');
  assert.deepEqual(hello.params, { client: { name: 'blood-ext-firefox', version: '1.0.0' } });
  port.deliver(helloResponse(hello.id));
  await settle();
  assert.equal(h.client.status, 'ready');
  assert.equal(h.client.engineVersion, '1.0.0');
  assert.equal(h.client.helloDone, true);
  assert.equal(port.posted.length, 2);
  const req = port.posted[1];
  assert.equal(req.method, 'download.add');
  assert.equal(req.params.url, 'https://example.com/a.zip');
  assert.notEqual(req.id, hello.id);
  port.deliver({ v: 1, id: req.id, type: 'response', ok: false, error: { code: 'E_DUPLICATE', message: 'dup', data: { jobId: '7' } } });
  const resp = await pending;
  assert.deepEqual(resp, { ok: false, error: { code: 'E_DUPLICATE', message: 'dup', data: { jobId: '7' } } });
});

test('hello with an unavailable engine still completes; later calls relay the error and mark unavailable', async () => {
  const h = harness();
  h.client.acquire('popup');
  const st = h.client.ensureHello();
  await settle();
  assert.equal(h.client.status, 'unknown');
  const port = h.port();
  port.deliver(helloResponse(port.posted[0].id, 'unavailable'));
  await settle();
  assert.equal(await st, 'unavailable');
  assert.equal(h.client.status, 'unavailable');
  assert.equal(h.client.helloDone, true);
  const pending = h.client.call('download.add', { url: 'https://example.com/a' }, 3000);
  await settle();
  assert.equal(port.posted[1].method, 'download.add');
  port.deliver({ v: 1, id: port.posted[1].id, type: 'response', ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unavailable' } });
  const resp = await pending;
  assert.equal(resp.ok, false);
  assert.equal(resp.error.code, 'E_ENGINE_UNAVAILABLE');
  assert.equal(h.client.status, 'unavailable');
});

test('request timeouts resolve with E_TIMEOUT and hello timeouts return unavailable', async () => {
  const h = harness();
  h.client.acquire('menu');
  const helloP = h.client.ensureHello();
  await settle();
  h.timers.advance(HELLO_TIMEOUT_MS);
  await settle();
  assert.equal(await helloP, 'unavailable');
  assert.equal(h.client.status, 'unavailable');
  // A fresh attempt succeeds, then a call that never answers times out.
  const hello2 = h.client.ensureHello();
  await settle();
  const port = h.port();
  const lastHello = port.posted[port.posted.length - 1];
  port.deliver(helloResponse(lastHello.id));
  await settle();
  assert.equal(await hello2, 'ready');
  const pending = h.client.call('job.status', { jobId: '1' }, 4000);
  await settle();
  const req = port.posted[port.posted.length - 1];
  assert.equal(req.method, 'job.status');
  h.timers.advance(3999);
  await settle();
  h.timers.advance(1);
  const resp = await pending;
  assert.equal(resp.ok, false);
  assert.equal(resp.error.code, 'E_TIMEOUT');
});

test('malformed response envelopes are ignored (hello times out)', async () => {
  const h = harness();
  h.client.acquire('popup');
  const helloP = h.client.ensureHello();
  await settle();
  const port = h.port();
  const id = port.posted[0].id;
  port.deliver({ v: 2, id, type: 'response', ok: true, result: {} });
  port.deliver({ v: 1, id, type: 'response', ok: true });
  port.deliver('not an object');
  await settle();
  h.timers.advance(HELLO_TIMEOUT_MS);
  await settle();
  assert.equal(await helloP, 'unavailable');
  assert.equal(h.client.status, 'unavailable');
});

test('disconnect rejects pending requests and reconnects with growing backoff while a feature is active', async () => {
  const h = harness();
  h.client.acquire('popup');
  const helloP = h.client.ensureHello();
  await settle();
  let port = h.port();
  port.deliver(helloResponse(port.posted[0].id));
  await settle();
  assert.equal(await helloP, 'ready');
  const pending = h.client.call('download.add', { url: 'https://example.com/a' }, 5000);
  await settle();
  assert.equal(port.posted[1].method, 'download.add');
  port.drop();
  await settle();
  const rejected = await pending;
  assert.equal(rejected.ok, false);
  assert.equal(rejected.error.code, 'E_ENGINE_UNAVAILABLE');
  assert.equal(h.client.status, 'unavailable');
  // first reconnect is scheduled after 500 ms
  h.timers.advance(499);
  await settle();
  assert.equal(h.ports.length, 1);
  h.timers.advance(1);
  await settle();
  assert.equal(h.ports.length, 2);
  port = h.port();
  assert.equal(port.posted[0].method, 'hello');
  // drop before hello completes: next reconnect backs off to 1000 ms
  port.drop();
  await settle();
  h.timers.advance(999);
  await settle();
  assert.equal(h.ports.length, 2);
  h.timers.advance(1);
  await settle();
  assert.equal(h.ports.length, 3);
  port = h.port();
  port.deliver(helloResponse(port.posted[0].id));
  await settle();
  assert.equal(h.client.status, 'ready');
  // a successful hello resets the backoff
  assert.equal(backoffMs(0), 500);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 6, 40].map(backoffMs), [500, 1000, 2000, 4000, 8000, 10000, 10000, 10000]);
});

test('the port closes after the idle delay once no feature needs it; acquire cancels the close', async () => {
  const h = harness();
  h.client.acquire('popup');
  const helloP = h.client.ensureHello();
  await settle();
  const port = h.port();
  port.deliver(helloResponse(port.posted[0].id));
  await settle();
  assert.equal(await helloP, 'ready');
  h.client.release('popup');
  h.timers.advance(IDLE_CLOSE_MS - 1);
  await settle();
  assert.equal(port.disconnected, 0);
  h.client.acquire('takeover');
  h.timers.advance(5);
  await settle();
  assert.equal(port.disconnected, 0);
  assert.equal(h.ports.length, 1);
  h.client.release('takeover');
  h.timers.advance(IDLE_CLOSE_MS);
  await settle();
  assert.equal(port.disconnected, 1);
  assert.equal(h.client.status, 'unavailable');
});

test('ping reports engine readiness and updates status', async () => {
  const h = harness();
  h.client.acquire('popup');
  const helloP = h.client.ensureHello();
  await settle();
  const port = h.port();
  port.deliver(helloResponse(port.posted[0].id));
  await settle();
  await helloP;
  const p1 = h.client.ping();
  await settle();
  const req1 = port.posted[port.posted.length - 1];
  assert.equal(req1.method, 'ping');
  port.deliver({ v: 1, id: req1.id, type: 'response', ok: true, result: { engine: 'unavailable' } });
  await p1;
  assert.equal(h.client.status, 'unavailable');
  const p2 = h.client.ping();
  await settle();
  const req2 = port.posted[port.posted.length - 1];
  port.deliver({ v: 1, id: req2.id, type: 'response', ok: true, result: { engine: 'ready' } });
  await p2;
  assert.equal(h.client.status, 'ready');
  h.timers.advance(PING_TIMEOUT_MS);
  await settle();
});

test('a missing host (connectNative throws) is handled as unavailable and retried with backoff', async () => {
  let attempts = 0;
  const timers = makeTimers();
  const client = createNmhClient({
    connectNative: () => {
      attempts += 1;
      throw new Error('no native host');
    },
    setTimer: timers.setTimer,
    clearTimer: timers.clearTimer,
  });
  client.acquire('popup');
  assert.ok(attempts >= 1);
  const st = await client.ensureHello();
  await settle();
  assert.equal(st, 'unavailable');
  assert.equal(client.status, 'unavailable');
  const resp = await client.call('download.add', { url: 'https://example.com/a' }, 3000);
  assert.equal(resp.ok, false);
  assert.equal(resp.error.code, 'E_ENGINE_UNAVAILABLE');
  const before = attempts;
  timers.advance(500);
  await settle();
  assert.ok(attempts > before, `expected a reconnect attempt, had ${attempts} before`);
  client.close();
});
