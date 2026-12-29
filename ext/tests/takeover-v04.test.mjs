import test from 'node:test';
import assert from 'node:assert/strict';
import { createTakeover } from '../src/core/takeover.js';

function build(overrides = {}) {
  const calls = [];
  const dlCalls = [];
  const downloads = { calls: dlCalls, cancel: async (id) => dlCalls.push(['cancel', id]), pause: async (id) => dlCalls.push(['pause', id]), resume: async (id) => dlCalls.push(['resume', id]) };
  const queued = [];
  const jobs = [];
  const duplicates = [];
  const nmh = { call: async (method, params, timeoutMs) => {
    calls.push(['nmh', method, params, timeoutMs]);
    if (overrides.call) return overrides.call(method, params, timeoutMs);
    return { ok: true, result: { jobId: 'job-1' } };
  } };
  const takeover = createTakeover({
    downloads,
    cookies: { getAll: async (url) => { calls.push(['cookies', url]); return overrides.cookieList || []; } },
    nmh,
    ensureEngine: overrides.ensureEngine || (async () => 'ready'),
    userAgent: 'TestUA/1.0',
    getSettings: overrides.getSettings || (() => ({ enabled: true, excludedSites: [] })),
    getCaptured: overrides.getCaptured || (() => null),
    onQueue: async (record) => { queued.push(record); },
    onJob: (j) => jobs.push(j),
    onDuplicate: (d) => duplicates.push(d),
  });
  return { takeover, calls, queued, jobs, duplicates, downloads };
}

test('T1a Chrome: onDeterminingFilename cancels the browser download then hands off with Referer+Cookie', async () => {
  const ctx = build({
    cookieList: [{ name: 'sid', value: 'store', domain: '.example.com' }],
    getCaptured: (url) => (url === 'https://example.com/file.zip?x=1' ? { referer: 'https://example.com/page', cookie: 'sid=header; extra=1' } : null),
  });
  const result = await ctx.takeover.handleDetermining({
    id: 7,
    url: 'https://example.com/file.zip?x=1#frag',
    referrer: 'https://example.com/page#top',
    filename: 'file.zip',
  });
  assert.deepEqual(result, { action: 'cancelled', jobId: 'job-1' });
  assert.deepEqual(ctx.downloads.calls, [['cancel', 7]]);
  const nmhCall = ctx.calls.find((c) => c[0] === 'nmh');
  assert.equal(nmhCall[1], 'download.add');
  assert.deepEqual(nmhCall[2].cookies, [
    { name: 'sid', value: 'store' },
    { name: 'sid', value: 'header' },
    { name: 'extra', value: '1' },
  ]);
  assert.equal(nmhCall[2].referer, 'https://example.com/page');
  assert.deepEqual(ctx.jobs, [{ jobId: 'job-1', url: 'https://example.com/file.zip?x=1' }]);
});

test('T1a Chrome: engine unreachable after cancel queues the request instead of losing it', async () => {
  const ctx = build({ ensureEngine: async () => 'unavailable' });
  const result = await ctx.takeover.handleDetermining({ id: 8, url: 'https://example.com/a.zip', referrer: 'https://example.com/page' });
  assert.equal(result.action, 'queued');
  assert.equal(ctx.queued.length, 1);
  assert.equal(ctx.queued[0].url, 'https://example.com/a.zip');
  assert.equal(ctx.queued[0].referer, 'https://example.com/page');
  assert.deepEqual(ctx.downloads.calls, [['cancel', 8]]);
  assert.equal(ctx.calls.some((c) => c[0] === 'nmh'), false);
});

test('T1a Chrome: engine error after cancel queues; duplicate reports the existing job', async () => {
  const err = build({ call: async () => ({ ok: false, error: { code: 'E_TIMEOUT', message: 'timeout' } }) });
  const r1 = await err.takeover.handleDetermining({ id: 9, url: 'https://example.com/a.zip' });
  assert.equal(r1.action, 'queued');
  assert.equal(err.queued.length, 1);
  const dup = build({ call: async () => ({ ok: false, error: { code: 'E_DUPLICATE', message: 'dup', data: { jobId: '42' } } }) });
  const r2 = await dup.takeover.handleDetermining({ id: 10, url: 'https://example.com/a.zip' });
  assert.deepEqual(r2, { action: 'cancelled-duplicate', jobId: '42' });
  assert.equal(dup.queued.length, 0);
  assert.deepEqual(dup.duplicates, [{ jobId: '42', url: 'https://example.com/a.zip' }]);
});

test('T1a toggle OFF and site exclusion leave the browser download untouched', async () => {
  const off = build({ getSettings: () => ({ enabled: false, excludedSites: [] }) });
  const r1 = await off.takeover.handleDetermining({ id: 1, url: 'https://example.com/a.zip' });
  assert.deepEqual(r1, { action: 'ignored', reason: 'disabled' });
  assert.deepEqual(off.downloads.calls, []);
  const excluded = build({ getSettings: () => ({ enabled: true, excludedSites: ['example.com'] }) });
  const r2 = await excluded.takeover.handleDetermining({ id: 2, url: 'https://cdn.example.com/a.zip', referrer: 'https://example.com/page' });
  assert.deepEqual(r2, { action: 'ignored', reason: 'excluded' });
  assert.deepEqual(excluded.downloads.calls, []);
  const excludedPage = build({ getSettings: () => ({ enabled: true, excludedSites: ['example.com'] }) });
  const r3 = await excludedPage.takeover.handleCreated({ id: 3, url: 'https://cdn.other.com/a.zip', referrer: 'https://example.com/page' });
  assert.deepEqual(r3, { action: 'ignored', reason: 'excluded' });
  assert.deepEqual(excludedPage.downloads.calls, []);
});

test('Firefox onCreated path still respects toggle and exclusions', async () => {
  const ctx = build({ getSettings: () => ({ enabled: false, excludedSites: [] }) });
  const r = await ctx.takeover.handleCreated({ id: 4, url: 'https://example.com/a.zip' });
  assert.deepEqual(r, { action: 'ignored', reason: 'disabled' });
  assert.deepEqual(ctx.downloads.calls, []);
});
test('T1a Chrome: suggest is held while taking over and used only when cancel fails', async () => {
  const ctx = build();
  let suggested = false;
  await ctx.takeover.handleDetermining({ id: 31, url: 'https://example.com/a.zip' }, () => { suggested = true; });
  assert.equal(suggested, false);
  const closing = build();
  closing.downloads.cancel = async (id) => { throw new Error('Too late'); };
  const r = await closing.takeover.handleDetermining({ id: 32, url: 'https://example.com/a.zip' }, () => { suggested = true; });
  assert.deepEqual(r, { action: 'ignored', reason: 'cancel-failed' });
  assert.equal(suggested, true);
});
