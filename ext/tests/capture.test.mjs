import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestCapture, parseCookieHeader, mergeCookies } from '../src/core/capture.js';

test('request capture remembers Referer and Cookie per URL, bounded oldest-first', () => {
  const cap = createRequestCapture(3);
  cap.remember({ url: 'https://example.com/a', referer: 'https://example.com/page', cookie: 'sid=1; theme=dark' });
  assert.deepEqual(cap.get('https://example.com/a'), { referer: 'https://example.com/page', cookie: 'sid=1; theme=dark' });
  cap.remember({ url: 'https://example.com/b', referer: 'x' });
  cap.remember({ url: 'https://example.com/c', referer: 'y' });
  cap.remember({ url: 'https://example.com/d', referer: 'z' });
  assert.equal(cap.size, 3);
  assert.equal(cap.get('https://example.com/a'), null);
  assert.deepEqual(cap.get('https://example.com/d'), { referer: 'z', cookie: '' });
});

test('parseCookieHeader produces host-scoped cookie pairs and rejects bad names/values', () => {
  assert.deepEqual(parseCookieHeader('sid=abc; theme=dark; bad name=x; =empty; tab=1', 'cdn.example.com'), [
    { name: 'sid', value: 'abc', domain: 'cdn.example.com' },
    { name: 'theme', value: 'dark', domain: 'cdn.example.com' },
    { name: 'tab', value: '1', domain: 'cdn.example.com' },
  ]);
  assert.deepEqual(parseCookieHeader('', 'example.com'), []);
  assert.deepEqual(parseCookieHeader(null, 'example.com'), []);
});

test('mergeCookies deduplicates identical name+value pairs and keeps store cookies first', () => {
  const merged = mergeCookies(
    [{ name: 'sid', value: 'abc', domain: '.example.com' }],
    [{ name: 'sid', value: 'abc', domain: 'example.com' }, { name: 'extra', value: '1', domain: 'example.com' }],
  );
  assert.deepEqual(merged, [
    { name: 'sid', value: 'abc', domain: '.example.com' },
    { name: 'extra', value: '1', domain: 'example.com' },
  ]);
});
