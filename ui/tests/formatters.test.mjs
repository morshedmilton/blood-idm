// Unit tests for render.js formatters, state mapping, actions, sorting and filtering (stdlib only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as R from '../js/render.js';

test('formatBytes: adaptive units and invalid input', () => {
  assert.equal(R.formatBytes(0), '0 B');
  assert.equal(R.formatBytes(999), '999 B');
  assert.equal(R.formatBytes(1000), '1.0 KB');
  assert.equal(R.formatBytes(1500000), '1.5 MB');
  assert.equal(R.formatBytes(1e9), '1.0 GB');
  assert.equal(R.formatBytes(null), '—');
  assert.equal(R.formatBytes(-5), '—');
});

test('formatRate: bytes per second, zero and invalid', () => {
  assert.equal(R.formatRate(0), '0 B/s');
  assert.equal(R.formatRate(null), '0 B/s');
  assert.equal(R.formatRate(1500), '1.5 KB/s');
  assert.equal(R.formatRate(2500000), '2.5 MB/s');
});

test('etaSeconds / formatEta: only when total known and speed > 0', () => {
  const job = { state: 'downloading', bytesTotal: 1000, bytesDone: 400, speedBps: 100 };
  assert.equal(R.etaSeconds(job), 6);
  assert.equal(R.etaSeconds({ ...job, bytesTotal: null }), null);
  assert.equal(R.etaSeconds({ ...job, speedBps: 0 }), null);
  assert.equal(R.etaSeconds({ ...job, state: 'paused' }), null);
  assert.equal(R.formatEta(6), '6s');
  assert.equal(R.formatEta(65), '1m 05s');
  assert.equal(R.formatEta(3661), '1h 01m');
  assert.equal(R.formatEta(null), '—');
});

test('percentValue / formatPercent: clamped 0–1, unknown total is —', () => {
  assert.equal(R.percentValue({ state: 'downloading', bytesDone: 420, bytesTotal: 1000 }), 0.42);
  assert.equal(R.formatPercent({ state: 'downloading', bytesDone: 420, bytesTotal: 1000 }), '42%');
  assert.equal(R.formatPercent({ state: 'downloading', bytesDone: 420, bytesTotal: null }), '—');
  assert.equal(R.percentValue({ state: 'complete', bytesDone: 0, bytesTotal: 0 }), 1);
  assert.equal(R.percentValue({ state: 'downloading', bytesDone: 2000, bytesTotal: 1000 }), 1);
});

test('formatClock / formatDateTime', () => {
  const ms = new Date(2026, 0, 7, 9, 5, 3).getTime();
  assert.equal(R.formatClock(ms), '09:05:03');
  assert.equal(R.formatDateTime(ms / 1000), '2026-01-07 09:05');
  assert.equal(R.formatDateTime(0), '—');
});

test('shortError / shortToast: 80 / 300 char caps with ellipsis', () => {
  const a = 'x'.repeat(80);
  const b = 'y'.repeat(81);
  const c = 'z'.repeat(300);
  const d = 'w'.repeat(301);
  assert.equal(R.shortError(a), a);
  assert.equal(R.shortError(b), `${'y'.repeat(80)}…`);
  assert.equal(R.shortToast(c), c);
  assert.equal(R.shortToast(d), `${'w'.repeat(300)}…`);
  assert.equal(R.shortError(null), '');
});

test('parseSpeedCapInput: blank = null, 0 rejected, 1 KB/s = 1000 B/s, bounds 1–1e9 KB/s', () => {
  assert.deepEqual(R.parseSpeedCapInput(''), { ok: true, value: null });
  assert.deepEqual(R.parseSpeedCapInput('  '), { ok: true, value: null });
  assert.deepEqual(R.parseSpeedCapInput('1'), { ok: true, value: 1000 });
  assert.deepEqual(R.parseSpeedCapInput('250'), { ok: true, value: 250000 });
  assert.equal(R.parseSpeedCapInput('0').ok, false);
  assert.equal(R.parseSpeedCapInput('-5').ok, false);
  assert.equal(R.parseSpeedCapInput('12.5').ok, false);
  assert.equal(R.parseSpeedCapInput('abc').ok, false);
  assert.deepEqual(R.parseSpeedCapInput('1000000000'), { ok: true, value: 1000000000 * 1000 });
  assert.equal(R.parseSpeedCapInput('1000000001').ok, false);
});

test('formatSpeedCapKbps / parseMaxConnectionsInput', () => {
  assert.equal(R.formatSpeedCapKbps(null), '');
  assert.equal(R.formatSpeedCapKbps(0), '');
  assert.equal(R.formatSpeedCapKbps(5000), '5');
  assert.equal(R.formatSpeedCapKbps(1500), '1');
  assert.deepEqual(R.parseMaxConnectionsInput('', { min: 1, max: 16 }), { ok: true, value: null });
  assert.deepEqual(R.parseMaxConnectionsInput('8', { min: 1, max: 16 }), { ok: true, value: 8 });
  assert.equal(R.parseMaxConnectionsInput('0', { min: 1, max: 16 }).ok, false);
  assert.equal(R.parseMaxConnectionsInput('17', { min: 1, max: 16 }).ok, false);
  assert.equal(R.parseMaxConnectionsInput('x', { min: 1, max: 16 }).ok, false);
});

test('parseHHMM / formatHHMM', () => {
  assert.equal(R.parseHHMM('23:00'), 1380);
  assert.equal(R.parseHHMM('7:05'), 425);
  assert.equal(R.parseHHMM('24:00'), null);
  assert.equal(R.parseHHMM('12:60'), null);
  assert.equal(R.parseHHMM('abc'), null);
  assert.equal(R.formatHHMM(1380), '23:00');
  assert.equal(R.formatHHMM(0), '00:00');
  assert.equal(R.formatHHMM(1440), '00:00');
});

test('splitList strips leading dots and lowercases; joinList', () => {
  assert.deepEqual(R.splitList('zip, .RAR, 7z', { stripDot: true }), ['zip', 'rar', '7z']);
  assert.deepEqual(R.splitList('Example.COM\n*.Foo.com', { stripDot: false }), ['example.com', '*.foo.com']);
  assert.equal(R.joinList(['zip', 'rar']), 'zip, rar');
  assert.equal(R.joinList(null), '');
});

test('computeNextStart: periodic, one-time and disabled', () => {
  const wed9 = new Date(2026, 0, 7, 9, 0, 0).getTime(); // local Wednesday 09:00
  const sched = { enabledStart: true, startMinute: 600, stopMinute: 450, days: 127, oneTime: null, repeatMinutes: 0, retryCap: null };
  const hit = R.computeNextStart(sched, wed9);
  assert.equal(hit.at, new Date(2026, 0, 7, 10, 0, 0).getTime());
  assert.match(hit.label, /^Next start /);

  const mondayOnly = { ...sched, days: 1 << 1 };
  const hit2 = R.computeNextStart(mondayOnly, wed9);
  assert.equal(hit2.at, new Date(2026, 0, 12, 10, 0, 0).getTime());

  assert.equal(R.computeNextStart({ ...sched, enabledStart: false }, wed9).label, 'Start disabled');

  const future = R.computeNextStart({ ...sched, oneTime: '2026-02-01' }, wed9);
  assert.equal(future.at, new Date(2026, 1, 1, 10, 0, 0).getTime());
  assert.match(future.label, /^One-time start /);
  const past = R.computeNextStart({ ...sched, oneTime: '2025-01-01' }, wed9);
  assert.equal(past.at, null);
  assert.match(past.label, /already passed/);
});

test('uiStateOf / stateView: five canonical states + cancelled', () => {
  assert.equal(R.uiStateOf('connecting'), 'downloading');
  assert.equal(R.uiStateOf('downloading'), 'downloading');
  assert.equal(R.uiStateOf('assembling'), 'downloading');
  assert.equal(R.uiStateOf('queued'), 'queued');
  assert.equal(R.uiStateOf('paused'), 'paused');
  assert.equal(R.uiStateOf('complete'), 'complete');
  assert.equal(R.uiStateOf('error'), 'error');
  assert.equal(R.uiStateOf('cancelled'), 'cancelled');

  assert.equal(R.stateView({ state: 'assembling' }).sublabel, 'Finishing parts');
  assert.equal(R.stateView({ state: 'connecting' }).sublabel, 'Connecting');
  assert.equal(R.stateView({ state: 'queued' }, { queueActive: true }).sublabel, 'Waiting for queue slot');
  assert.equal(R.stateView({ state: 'queued' }, { queueActive: false }).sublabel, 'Stopped');
  assert.equal(R.stateView({ state: 'error', error: { code: 'E_X', message: 'boom' } }).sublabel, 'boom');
  const cancelled = R.stateView({ state: 'cancelled' });
  assert.equal(cancelled.glyph, 'x');
  assert.equal(cancelled.label, 'Cancelled');
});

test('rowActions: per-state legal actions; assembling disables Pause and Cancel', () => {
  const ids = (job) => R.rowActions(job).map((a) => a.id);
  assert.deepEqual(ids({ state: 'queued' }), ['start', 'pause', 'cancel', 'move', 'properties']);
  assert.deepEqual(ids({ state: 'downloading' }), ['pause', 'cancel', 'properties']);
  assert.deepEqual(ids({ state: 'paused' }), ['resume', 'cancel', 'move', 'properties']);
  assert.deepEqual(ids({ state: 'complete' }), ['open-file', 'open-folder', 'redownload', 'properties', 'remove']);
  assert.deepEqual(ids({ state: 'error' }), ['retry', 'remove', 'properties']);
  assert.deepEqual(ids({ state: 'cancelled' }), ['remove']);

  const assembling = R.rowActions({ state: 'assembling' });
  const pause = assembling.find((a) => a.id === 'pause');
  const cancel = assembling.find((a) => a.id === 'cancel');
  assert.equal(pause.disabled, true);
  assert.equal(cancel.disabled, true);
  assert.ok(pause.reason);
  // No item-level "stop" action exists
  for (const st of ['queued', 'downloading', 'paused', 'complete', 'error', 'cancelled']) {
    assert.equal(R.rowActions({ state: st }).some((a) => /stop/i.test(a.label)), false);
  }
});

test('actionIsLegal', () => {
  assert.equal(R.actionIsLegal({ state: 'queued' }, 'start'), true);
  assert.equal(R.actionIsLegal({ state: 'paused' }, 'start'), false);
  assert.equal(R.actionIsLegal({ state: 'paused' }, 'pause'), false);
  assert.equal(R.actionIsLegal({ state: 'connecting' }, 'pause'), true);
  assert.equal(R.actionIsLegal({ state: 'downloading' }, 'pause'), true);
  assert.equal(R.actionIsLegal({ state: 'paused' }, 'resume'), true);
  assert.equal(R.actionIsLegal({ state: 'error' }, 'retry'), true);
  assert.equal(R.actionIsLegal({ state: 'assembling' }, 'pause'), false);
  assert.equal(R.actionIsLegal({ state: 'assembling' }, 'cancel'), false);
  assert.equal(R.actionIsLegal({ state: 'complete' }, 'remove'), true);
  assert.equal(R.actionIsLegal({ state: 'downloading' }, 'remove'), false);
  assert.equal(R.actionIsLegal({ state: 'queued' }, 'move'), true);
  assert.equal(R.actionIsLegal({ state: 'downloading' }, 'move'), false);
});

test('contextActionsForSelection: single state actions, multiple legal-for-all only', () => {
  const single = R.contextActionsForSelection([{ state: 'paused' }]).map((a) => a.id);
  assert.ok(single.includes('resume'));
  assert.ok(single.includes('copy-url'));
  assert.ok(single.includes('properties'));

  const bothPaused = R.contextActionsForSelection([{ state: 'paused' }, { state: 'paused' }]).map((a) => a.id);
  assert.deepEqual(bothPaused, ['resume', 'cancel', 'move']);

  const bothError = R.contextActionsForSelection([{ state: 'error' }, { state: 'error' }]).map((a) => a.id);
  assert.deepEqual(bothError, ['retry', 'remove']);

  const mixed = R.contextActionsForSelection([{ state: 'paused' }, { state: 'downloading' }]).map((a) => a.id);
  assert.deepEqual(mixed, ['cancel']);

  assert.deepEqual(R.contextActionsForSelection([]), []);
});

test('filterJobs / sortJobs / computeStats / activeBadgeCount', () => {
  const jobs = [
    { id: '1', state: 'downloading', filename: 'b.zip', url: 'https://x/b.zip', speedBps: 200, bytesDone: 50, bytesTotal: 100, _category: 'Archives', _queueName: 'Main' },
    { id: '2', state: 'queued', filename: 'a.zip', url: 'https://x/a.zip', speedBps: 0, bytesDone: 0, bytesTotal: 100, _category: 'Archives', _queueName: 'Night' },
    { id: '3', state: 'complete', filename: 'c.zip', url: 'https://x/c.zip', speedBps: 0, bytesDone: 100, bytesTotal: 100, _category: 'Other', _queueName: 'Main' },
    { id: '4', state: 'error', filename: 'd.zip', url: 'https://x/d.zip', speedBps: 0, bytesDone: 5, bytesTotal: 100, _queueName: 'Main' },
  ];
  assert.deepEqual(R.filterJobs(jobs, { chip: 'all' }).map((j) => j.id), ['1', '2', '3', '4']);
  assert.deepEqual(R.filterJobs(jobs, { chip: 'downloading' }).map((j) => j.id), ['1']);
  assert.deepEqual(R.filterJobs(jobs, { queue: 'Night' }).map((j) => j.id), ['2']);
  assert.deepEqual(R.filterJobs(jobs, { query: 'b.zip' }).map((j) => j.id), ['1']);
  assert.deepEqual(R.sortJobs(jobs, { key: 'name', dir: 'asc' }).map((j) => j.id), ['2', '1', '3', '4']);
  assert.deepEqual(R.sortJobs(jobs, { key: 'speed', dir: 'desc' }).map((j) => j.id)[0], '1');

  const stats = R.computeStats(jobs);
  assert.equal(stats.active, 1);
  assert.equal(stats.queued, 1);
  assert.equal(stats.error, 1);
  assert.equal(stats.complete, 1);
  assert.equal(stats.totalSpeedBps, 200);
  assert.equal(stats.activeBadge, 2);
  assert.equal(R.activeBadgeCount(jobs), 2);
});

test('jobDisplayName: filename, else url, else id', () => {
  assert.equal(R.jobDisplayName({ id: '9', filename: 'f.bin', url: 'https://x' }), 'f.bin');
  assert.equal(R.jobDisplayName({ id: '9', filename: null, url: 'https://x' }), 'https://x');
  assert.equal(R.jobDisplayName({ id: '9', filename: null, url: null }), '9');
});
