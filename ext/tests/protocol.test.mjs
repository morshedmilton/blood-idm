import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildRequest,
  validateContentMessage,
  validateContentReply,
  validateDownloadRequest,
  validateEnvelope,
  validateHelloParams,
  validateMediaFoundParams,
  validatePageMessage,
  validateSettingsGetParams,
} from '../src/core/protocol.js';
import { buildHandoffRecord } from '../src/core/handoff.js';
import { buildMediaFoundParams } from '../src/core/media.js';

test('envelope validation accepts §4 request, response and event shapes', () => {
  const req = { v: 1, id: 'h1', type: 'request', method: 'hello', params: { client: { name: 'blood-ext-chrome', version: '1.0.0' } } };
  assert.deepEqual(validateEnvelope(req), { ok: true, kind: 'request', id: 'h1', method: 'hello', params: req.params });
  assert.deepEqual(validateEnvelope(buildRequest(3, 'ping')), { ok: true, kind: 'request', id: 3, method: 'ping', params: {} });
  assert.deepEqual(validateEnvelope({ v: 1, id: 3, type: 'response', ok: true, result: { jobId: '1' } }), { ok: true, kind: 'response', id: 3, success: true, result: { jobId: '1' } });
  const err = { v: 1, id: 'x', type: 'response', ok: false, error: { code: 'E_DUPLICATE', message: 'dup', data: { jobId: '7' } } };
  assert.deepEqual(validateEnvelope(err), { ok: true, kind: 'response', id: 'x', success: false, error: err.error });
  assert.equal(validateEnvelope({ v: 1, type: 'event', event: 'job.changed', data: { job: { id: '1' } } }).ok, true);
  // unknown fields are ignored (additive changes)
  assert.equal(validateEnvelope({ ...req, extra: true }).ok, true);
});

test('envelope validation rejects bad version, type, id, params, result and error shapes', () => {
  const bad = [
    null,
    [],
    'x',
    { v: 2, id: 'a', type: 'request', method: 'ping' },
    { v: '1', id: 'a', type: 'request', method: 'ping' },
    { v: 1, type: 'request', method: 'ping' },
    { v: 1, id: '', type: 'request', method: 'ping' },
    { v: 1, id: 'x'.repeat(65), type: 'request', method: 'ping' },
    { v: 1, id: -1, type: 'request', method: 'ping' },
    { v: 1, id: 1.5, type: 'request', method: 'ping' },
    { v: 1, id: 9007199254740992, type: 'request', method: 'ping' },
    { v: 1, id: 'a', type: 'request' },
    { v: 1, id: 'a', type: 'request', method: 7 },
    { v: 1, id: 'a', type: 'request', method: 'ping', params: [] },
    { v: 1, id: 'a', type: 'response', ok: true },
    { v: 1, id: 'a', type: 'response', ok: 'yes', result: {} },
    { v: 1, id: 'a', type: 'response', ok: false, error: { code: 'E_INTERNAL' } },
    { v: 1, id: 'a', type: 'response', ok: false, error: { code: 'E_INTERNAL', message: 'x', data: [] } },
    { v: 1, type: 'event', data: {} },
    { v: 1, type: 'event', event: 'job.changed', data: [] },
    { v: 1, type: 'event', event: 'job.changed' },
    { v: 1, id: 'a', type: 'nope' },
  ];
  for (const msg of bad) assert.equal(validateEnvelope(msg).ok, false, JSON.stringify(msg));
});

test('buildRequest emits a v1 request envelope', () => {
  assert.deepEqual(buildRequest('a', 'ping'), { v: 1, id: 'a', type: 'request', method: 'ping', params: {} });
});

test('hello params validate client name and version (1..32 chars)', () => {
  assert.equal(validateHelloParams({ client: { name: 'blood-ext-firefox', version: '1.0.0' } }).ok, true);
  assert.equal(validateHelloParams({}).ok, false);
  assert.equal(validateHelloParams({ client: { name: '', version: '1.0.0' } }).ok, false);
  assert.equal(validateHelloParams({ client: { name: 'x'.repeat(33), version: '1.0.0' } }).ok, false);
  assert.equal(validateHelloParams({ client: { name: 'ok', version: 1 } }).ok, false);
});

test('DownloadRequest validation accepts the builder output and rejects §6.1 violations', () => {
  const ok = buildHandoffRecord({
    url: 'https://example.com/a.zip#frag',
    referer: 'https://example.com/page',
    filename: 'a.zip',
    cookieList: [{ name: 'sid', value: '1', domain: 'example.com' }],
    userAgent: 'TestUA/1.0',
    headers: { 'Accept-Language': 'en' },
  });
  assert.deepEqual(validateDownloadRequest(ok), { ok: true });
  const minimal = buildHandoffRecord({ url: 'http://example.com/a' });
  assert.deepEqual(validateDownloadRequest(minimal), { ok: true });
  const bad = [
    null,
    {},
    { url: 'ftp://example.com/a' },
    { url: 'file:///C:/a' },
    { url: 'https://example.com/a\r\nX: y' },
    { url: `https://example.com/${'a'.repeat(8200)}` },
    { url: 'https://example.com/a', filename: '..' },
    { url: 'https://example.com/a', filename: 'a/b.zip' },
    { url: 'https://example.com/a', filename: 'a'.repeat(256) },
    { url: 'https://example.com/a', headers: { Range: 'bytes=0-1' } },
    { url: 'https://example.com/a', headers: { Host: 'evil' } },
    { url: 'https://example.com/a', headers: { 'Bad Name': '1' } },
    { url: 'https://example.com/a', headers: { 'X-Ok': 'a\r\nb' } },
    { url: 'https://example.com/a', cookies: [{ name: 'bad name', value: '1' }] },
    { url: 'https://example.com/a', cookies: [{ name: 'ok', value: 'a;b' }] },
    { url: 'https://example.com/a', referer: 'ftp://example.com/p' },
    { url: 'https://example.com/a', start: 'yes' },
    { url: 'https://example.com/a', category: '' },
  ];
  for (const req of bad) assert.equal(validateDownloadRequest(req).ok, false, JSON.stringify(req));
  let big = {};
  for (let i = 0; i < 65; i += 1) big[`X-${i}`] = '1';
  assert.equal(validateDownloadRequest({ url: 'https://example.com/a', headers: big }).ok, false);
  const manyCookies = Array.from({ length: 501 }, (_, i) => ({ name: `c${i}`, value: 'v' }));
  assert.equal(validateDownloadRequest({ url: 'https://example.com/a', cookies: manyCookies }).ok, false);
});

test('media.found params validate url, pageUrl, kind and optional fields', () => {
  const params = buildMediaFoundParams({
    url: 'https://example.com/v.mp4',
    pageUrl: 'https://example.com/page',
    kind: 'video',
    title: 'T',
    mime: 'video/mp4',
    size: 10,
    userAgent: 'TestUA/1.0',
    cookieList: [{ name: 'sid', value: '1', domain: 'example.com' }],
  });
  assert.deepEqual(validateMediaFoundParams(params), { ok: true });
  const minimal = buildMediaFoundParams({ url: 'https://example.com/v.m3u8', pageUrl: 'https://example.com/p', kind: 'hls' });
  assert.equal(validateMediaFoundParams(minimal).ok, true);
  const bad = [
    null,
    {},
    { url: 'https://example.com/v', pageUrl: 'https://example.com/p', kind: 'media' },
    { url: 'file:///C:/v', pageUrl: 'https://example.com/p', kind: 'video' },
    { url: 'https://example.com/v', pageUrl: 'about:blank', kind: 'video' },
    { url: 'https://example.com/v', pageUrl: 'https://example.com/p', kind: 'video', title: 'x'.repeat(257) },
    { url: 'https://example.com/v', pageUrl: 'https://example.com/p', kind: 'video', mime: 'x'.repeat(128) },
    { url: 'https://example.com/v', pageUrl: 'https://example.com/p', kind: 'video', size: -1 },
    { url: 'https://example.com/v', pageUrl: 'https://example.com/p', kind: 'video', headers: { Cookie: 'x=1' } },
  ];
  for (const p of bad) assert.equal(validateMediaFoundParams(p).ok, false, JSON.stringify(p));
});

test('settings.get params allow absent or 1..64 valid keys', () => {
  assert.equal(validateSettingsGetParams({}).ok, true);
  assert.equal(validateSettingsGetParams({ keys: ['general.max_connections'] }).ok, true);
  assert.equal(validateSettingsGetParams({ keys: [] }).ok, false);
  assert.equal(validateSettingsGetParams({ keys: ['Bad-Key'] }).ok, false);
  assert.equal(validateSettingsGetParams({ keys: Array.from({ length: 65 }, (_, i) => `k${i}`) }).ok, false);
});

test('FR-45 AC1: content-script messages with unknown type or bad schema are rejected', () => {
  const ok = validateContentMessage({ type: 'ext.mediaCandidates', candidates: [{ url: 'https://example.com/v.mp4', tag: 'video', title: 'T' }] });
  assert.equal(ok.ok, true);
  assert.equal(ok.type, 'ext.mediaCandidates');
  assert.equal(validateContentMessage({ type: 'ext.mediaCandidates', candidates: [] }).ok, true);
  const bad = [
    null,
    'x',
    {},
    { type: 'ext.unknown' },
    { type: 'ext.batchSend', pageUrl: 'https://example.com', items: [{ url: 'https://example.com/a' }] },
    { type: 'ext.mediaCandidates' },
    { type: 'ext.mediaCandidates', candidates: 'nope' },
    { type: 'ext.mediaCandidates', candidates: [{ url: 'https://example.com/v', tag: 'iframe' }] },
    { type: 'ext.mediaCandidates', candidates: [{ url: '', tag: 'video' }] },
    { type: 'ext.mediaCandidates', candidates: [{ url: 'https://example.com/v', tag: 'video', title: 'x'.repeat(257) }] },
    { type: 'ext.mediaCandidates', candidates: Array.from({ length: 101 }, (_, i) => ({ url: `https://example.com/v${i}`, tag: 'video' })) },
  ];
  for (const msg of bad) {
    const res = validateContentMessage(msg);
    assert.equal(res.ok, false, JSON.stringify(msg));
    assert.equal(typeof res.error, 'string');
  }
  assert.equal(validateContentMessage({ type: 'ext.unknown' }).error, 'E_UNKNOWN_TYPE');
  assert.equal(validateContentMessage({ type: 'ext.mediaCandidates', candidates: 'nope' }).error, 'E_BAD_SCHEMA');
});

test('content replies (links / context suggestion) are validated before use', () => {
  const links = validateContentReply('links', { links: [{ url: 'https://example.com/a', name: 'a' }, { url: 'https://example.com/b' }] });
  assert.equal(links.ok, true);
  assert.equal(links.links.length, 2);
  assert.equal(validateContentReply('links', null).ok, false);
  assert.equal(validateContentReply('links', { links: 'x' }).ok, false);
  assert.equal(validateContentReply('links', { links: [{ url: '' }] }).ok, false);
  assert.equal(validateContentReply('links', { links: [{ url: 'https://example.com/a', name: 'x'.repeat(256) }] }).ok, false);
  const sug = validateContentReply('suggestion', { linkUrl: 'https://example.com/a', downloadAttr: 'a.zip', alt: '', linkText: 'Click' });
  assert.equal(sug.ok, true);
  assert.equal(sug.suggestion.downloadAttr, 'a.zip');
  assert.equal(validateContentReply('suggestion', {}).ok, true);
  assert.equal(validateContentReply('suggestion', { linkUrl: `https://example.com/${'x'.repeat(8200)}` }).ok, false);
  assert.equal(validateContentReply('other', {}).ok, false);
});

test('extension-page messages: only ext.batchSend with 1..200 valid items', () => {
  const ok = validatePageMessage({ type: 'ext.batchSend', pageUrl: 'https://example.com/page', items: [{ url: 'https://example.com/a.zip', name: 'a.zip' }] });
  assert.equal(ok.ok, true);
  assert.equal(ok.items.length, 1);
  const many = Array.from({ length: 200 }, (_, i) => ({ url: `https://example.com/${i}.zip` }));
  assert.equal(validatePageMessage({ type: 'ext.batchSend', pageUrl: 'https://example.com/', items: many }).ok, true);
  const bad = [
    null,
    {},
    { type: 'ext.other' },
    { type: 'ext.batchSend', pageUrl: 'file:///C:/x', items: [{ url: 'https://example.com/a' }] },
    { type: 'ext.batchSend', pageUrl: 'https://example.com/', items: [] },
    { type: 'ext.batchSend', pageUrl: 'https://example.com/', items: Array.from({ length: 201 }, (_, i) => ({ url: `https://example.com/${i}` })) },
    { type: 'ext.batchSend', pageUrl: 'https://example.com/', items: [{ url: 'javascript:alert(1)' }] },
    { type: 'ext.batchSend', pageUrl: 'https://example.com/', items: [{ url: 'https://example.com/a', name: 'x'.repeat(256) }] },
    { type: 'ext.mediaCandidates', candidates: [] },
  ];
  for (const msg of bad) {
    const res = validatePageMessage(msg);
    assert.equal(res.ok, false, JSON.stringify(msg));
  }
});

test('click-net messages: ext.takeoverClick requires a valid http(s) URL and bounded fields', () => {
  assert.deepEqual(validateContentMessage({ type: 'ext.takeoverClick', url: 'https://example.com/a.zip' }), {
    ok: true, type: 'ext.takeoverClick', url: 'https://example.com/a.zip', pageUrl: '', filename: '', linkText: '',
  });
  const ok = validateContentMessage({ type: 'ext.takeoverClick', url: 'https://example.com/a.zip', pageUrl: 'https://example.com/', filename: 'x.zip', linkText: 'Download' });
  assert.equal(ok.ok, true);
  assert.equal(ok.pageUrl, 'https://example.com/');
  assert.equal(validateContentMessage({ type: 'ext.takeoverClick', url: 'file:///C:/a.zip' }).ok, false);
  // Shape only: loopback/private host blocking is enforced by the background address guard.
  assert.equal(validateContentMessage({ type: 'ext.takeoverClick', url: 'http://localhost/a.zip' }).ok, true);
  assert.equal(validateContentMessage({ type: 'ext.takeoverClick', url: 'data:text/plain,hi' }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.takeoverClick', url: 'https://example.com/a.zip', pageUrl: 'bad' }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.takeoverClick', url: 'https://example.com/a.zip', filename: 'x'.repeat(300) }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.takeoverClick', url: 'https://example.com/a.zip', linkText: 5 }).ok, false);
});
