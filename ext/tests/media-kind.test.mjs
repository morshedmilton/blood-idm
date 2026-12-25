import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyCandidate, isMediaKind, MEDIA_KINDS } from '../src/core/media-kind.js';

test('media kind vectors (T-FR25-AC3 + FR-43)', () => {
  const vectors = [
    ['https://example.com/a.m3u8', '', null, 'hls'],
    ['https://example.com/a', 'application/vnd.apple.mpegurl', null, 'hls'],
    ['https://example.com/a.m3u8?token=x', '', null, 'hls'],
    ['https://example.com/a.mpd', '', null, 'dash'],
    ['https://example.com/a', 'application/dash+xml', null, 'dash'],
    ['https://example.com/a', 'video/mp4', null, 'video'],
    ['https://example.com/a', 'audio/mpeg', null, 'audio'],
    ['https://example.com/a.mp4', 'application/octet-stream', null, 'video'],
    ['https://example.com/a.ts', 'video/mp2t', null, 'video'],
    ['https://example.com/a.webm', 'application/octet-stream', null, 'video'],
    ['https://example.com/a.m3u8', 'text/html', null, null],
    ['https://example.com/a.zip', '', null, null],
    ['https://example.com/a.pdf', '', null, null],
    ['https://example.com/img.png', '', null, null],
    ['https://example.com/page?file=a.m3u8', 'text/html', null, null],
  ];
  for (const [url, contentType, elementTag, want] of vectors) {
    assert.equal(classifyCandidate({ url, contentType, elementTag }), want, `${url} ${contentType}`);
  }
});

test('DOM element tags classify stream URLs and manifest URLs', () => {
  assert.equal(classifyCandidate({ url: 'https://example.com/stream', elementTag: 'video' }), 'video');
  assert.equal(classifyCandidate({ url: 'https://example.com/stream', elementTag: 'audio' }), 'audio');
  assert.equal(classifyCandidate({ url: 'https://example.com/live.m3u8', elementTag: 'video' }), 'hls');
  assert.equal(classifyCandidate({ url: 'https://example.com/live.mpd', elementTag: 'audio' }), 'dash');
  assert.equal(classifyCandidate({ url: 'https://example.com/stream', elementTag: null }), null);
  assert.equal(classifyCandidate({ url: 'https://example.com/a', contentType: 'video/mp4; codecs="avc1"', elementTag: null }), 'video');
  assert.equal(classifyCandidate({ url: 'https://example.com/a', contentType: 'AUDIO/MPEG', elementTag: null }), 'audio');
  assert.equal(classifyCandidate({ url: 'https://example.com/a', contentType: 'text/html; charset=utf-8', elementTag: 'video' }), null);
  assert.equal(classifyCandidate({}), null);
});

test('isMediaKind accepts only the four protocol kinds', () => {
  assert.deepEqual(MEDIA_KINDS, ['video', 'audio', 'hls', 'dash']);
  for (const k of MEDIA_KINDS) assert.equal(isMediaKind(k), true);
  assert.equal(isMediaKind('media'), false);
  assert.equal(isMediaKind('image'), false);
  assert.equal(isMediaKind(''), false);
});
