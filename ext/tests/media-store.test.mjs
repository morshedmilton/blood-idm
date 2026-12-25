import test from 'node:test';
import assert from 'node:assert/strict';
import { createMediaStore } from '../src/core/media-store.js';
import { classifyCandidate } from '../src/core/media-kind.js';
import { buildMediaDownloadRecord, buildMediaFoundParams } from '../src/core/media.js';

test('FR-43: candidates are deduplicated per tab and listed in order', () => {
  const store = createMediaStore();
  const page = 'https://example.com/page';
  const a = store.add(1, page, { url: 'https://example.com/v.mp4', kind: 'video', title: 'Video' });
  const b = store.add(1, page, { url: 'https://example.com/a.mp3', kind: 'audio', title: 'Audio' });
  const dup = store.add(1, page, { url: 'https://example.com/v.mp4', kind: 'video', title: 'Video' });
  const c = store.add(1, page, { url: 'https://cdn.example.com/live.m3u8', kind: 'hls', title: 'Live', mime: 'application/vnd.apple.mpegurl' });
  assert.equal(a.added, true);
  assert.equal(b.added, true);
  assert.equal(dup.added, false);
  assert.equal(c.added, true);
  assert.equal(store.count(1), 3);
  assert.deepEqual(store.list(1).map((x) => [x.url, x.kind, x.host]), [
    ['https://example.com/v.mp4', 'video', 'example.com'],
    ['https://example.com/a.mp3', 'audio', 'example.com'],
    ['https://cdn.example.com/live.m3u8', 'hls', 'cdn.example.com'],
  ]);
  // a manifest kind upgrades a previously generic element kind on the same URL
  const upgrade = store.add(2, page, { url: 'https://example.com/stream', kind: 'video' });
  assert.equal(upgrade.added, true);
  const up2 = store.add(2, page, { url: 'https://example.com/stream', kind: 'hls' });
  assert.equal(up2.added, false);
  assert.equal(store.list(2)[0].kind, 'hls');
});

test('FR-43 AC3: navigating a tab resets its candidates; removing a tab drops them', () => {
  const store = createMediaStore();
  store.add(1, 'https://example.com/a', { url: 'https://example.com/v.mp4', kind: 'video' });
  store.add(1, 'https://example.com/a', { url: 'https://example.com/live.m3u8', kind: 'hls' });
  assert.equal(store.count(1), 2);
  store.reset(1, 'https://example.com/b');
  assert.equal(store.count(1), 0);
  store.add(1, 'https://example.com/b', { url: 'https://example.com/next.mp4', kind: 'video' });
  assert.deepEqual(store.list(1).map((x) => x.url), ['https://example.com/next.mp4']);
  store.remove(1);
  assert.equal(store.count(1), 0);
});

test('FR-45: media entries on blocked addresses, non-media kinds and bad schemes are rejected', () => {
  const store = createMediaStore();
  assert.equal(store.add(1, 'https://example.com/p', { url: 'http://localhost/v.mp4', kind: 'video' }), null);
  assert.equal(store.add(1, 'https://example.com/p', { url: 'http://192.168.1.5/v.mp4', kind: 'video' }), null);
  assert.equal(store.add(1, 'https://example.com/p', { url: 'blob:https://example.com/uuid', kind: 'video' }), null);
  assert.equal(store.add(1, 'https://example.com/p', { url: 'https://example.com/v.mp4', kind: 'image' }), null);
  assert.equal(store.add(1, 'https://example.com/p', { url: '', kind: 'video' }), null);
  assert.equal(store.count(1), 0);
});

test('per-tab bound and mediaId bookkeeping', () => {
  const store = createMediaStore({ maxPerTab: 2 });
  assert.equal(store.add(1, 'https://example.com', { url: 'https://example.com/1.mp4', kind: 'video' }).added, true);
  assert.equal(store.add(1, 'https://example.com', { url: 'https://example.com/2.mp4', kind: 'video' }).added, true);
  assert.equal(store.add(1, 'https://example.com', { url: 'https://example.com/3.mp4', kind: 'video' }), null);
  assert.equal(store.count(1), 2);
  store.setMediaId(1, 'https://example.com/1.mp4', 'm1');
  assert.equal(store.list(1)[0].mediaId, 'm1');
  assert.equal(store.tabs().length, 1);
});

test('media kind classification of DOM + network candidates feeds the store', () => {
  const store = createMediaStore();
  const dom = [
    { url: 'https://example.com/video.mp4', tag: 'video' },
    { url: 'https://example.com/sound', tag: 'audio' },
  ];
  for (const c of dom) {
    const kind = classifyCandidate({ url: c.url, contentType: '', elementTag: c.tag });
    store.add(1, 'https://example.com/page', { url: c.url, kind });
  }
  const net = [
    { url: 'https://example.com/video.m3u8' },
    { url: 'https://example.com/manifest.mpd' },
  ];
  for (const c of net) {
    const kind = classifyCandidate({ url: c.url, contentType: 'application/octet-stream', elementTag: null });
    store.add(1, 'https://example.com/page', { url: c.url, kind });
  }
  assert.deepEqual(store.list(1).map((x) => x.kind), ['video', 'audio', 'hls', 'dash']);
});

test('media.found params carry the URL, page, kind, optional metadata and host-only cookies', () => {
  const params = buildMediaFoundParams({
    url: 'https://cdn.example.com/live.m3u8',
    pageUrl: 'https://example.com/watch',
    kind: 'hls',
    title: 'T'.repeat(300),
    mime: 'M'.repeat(200),
    size: 1234,
    userAgent: 'TestUA/1.0',
    cookieList: [
      { name: 'cid', value: '1', domain: 'cdn.example.com' },
      { name: 'other', value: '2', domain: 'example.com' },
      { name: 'foreign', value: '3', domain: 'elsewhere.test' },
    ],
  });
  assert.equal(params.url, 'https://cdn.example.com/live.m3u8');
  assert.equal(params.pageUrl, 'https://example.com/watch');
  assert.equal(params.kind, 'hls');
  assert.equal(params.title.length, 256);
  assert.equal(params.mime.length, 127);
  assert.equal(params.size, 1234);
  assert.deepEqual(params.headers, { 'User-Agent': 'TestUA/1.0' });
  // parent-domain cookies that apply to the host are kept; cookies for other domains are not
  assert.deepEqual(params.cookies, [{ name: 'cid', value: '1' }, { name: 'other', value: '2' }]);
  assert.equal(buildMediaFoundParams({ url: 'http://localhost/v.mp4', pageUrl: 'https://example.com/p', kind: 'video' }), null);
  assert.equal(buildMediaFoundParams({ url: 'https://example.com/v.mp4', pageUrl: 'file:///C:/p', kind: 'video' }), null);
  assert.equal(buildMediaFoundParams({ url: 'https://example.com/v.mp4', pageUrl: 'https://example.com/p', kind: 'nope' }), null);
  const minimal = buildMediaFoundParams({ url: 'https://example.com/v.mp4', pageUrl: 'https://example.com/p', kind: 'video', size: -5, cookieList: [] });
  assert.equal(minimal.size, undefined);
  assert.equal(minimal.headers, undefined);
  assert.equal(minimal.cookies, undefined);
});

test('popup Download records carry entry URL, referer, cookies and User-Agent', () => {
  const rec = buildMediaDownloadRecord({
    url: 'https://cdn.example.com/v.mp4',
    pageUrl: 'https://example.com/page#frag',
    userAgent: 'TestUA/1.0',
    cookieList: [
      { name: 'cid', value: '1', domain: '.cdn.example.com' },
      { name: 'foreign', value: '2', domain: 'elsewhere.test' },
    ],
  });
  assert.deepEqual(rec, {
    url: 'https://cdn.example.com/v.mp4',
    referer: 'https://example.com/page',
    cookies: [{ name: 'cid', value: '1' }],
    headers: { 'User-Agent': 'TestUA/1.0' },
    start: true,
  });
  assert.equal(buildMediaDownloadRecord({ url: 'http://127.0.0.1/v.mp4', pageUrl: 'https://example.com/p' }), null);
});
