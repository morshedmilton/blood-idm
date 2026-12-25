import test from 'node:test';
import assert from 'node:assert/strict';
import { createTakeover, TAKEOVER_TIMEOUT_MS } from '../src/core/takeover.js';

function makeDownloads() {
  const calls = [];
  return {
    calls,
    pause: async (id) => { calls.push(['pause', id]); },
    resume: async (id) => { calls.push(['resume', id]); },
    cancel: async (id) => { calls.push(['cancel', id]); },
  };
}

function build(overrides = {}) {
  const downloads = makeDownloads();
  const calls = [];
  const duplicates = [];
  const jobs = [];
  const cookies = {
    getAll: async (url) => {
      calls.push(['cookies', url]);
      return overrides.cookieList || [
        { name: 'sid', value: 'abc', domain: 'example.com' },
        { name: 'foreign', value: 'zzz', domain: 'other.example' },
      ];
    },
  };
  const nmh = {
    call: async (method, params, timeoutMs) => {
      calls.push(['nmh', method, params, timeoutMs]);
      if (overrides.call) return overrides.call(method, params, timeoutMs);
      return { ok: true, result: { jobId: '1' } };
    },
  };
  const ensureEngine = overrides.ensureEngine || (async () => 'ready');
  const takeover = createTakeover({
    downloads,
    cookies,
    nmh,
    ensureEngine,
    userAgent: 'TestUA/1.0',
    onDuplicate: (d) => duplicates.push(d),
    onJob: (j) => jobs.push(j),
  });
  return { takeover, downloads, calls, duplicates, jobs };
}

const item = {
  id: 7,
  url: 'https://example.com/file.zip?x=1#frag',
  referrer: 'https://example.com/page#top',
  filename: 'C:\\Users\\me\\Downloads\\file.zip',
};

test('FR-41 AC1: pause -> collect -> download.add -> cancel on jobId', async () => {
  const ctx = build();
  const result = await ctx.takeover.handleCreated(item);
  assert.deepEqual(result, { action: 'cancelled', jobId: '1' });
  assert.deepEqual(ctx.downloads.calls, [['pause', 7], ['cancel', 7]]);
  assert.deepEqual(ctx.calls.map((c) => c[0]), ['cookies', 'nmh']);
  assert.equal(ctx.calls[0][1], 'https://example.com/file.zip?x=1');
  const [, method, params, timeout] = ctx.calls[1];
  assert.equal(method, 'download.add');
  assert.equal(timeout, TAKEOVER_TIMEOUT_MS);
  assert.deepEqual(params, {
    url: 'https://example.com/file.zip?x=1',
    referer: 'https://example.com/page',
    filename: 'file.zip',
    cookies: [{ name: 'sid', value: 'abc' }],
    headers: { 'User-Agent': 'TestUA/1.0' },
    start: true,
  });
  assert.deepEqual(ctx.jobs, [{ jobId: '1', url: 'https://example.com/file.zip?x=1' }]);
  assert.equal(ctx.duplicates.length, 0);
});

test('FR-41 AC4: E_DUPLICATE cancels the browser download and surfaces the existing job id', async () => {
  const ctx = build({ call: async () => ({ ok: false, error: { code: 'E_DUPLICATE', message: 'dup', data: { jobId: '42' } } }) });
  const result = await ctx.takeover.handleCreated(item);
  assert.deepEqual(result, { action: 'cancelled-duplicate', jobId: '42' });
  assert.deepEqual(ctx.downloads.calls, [['pause', 7], ['cancel', 7]]);
  assert.deepEqual(ctx.duplicates, [{ jobId: '42', url: 'https://example.com/file.zip?x=1' }]);
  assert.equal(ctx.jobs.length, 0);
});

test('FR-41 AC2: engine unavailable before pause means no interference at all', async () => {
  const ctx = build({ ensureEngine: async () => 'unavailable' });
  const result = await ctx.takeover.handleCreated(item);
  assert.equal(result.action, 'ignored');
  assert.equal(result.reason, 'engine-unavailable');
  assert.deepEqual(ctx.downloads.calls, []);
  assert.deepEqual(ctx.calls, []);
});

test('FR-41 AC2: engine dies mid-hand-off (or 3 s timeout) resumes the browser download', async () => {
  for (const response of [
    { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unavailable' } },
    { ok: false, error: { code: 'E_TIMEOUT', message: 'engine did not answer in time' } },
    { ok: false, error: { code: 'E_INVALID_PARAM', message: 'invalid parameter', data: { field: 'url' } } },
  ]) {
    const ctx = build({ call: async () => response });
    const result = await ctx.takeover.handleCreated(item);
    assert.equal(result.action, 'resumed');
    assert.equal(result.reason, 'error');
    assert.deepEqual(result.error, response.error);
    assert.deepEqual(ctx.downloads.calls, [['pause', 7], ['resume', 7]]);
    assert.equal(ctx.jobs.length, 0);
    assert.equal(ctx.duplicates.length, 0);
  }
  const throwing = build({ call: async () => { throw new Error('port closed'); } });
  const res = await throwing.takeover.handleCreated(item);
  assert.equal(res.action, 'resumed');
  assert.deepEqual(throwing.downloads.calls, [['pause', 7], ['resume', 7]]);
});

test('FR-41 AC3: blob:, data:, file:, localhost and private-host downloads are ignored without pause', async () => {
  for (const url of [
    'blob:https://example.com/uuid',
    'data:text/plain,hello',
    'file:///C:/x.zip',
    'http://127.0.0.1:8000/f',
    'http://localhost/f',
    'http://192.168.1.10/x.zip',
    'http://[::1]/f',
    'ftp://example.com/f',
  ]) {
    const ctx = build();
    const result = await ctx.takeover.handleCreated({ id: 9, url, filename: 'x' });
    assert.equal(result.action, 'ignored', url);
    assert.equal(result.reason, 'guard', url);
    assert.deepEqual(ctx.downloads.calls, [], url);
    assert.deepEqual(ctx.calls, [], url);
  }
});

test('a concurrent duplicate onCreated for the same download id is ignored while in flight', async () => {
  let resolveCall;
  const slow = new Promise((resolve) => { resolveCall = resolve; });
  const ctx = build({ call: async () => slow });
  const first = ctx.takeover.handleCreated(item);
  for (let i = 0; i < 6; i += 1) await Promise.resolve();
  const second = await ctx.takeover.handleCreated(item);
  assert.equal(second.action, 'ignored');
  assert.equal(second.reason, 'inflight');
  resolveCall({ ok: true, result: { jobId: '3' } });
  const firstResult = await first;
  assert.deepEqual(firstResult, { action: 'cancelled', jobId: '3' });
});

test('pause failure aborts cleanly without calling the engine', async () => {
  const downloads = makeDownloads();
  downloads.pause = async (id) => {
    downloads.calls.push(['pause', id]);
    throw new Error('download already finished');
  };
  const calls = [];
  const takeover = createTakeover({
    downloads,
    cookies: { getAll: async () => [] },
    nmh: { call: async () => { calls.push('nmh'); return { ok: true, result: { jobId: '1' } }; } },
    ensureEngine: async () => 'ready',
    userAgent: 'UA',
  });
  const result = await takeover.handleCreated(item);
  assert.equal(result.action, 'ignored');
  assert.equal(result.reason, 'pause-failed');
  assert.deepEqual(calls, []);
  assert.deepEqual(downloads.calls, [['pause', 7]]);
});

test('referer comes from the item and is omitted when absent', async () => {
  const ctx = build();
  await ctx.takeover.handleCreated({ id: 1, url: 'https://example.com/a.zip' });
  const params = ctx.calls.find((c) => c[0] === 'nmh')[2];
  assert.equal(params.referer, undefined);
  assert.equal(params.filename, undefined);
  assert.equal(params.start, true);
});
