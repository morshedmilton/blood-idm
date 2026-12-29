import test from 'node:test';
import assert from 'node:assert/strict';
import { enqueuePending, MAX_PENDING } from '../src/core/queue.js';

test('queue deduplicates by URL and preserves order', () => {
  const a = enqueuePending([], { url: 'https://example.com/a.zip' });
  assert.equal(a.added, true);
  const b = enqueuePending(a.pending, { url: 'https://example.com/a.zip' });
  assert.equal(b.added, false);
  assert.equal(b.pending.length, 1);
  const c = enqueuePending(b.pending, { url: 'https://example.com/b.zip' });
  assert.deepEqual(c.pending.map((r) => r.url), ['https://example.com/a.zip', 'https://example.com/b.zip']);
});

test('queue is bounded and rejects invalid records', () => {
  let list = [];
  for (let i = 0; i < MAX_PENDING + 5; i += 1) list = enqueuePending(list, { url: 'https://example.com/' + i + '.zip' }).pending;
  assert.equal(list.length, MAX_PENDING);
  assert.equal(list[0].url, 'https://example.com/5.zip');
  const bad = enqueuePending(list, { url: '' });
  assert.equal(bad.added, false);
  assert.equal(bad.pending.length, MAX_PENDING);
});
