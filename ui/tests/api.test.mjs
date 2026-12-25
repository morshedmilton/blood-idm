// API client tests with a mocked fetch (node:test, stdlib only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApiClient, readShellConfig, mapHttpError } from '../js/api.js';

const TOKEN = 'a'.repeat(64);

function reply(status, body) {
  return {
    ok: status >= 200 && status < 300,
    status,
    text: async () => (typeof body === 'string' ? body : JSON.stringify(body)),
  };
}

function mockFetch(handler) {
  const calls = [];
  const fetchImpl = async (url, init) => { calls.push({ url, init }); return handler(url, init, calls.length); };
  return { calls, fetchImpl };
}

test('success: same-origin POST /rpc with JSON content type, Bearer token, incrementing id', async () => {
  const { calls, fetchImpl } = mockFetch((url, init) => {
    const req = JSON.parse(init.body);
    return reply(200, { jsonrpc: '2.0', id: req.id, result: { ok: true, engine: '1.0.0' } });
  });
  const client = createApiClient({ fetchImpl, getConfig: () => ({ apiBase: 'http://127.0.0.1:5555/', token: TOKEN }) });

  const out = await client.call('ping', {});
  assert.deepEqual(out, { ok: true, result: { ok: true, engine: '1.0.0' } });
  assert.equal(calls[0].url, 'http://127.0.0.1:5555/rpc');
  assert.equal(calls[0].init.method, 'POST');
  assert.equal(calls[0].init.headers['Content-Type'], 'application/json');
  assert.equal(calls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  assert.equal(calls[0].init.credentials, 'same-origin');
  const body = JSON.parse(calls[0].init.body);
  assert.equal(body.jsonrpc, '2.0');
  assert.equal(body.method, 'ping');
  assert.deepEqual(body.params, {});
  assert.equal(body.id, 1);
  assert.equal(JSON.stringify(out).includes(TOKEN), false);

  await client.call('job.list', {});
  assert.equal(JSON.parse(calls[1].init.body).id, 2);
});

test('same-origin default: empty apiBase sends POST /rpc', async () => {
  const { calls, fetchImpl } = mockFetch(() => reply(200, { jsonrpc: '2.0', id: 1, result: {} }));
  const client = createApiClient({ fetchImpl, getConfig: () => ({ token: TOKEN }) });
  const out = await client.call('ping', {});
  assert.equal(out.ok, true);
  assert.equal(calls[0].url, '/rpc');
});

test('missing token → E_UNAUTHORIZED and no fetch', async () => {
  const { calls, fetchImpl } = mockFetch(() => reply(200, {}));
  const client = createApiClient({ fetchImpl, getConfig: () => ({ apiBase: '' }) });
  const out = await client.call('ping', {});
  assert.equal(out.ok, false);
  assert.equal(out.error.code, 'E_UNAUTHORIZED');
  assert.equal(calls.length, 0);
});

test('HTTP status mapping: 401 / 403 / 413 / other', async () => {
  assert.equal(mapHttpError(401).code, 'E_UNAUTHORIZED');
  assert.equal(mapHttpError(403).code, 'E_FORBIDDEN');
  assert.equal(mapHttpError(413).code, 'E_TOO_LARGE');
  assert.equal(mapHttpError(500).code, 'E_ENGINE_UNAVAILABLE');
  assert.match(mapHttpError(500).message, /500/);

  for (const [status, code] of [[401, 'E_UNAUTHORIZED'], [403, 'E_FORBIDDEN'], [413, 'E_TOO_LARGE'], [502, 'E_ENGINE_UNAVAILABLE']]) {
    const { fetchImpl } = mockFetch(() => reply(status, ''));
    const client = createApiClient({ fetchImpl, getConfig: () => ({ token: TOKEN }) });
    const out = await client.call('job.list', {});
    assert.equal(out.ok, false);
    assert.equal(out.error.code, code);
    assert.equal(out.status, status);
  }
});

test('network failure → E_ENGINE_UNAVAILABLE / engine unreachable', async () => {
  const fetchImpl = async () => { throw new Error('ECONNREFUSED'); };
  const client = createApiClient({ fetchImpl, getConfig: () => ({ token: TOKEN }) });
  const out = await client.call('job.list', {});
  assert.equal(out.ok, false);
  assert.equal(out.error.code, 'E_ENGINE_UNAVAILABLE');
  assert.equal(out.error.message, 'engine unreachable');
});

test('timeout aborts the request and reports E_ENGINE_UNAVAILABLE', async () => {
  let seenSignal = null;
  const fetchImpl = (url, init) => { seenSignal = init.signal; return new Promise(() => {}); };
  const client = createApiClient({ fetchImpl, getConfig: () => ({ token: TOKEN }) });
  const out = await client.call('job.list', {}, { timeout: 15 });
  assert.equal(out.ok, false);
  assert.equal(out.error.code, 'E_ENGINE_UNAVAILABLE');
  assert.match(out.error.message, /did not respond in time/);
  assert.ok(seenSignal && seenSignal.aborted === true);
});

test('invalid JSON response → E_INTERNAL', async () => {
  const { fetchImpl } = mockFetch(() => reply(200, 'not-json{'));
  const client = createApiClient({ fetchImpl, getConfig: () => ({ token: TOKEN }) });
  const out = await client.call('ping', {});
  assert.equal(out.ok, false);
  assert.equal(out.error.code, 'E_INTERNAL');
  assert.equal(out.error.message, 'invalid engine response');
});

test('JSON-RPC error envelope: data.code, verbatim message and data fields', async () => {
  const { fetchImpl } = mockFetch(() => reply(200, {
    jsonrpc: '2.0', id: 1,
    error: { code: -32000, message: 'action not valid in this state', data: { code: 'E_STATE', state: 'complete' } },
  }));
  const client = createApiClient({ fetchImpl, getConfig: () => ({ token: TOKEN }) });
  const out = await client.call('job.pause', { jobId: '1' });
  assert.equal(out.ok, false);
  assert.deepEqual(out.error, { code: 'E_STATE', message: 'action not valid in this state', data: { code: 'E_STATE', state: 'complete' } });

  const { fetchImpl: f2 } = mockFetch(() => reply(200, { jsonrpc: '2.0', id: 1, error: { code: -32000, message: 'weird' } }));
  const c2 = createApiClient({ fetchImpl: f2, getConfig: () => ({ token: TOKEN }) });
  const out2 = await c2.call('x', {});
  assert.equal(out2.error.code, 'E_INTERNAL');
  assert.equal(out2.error.message, 'weird');
});

test('undefined result becomes an empty object', async () => {
  const { fetchImpl } = mockFetch(() => reply(200, { jsonrpc: '2.0', id: 1 }));
  const client = createApiClient({ fetchImpl, getConfig: () => ({ token: TOKEN }) });
  const out = await client.call('queue.list', {});
  assert.deepEqual(out, { ok: true, result: {} });
});

test('readShellConfig: reads bloodShell config/getConfig, trims apiBase, tolerates missing shell', () => {
  const c1 = readShellConfig({ bloodShell: { config: { apiBase: 'http://127.0.0.1:9/', token: 't' } } });
  assert.equal(c1.apiBase, 'http://127.0.0.1:9');
  assert.equal(c1.token, 't');
  assert.ok(c1.shell);

  const c2 = readShellConfig({ bloodShell: { config: { apiBase: 'x', token: 'old' }, getConfig: () => ({ apiBase: '', token: 'new' }) } });
  assert.equal(c2.token, 'new');

  const c3 = readShellConfig({ BLOOD_CONFIG: { token: 'x' } });
  assert.equal(c3.token, '');

  const c4 = readShellConfig({});
  assert.deepEqual(c4, { apiBase: '', token: '', shell: null });
});
