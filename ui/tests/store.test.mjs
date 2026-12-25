// Store read-model tests with a fake API and a manual clock (node:test, stdlib only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  mergeJobList, interpolateBytes, backoffDelay, createStore,
  POLL_MS, HIDDEN_POLL_MS, DETAIL_POLL_MS, OFFLINE_FAILS, BACKOFF_MS, SKELETON_DELAY_MS,
} from '../js/store.js';

const flush = async () => { for (let i = 0; i < 20; i += 1) await Promise.resolve(); };

function makeClock(start = 1000) {
  let now = start;
  let nextId = 1;
  const timers = new Map();
  return {
    now: () => now,
    setTimeout: (fn, ms) => { const id = nextId; nextId += 1; timers.set(id, { at: now + Math.max(0, ms || 0), fn }); return id; },
    clearTimeout: (id) => { timers.delete(id); },
    pending: () => timers.size,
    async advance(ms) {
      const target = now + ms;
      for (;;) {
        const due = [...timers.entries()].filter(([, t]) => t.at <= target).sort((a, b) => a[1].at - b[1].at)[0];
        if (!due) break;
        now = due[1].at;
        timers.delete(due[0]);
        due[1].fn();
        await flush();
      }
      now = target;
    },
  };
}

function makeApi() {
  const calls = [];
  const handlers = new Map();
  return {
    calls,
    on(method, fn) { handlers.set(method, fn); },
    async call(method, params, opts) {
      calls.push({ method, params, opts });
      const fn = handlers.get(method);
      if (!fn) return { ok: true, result: {} };
      return typeof fn === 'function' ? fn(params, calls.length) : fn;
    },
  };
}

const job = (over = {}) => ({
  id: 'a', state: 'downloading', url: 'https://example.com/a.zip', filename: 'a.zip',
  bytesTotal: 1000, bytesDone: 100, speedBps: 1000, error: null, ...over,
});

test('constants match ui-spec §1.4 / §4 / §8', () => {
  assert.equal(POLL_MS, 100);
  assert.equal(HIDDEN_POLL_MS, 1000);
  assert.equal(DETAIL_POLL_MS, 1000);
  assert.equal(OFFLINE_FAILS, 3);
  assert.equal(SKELETON_DELAY_MS, 150);
  assert.deepEqual(BACKOFF_MS, [1000, 2000, 4000, 8000, 10000]);
});

test('mergeJobList: changed / added / removed ids and metadata preservation', () => {
  const prev = new Map([
    ['a', { ...job({ id: 'a' }), _category: 'Archives', _queueName: 'Main' }],
    ['b', { ...job({ id: 'b', bytesDone: 0 }) }],
  ]);
  const incoming = [
    { ...job({ id: 'a', bytesDone: 500 }), _category: 'ShouldNotLeak' },
    { ...job({ id: 'c' }) },
  ];
  const merged = mergeJobList(prev, incoming, 5000);
  assert.deepEqual([...merged.changed], ['a', 'c']);
  assert.deepEqual([...merged.removed], ['b']);
  assert.equal(merged.jobs.get('a')._category, 'Archives');
  assert.equal(merged.jobs.get('a')._queueName, 'Main');
  assert.equal(merged.jobs.get('a')._at, 5000);
  assert.equal(merged.jobs.has('b'), false);

  const same = mergeJobList(merged.jobs, incoming, 6000);
  assert.equal(same.changed.size, 0);
  assert.equal(same.removed.size, 0);
});

test('interpolateBytes: display-only interpolation clamped to bytesTotal', () => {
  const j = job({ bytesDone: 100, speedBps: 200, bytesTotal: 1000, _at: 1000 });
  assert.equal(interpolateBytes(j, 1000), 100);
  assert.equal(interpolateBytes(j, 2000), 300);
  assert.equal(interpolateBytes(j, 10000), 1000); // clamped
  assert.equal(interpolateBytes({ ...j, state: 'paused' }, 5000), 100);
  const unknown = { ...j, bytesTotal: null };
  assert.equal(interpolateBytes(unknown, 2000), 300);
  assert.equal(interpolateBytes(null, 2000), 0);
});

test('backoffDelay: 1→10 s and clamps', () => {
  assert.equal(backoffDelay(0), 1000);
  assert.equal(backoffDelay(1), 2000);
  assert.equal(backoffDelay(2), 4000);
  assert.equal(backoffDelay(3), 8000);
  assert.equal(backoffDelay(4), 10000);
  assert.equal(backoffDelay(99), 10000);
  assert.equal(backoffDelay(-1), 1000);
});

test('polling: 10 Hz job.list, non-overlapping, dirty/removed deltas, speed samples at 1 Hz', async () => {
  const clock = makeClock();
  const api = makeApi();
  let jobs = [job({ id: 'a' }), job({ id: 'b', bytesDone: 0 })];
  api.on('job.list', () => ({ ok: true, result: { jobs } }));
  const store = createStore({ api, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, isHidden: () => false });
  const changes = [];
  store.on('change', (e) => changes.push(e.seq));

  store.start();
  assert.equal(store.loading, true);
  await flush();
  assert.equal(store.loading, false);
  assert.equal(api.calls.length, 1);
  assert.equal(api.calls[0].method, 'job.list');
  assert.equal(api.calls[0].opts.timeout, 1000);
  assert.deepEqual([...store.takeDirty().ids].sort(), ['a', 'b']);
  assert.equal(store.jobs.length, 2);

  jobs = [job({ id: 'a', bytesDone: 200 }), job({ id: 'b', bytesDone: 0 })];
  await clock.advance(POLL_MS);
  assert.equal(api.calls.length, 2);
  assert.deepEqual([...store.takeDirty().ids], ['a']);

  jobs = [job({ id: 'a', bytesDone: 300 })];
  await clock.advance(POLL_MS);
  const delta = store.takeDirty();
  assert.deepEqual(delta.removed, ['b']);
  assert.equal(store.jobs.length, 1);

  await clock.advance(900); // total 1000 ms since first sample
  assert.ok(api.calls.length >= 11);
  assert.ok(store.speedSamples.length >= 2);
  assert.equal(store.speedSamples[0], 2000); // two downloading jobs at 1000 B/s each
  store.stop();
});

test('hidden document drops polling to 1 Hz', async () => {
  const clock = makeClock();
  const api = makeApi();
  let hidden = false;
  api.on('job.list', () => ({ ok: true, result: { jobs: [] } }));
  const store = createStore({ api, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, isHidden: () => hidden });
  store.start();
  await flush();
  assert.equal(api.calls.length, 1);
  await clock.advance(100);
  assert.equal(api.calls.length, 2);
  hidden = true;
  await clock.advance(100); // fires the poll already scheduled at 10 Hz, then schedules at 1 Hz
  assert.equal(api.calls.length, 3);
  await clock.advance(500);
  assert.equal(api.calls.length, 3);
  await clock.advance(500);
  assert.equal(api.calls.length, 4);
  store.stop();
});

test('offline after 3 consecutive failed polls, backoff 1→2 s, reconnect on success', async () => {
  const clock = makeClock();
  const api = makeApi();
  let failing = true;
  api.on('job.list', () => (failing
    ? { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unreachable' } }
    : { ok: true, result: { jobs: [] } }));
  const store = createStore({ api, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, isHidden: () => false });
  const events = [];
  store.on('offline', (e) => events.push({ type: 'offline', ...e }));
  store.on('reconnect', () => events.push({ type: 'reconnect' }));

  store.start();
  await flush();
  assert.equal(store.fails, 1);
  assert.equal(store.offline, false);
  assert.equal(events.length, 0);

  await clock.advance(POLL_MS);
  assert.equal(store.fails, 2);
  assert.equal(store.offline, false);
  assert.equal(events.length, 0);

  await clock.advance(POLL_MS);
  assert.equal(store.fails, 3);
  assert.equal(store.offline, true);
  assert.equal(events.length, 1);
  assert.equal(events[0].delay, 1000);
  assert.equal(store.nextRetryDelay, 1000);

  await clock.advance(POLL_MS * 5); // backoff: no retry yet at 10 Hz
  assert.equal(store.fails, 3);

  await clock.advance(500); // 1000 ms after going offline: retry fires, fails again → delay 2000
  assert.equal(events.length, 2);
  assert.equal(events[1].delay, 2000);
  assert.equal(store.offline, true);

  failing = false;
  await clock.advance(2000);
  assert.equal(store.offline, false);
  assert.equal(store.fails, 0);
  assert.ok(events.some((e) => e.type === 'reconnect'));
  assert.equal(store.lastError, null);
  assert.notEqual(store.lastOkAt, null);
  store.stop();
});

test('manual retryNow polls immediately; HTTP 401 mapped result counts as a failed poll', async () => {
  const clock = makeClock();
  const api = makeApi();
  let mode = 'down';
  api.on('job.list', () => {
    if (mode === 'down') return { ok: false, error: { code: 'E_UNAUTHORIZED', message: 'engine authorization failed' }, status: 401 };
    return { ok: true, result: { jobs: [job()] } };
  });
  const store = createStore({ api, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, isHidden: () => false });
  store.start();
  await flush();
  await clock.advance(POLL_MS);
  await clock.advance(POLL_MS);
  assert.equal(store.offline, true);
  mode = 'up';
  await store.retryNow();
  assert.equal(store.offline, false);
  assert.equal(store.jobs.length, 1);
  store.stop();
});

test('job.details is polled at 1 Hz only for the selected item; selectJob resets details', async () => {
  const clock = makeClock();
  const api = makeApi();
  api.on('job.list', () => ({ ok: true, result: { jobs: [job({ id: 'a' })] } }));
  api.on('job.details', () => ({ ok: true, result: { job: job({ id: 'a' }), details: { destPath: 'C:\\x\\a.zip', category: 'Archives', queue: 'Main', sizeKnown: true, rangesSupported: true, maxConnections: 8, speedCapBps: null, attempts: 0, createdAtS: 1, updatedAtS: 2, segments: [] } } }));
  const store = createStore({ api, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, isHidden: () => false });
  const detailsEvents = [];
  store.on('details', (d) => detailsEvents.push(d));
  store.start();
  await flush();
  assert.equal(api.calls.filter((c) => c.method === 'job.details').length, 0);

  store.selectJob('a');
  await clock.advance(POLL_MS);
  assert.equal(api.calls.filter((c) => c.method === 'job.details').length, 1);
  assert.equal(store.detailsJobId, 'a');
  assert.equal(store.details.details.destPath, 'C:\\x\\a.zip');
  assert.equal(detailsEvents.filter(Boolean).length, 1);

  await clock.advance(800); // 1200..1900 ms — no new details poll yet
  assert.equal(api.calls.filter((c) => c.method === 'job.details').length, 1);

  await clock.advance(300); // reaches 2100 ms (>= 1 s after 1100 ms)
  assert.equal(api.calls.filter((c) => c.method === 'job.details').length, 2);

  store.selectJob(null);
  assert.equal(store.details, null);
  await clock.advance(POLL_MS);
  assert.equal(api.calls.filter((c) => c.method === 'job.details').length, 2);
  store.stop();
});

test('ensureDetails caches per job; fetchDetails emits details', async () => {
  const clock = makeClock();
  const api = makeApi();
  api.on('job.list', () => ({ ok: true, result: { jobs: [job({ id: 'a' })] } }));
  api.on('job.details', () => ({ ok: true, result: { job: job({ id: 'a' }), details: { destPath: 'C:\\x\\a.zip', category: 'Archives', queue: 'Main', maxConnections: 8, createdAtS: 1, updatedAtS: 9, segments: [], rangesSupported: false, sizeKnown: true, speedCapBps: null, attempts: 0 } } }));
  const store = createStore({ api, now: clock.now, setTimeout: clock.setTimeout, clearTimeout: clock.clearTimeout, isHidden: () => false });
  store.start();
  await flush();
  const r1 = await store.ensureDetails('a');
  assert.equal(r1.ok, true);
  const countAfterFirst = api.calls.filter((c) => c.method === 'job.details').length;
  const r2 = await store.ensureDetails('a');
  assert.equal(r2.ok, true);
  assert.equal(api.calls.filter((c) => c.method === 'job.details').length, countAfterFirst);
  assert.equal(store.jobsMap.get('a')._category, 'Archives');
  assert.equal(store.jobsMap.get('a')._destPath, 'C:\\x\\a.zip');
  assert.equal(store.jobsMap.get('a')._updatedAtS, 9);
  store.stop();
});

test('refreshQueues / refreshCategories / refreshSettings / refreshQuota populate read model', async () => {
  const api = makeApi();
  api.on('queue.list', () => ({ ok: true, result: { queues: [{ id: 1, name: 'Main', concurrency: 3, active: true, items: [], schedule: {} }] } }));
  api.on('category.list', () => ({ ok: true, result: { categories: [{ name: 'Other', folder: 'C:\\d', extensions: [], sites: [], builtin: true }] } }));
  api.on('settings.get', (params) => ({ ok: true, result: { settings: { 'general.max_connections': params.keys && params.keys[0] === 'general.max_connections' ? 8 : 4 } } }));
  api.on('quota.status', () => ({ ok: true, result: { enabled: false, usedBytes: 0, limitBytes: 0, exceeded: false } }));
  const store = createStore({ api, now: () => 1000, setTimeout, clearTimeout });

  await store.refreshQueues();
  assert.equal(store.queues.length, 1);
  assert.equal(store.queues[0].name, 'Main');
  await store.refreshCategories();
  assert.equal(store.categories[0].name, 'Other');
  await store.refreshSettings(['general.max_connections']);
  assert.equal(store.settings['general.max_connections'], 8);
  await store.refreshQuota();
  assert.deepEqual(store.quota, { enabled: false, usedBytes: 0, limitBytes: 0, exceeded: false });
});
