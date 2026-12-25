import test from 'node:test';
import assert from 'node:assert/strict';
import { extractUrls, formatBatchResult, MAX_BATCH_ITEMS, planBatch } from '../src/core/batch.js';

function links(n, prefix = 'https://example.com/file') {
  const out = [];
  for (let i = 0; i < n; i += 1) out.push({ url: `${prefix}-${i}.zip`, name: `file-${i}.zip` });
  return out;
}

test('FR-42 AC2: 50 links with duplicates -> 50 results in order after dedupe', () => {
  const base = links(25);
  const withDups = [];
  for (const l of base) {
    withDups.push(l);
    withDups.push({ url: l.url, name: l.name });
    withDups.push({ url: `${l.url}#frag` });
  }
  const plan = planBatch(withDups);
  assert.equal(plan.total, 25);
  assert.equal(plan.items.length, 25);
  assert.equal(plan.truncated, false);
  assert.equal(plan.message, '25 links found.');
  for (let i = 0; i < 25; i += 1) assert.equal(plan.items[i].url, base[i].url);
  // 50 unique links stay 50 in order
  const fifty = planBatch(links(50));
  assert.equal(fifty.items.length, 50);
  assert.equal(fifty.total, 50);
  assert.equal(fifty.message, '50 links found.');
  assert.equal(fifty.truncated, false);
  assert.equal(fifty.items[0].url, 'https://example.com/file-0.zip');
  assert.equal(fifty.items[49].url, 'https://example.com/file-49.zip');
});

test('FR-42 AC2: 300 links -> first 200 kept with "showing first 200 of 300"', () => {
  const plan = planBatch(links(300));
  assert.equal(plan.total, 300);
  assert.equal(plan.items.length, MAX_BATCH_ITEMS);
  assert.equal(plan.truncated, true);
  assert.equal(plan.message, 'showing first 200 of 300');
  assert.equal(plan.items[0].url, 'https://example.com/file-0.zip');
  assert.equal(plan.items[199].url, 'https://example.com/file-199.zip');
});

test('FR-42 AC3: non-http(s), blocked addresses and empty pages send nothing', () => {
  const plan = planBatch([
    { url: 'javascript:alert(1)' },
    { url: 'mailto:a@b.example' },
    { url: 'ftp://example.com/f' },
    { url: 'file:///C:/x' },
    { url: 'http://localhost/f' },
    { url: 'http://127.0.0.1:8000/f' },
    { url: 'http://192.168.1.10/x.zip' },
    { url: 'http://[::1]/f' },
    { url: 'blob:https://example.com/uuid' },
    { url: 'not a url' },
    { url: '' },
  ]);
  assert.equal(plan.items.length, 0);
  assert.equal(plan.total, 0);
  assert.equal(plan.message, 'No links found on this page.');
  const empty = planBatch([]);
  assert.equal(empty.items.length, 0);
  assert.equal(empty.message, 'No links found on this page.');
  assert.equal(empty.truncated, false);
});

test('planBatch keeps allowed links around blocked ones and dedupes by canonical URL', () => {
  const plan = planBatch([
    { url: 'https://example.com/a#one', name: 'a.bin' },
    { url: 'http://localhost/skip' },
    { url: 'https://example.com/a#two' },
    { url: 'https://example.com/b' },
    { url: 'http://example.com/a' },
  ]);
  assert.deepEqual(plan.items.map((i) => i.url), ['https://example.com/a', 'https://example.com/b', 'http://example.com/a']);
  assert.equal(plan.items[0].name, 'a.bin');
  assert.equal(plan.total, 3);
});

test('extractUrls pulls http/https URLs from selected text, trimming trailing punctuation', () => {
  const text = 'see https://example.com/a.zip. and http://example.com/b, plus https://example.com/a.zip again!';
  assert.deepEqual(extractUrls(text), ['https://example.com/a.zip', 'http://example.com/b', 'https://example.com/a.zip']);
  assert.deepEqual(extractUrls('nothing here'), []);
  assert.deepEqual(extractUrls(null), []);
});

test('formatBatchResult reports job ids and per-item errors', () => {
  const item = { url: 'https://example.com/a.zip', name: 'a.zip' };
  assert.equal(formatBatchResult(item, { ok: true, jobId: '3' }), 'a.zip (https://example.com/a.zip)\tjob 3');
  assert.equal(
    formatBatchResult({ url: 'https://example.com/b' }, { ok: false, error: { code: 'E_INVALID_PARAM', message: 'invalid parameter' } }),
    'https://example.com/b\tE_INVALID_PARAM: invalid parameter',
  );
  assert.equal(formatBatchResult(item, null), 'a.zip (https://example.com/a.zip)\tE_INTERNAL: no result');
});
