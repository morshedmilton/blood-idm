import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildYouTubeListing,
  formatBytes,
  audioCodecLabel,
  videoCodecLabel,
  isYouTubeHost,
  MAX_SILENT_VIDEO_HEIGHT,
} from '../src/core/youtube-format.js';
import { validateContentMessage } from '../src/core/protocol.js';
import { isSabrMediaUrl } from '../src/core/media-kind.js';

const U = (n) => 'https://rr1---sn-test.googlevideo.com/videoplayback?id=' + n + '&expire=9999999999';

function samplePayload() {
  return {
    videoDetails: { videoId: 'aqz-KE-bpKQ', title: 'Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film', isLive: false },
    playabilityStatus: { status: 'OK' },
    streamingData: {
      formats: [
        { itag: 18, url: U('18'), mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', bitrate: 500000, height: 360, contentLength: 1200000, qualityLabel: '360p' },
      ],
      adaptiveFormats: [
        { itag: 315, url: U('315'), mimeType: 'video/webm; codecs="vp9"', bitrate: 26529656, height: 2160, contentLength: 1468852876, qualityLabel: '2160p60' },
        { itag: 308, url: U('308'), mimeType: 'video/webm; codecs="vp9"', bitrate: 13188954, height: 1440, contentLength: 521880793, qualityLabel: '1440p60' },
        { itag: 299, url: U('299'), mimeType: 'video/mp4; codecs="avc1.64002A"', bitrate: 6731967, height: 1080, contentLength: 282209171, qualityLabel: '1080p60' },
        { itag: 136, url: U('136'), mimeType: 'video/mp4; codecs="avc1.4D401F"', bitrate: 2324822, height: 720, contentLength: 94822632, qualityLabel: '720p' },
        { itag: 136, url: U('136b'), mimeType: 'video/mp4; codecs="avc1.4D401F"', bitrate: 1000000, height: 720, contentLength: 90000000, qualityLabel: '720p' },
        { itag: 160, url: U('160'), mimeType: 'video/mp4; codecs="avc1.4D400C"', bitrate: 111324, height: 144, contentLength: 4541422, qualityLabel: '144p' },
        { itag: 140, url: U('140'), mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130992, contentLength: 10271496, audioQuality: 'AUDIO_QUALITY_MEDIUM' },
        { itag: 140, url: U('140b'), mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130990, contentLength: 10271496, audioQuality: 'AUDIO_QUALITY_MEDIUM' },
        { itag: 251, url: U('251'), mimeType: 'audio/webm; codecs="opus"', bitrate: 144306, contentLength: 10206682, audioQuality: 'AUDIO_QUALITY_MEDIUM' },
        { itag: 249, url: U('249'), mimeType: 'audio/webm; codecs="opus"', bitrate: 58390, contentLength: 3933552, audioQuality: 'AUDIO_QUALITY_LOW' },
        { itag: 258, url: U('258'), mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 389665, contentLength: 30767611, audioQuality: 'AUDIO_QUALITY_HIGH' },
        { itag: 999, signatureCipher: 's=abc&sp=sig&url=https%3A%2F%2Fexample.com%2Fx', mimeType: 'video/mp4; codecs="avc1"', bitrate: 900000, height: 480, qualityLabel: '480p' },
      ],
    },
  };
}

test('YouTube listing: groups, honest labels, dedupe and 1080p silent cap', () => {
  const listing = buildYouTubeListing(samplePayload());
  assert.equal(listing.ok, true);
  assert.equal(listing.videoId, 'aqz-KE-bpKQ');
  assert.equal(listing.title.startsWith('Big Buck Bunny'), true);
  assert.deepEqual(listing.groups.map((g) => g.key), ['video-audio', 'video-only', 'audio']);

  const muxed = listing.groups.find((g) => g.key === 'video-audio').items;
  assert.equal(muxed.length, 1);
  assert.match(muxed[0].label, /360p MP4 \(H\.264\) — video \+ audio/);
  assert.equal(muxed[0].filename, 'Big Buck Bunny 60fps 4K - Official Blender Foundation Short Film [360p].mp4');

  const silent = listing.groups.find((g) => g.key === 'video-only').items;
  assert.equal(silent.length, 3, '136 duplicate dirs keep one, 144/720/1080 kept, 2160/1440 omitted');
  assert.deepEqual(silent.map((x) => x.height), [1080, 720, 144]);
  for (const item of silent) {
    assert.match(item.label, /video only \(no audio\)/);
    assert.ok(item.height <= MAX_SILENT_VIDEO_HEIGHT);
    assert.equal(item.kind, 'video');
  }
  assert.equal(silent[1].bitrate, 2324822, 'higher-bitrate duplicate itag kept');
  assert.equal(silent[0].label.includes('269 MB'), true);
  assert.match(silent[0].label, /1080p60 MP4 \(H\.264\) — video only \(no audio\)/);

  const audio = listing.groups.find((g) => g.key === 'audio').items;
  assert.equal(audio.length, 4, '140 duplicate collapsed; 258/251/140/249 kept');
  assert.deepEqual(audio.map((x) => x.itag), [258, 251, 140, 249]);
  assert.match(audio[0].label, /^Audio only — M4A \(AAC\) · 390 kbps/);
  assert.match(audio[1].label, /^Audio only — WebM \(Opus\) · 144 kbps/);
  assert.match(audio[2].label, /^Audio only — M4A \(AAC\) · 131 kbps/);
  assert.equal(audio[0].filename.endsWith('.m4a'), true);
  assert.equal(audio[1].filename.endsWith('.webm'), true);
  assert.equal(audio[2].filename.endsWith('.m4a'), true);
  for (const item of [...muxed, ...silent, ...audio]) {
    assert.equal(/mp3/i.test(item.label), false, 'no fake MP3 labels: ' + item.label);
    assert.equal(/[\\/:*?"<>|]/.test(item.filename), false, 'filename must be safe: ' + item.filename);
    assert.equal(item.url.startsWith('https://'), true);
  }
  const notes = listing.notes.join(' ');
  assert.match(notes, /2160p60/);
  assert.match(notes, /1440p60/);
  assert.match(notes, /Merging audio is not available/);
  assert.match(notes, /signature protection/);
});

test('YouTube listing without muxed streams says so, keeps silent <=1080p and audio', () => {
  const payload = samplePayload();
  payload.streamingData.formats = [];
  const listing = buildYouTubeListing(payload);
  assert.deepEqual(listing.groups.map((g) => g.key), ['video-only', 'audio']);
  assert.match(listing.notes.join(' '), /No single-file video \+ audio stream/);
});

test('YouTube listing: unavailable, live, empty and malformed payloads are honest and never throw', () => {
  const blocked = buildYouTubeListing({ playabilityStatus: { status: 'LOGIN_REQUIRED', reason: 'Sign in to confirm you are not a bot' }, videoDetails: { title: 'T' } });
  assert.deepEqual(blocked.groups, []);
  assert.match(blocked.notes[0], /Video unavailable: Sign in/);

  const live = buildYouTubeListing({ playabilityStatus: { status: 'OK' }, streamingData: { isLive: true, formats: [] }, videoDetails: {} });
  assert.deepEqual(live.groups, []);
  assert.match(live.notes[0], /Live streams/);

  const empty = buildYouTubeListing({ playabilityStatus: { status: 'OK' }, streamingData: {}, videoDetails: { title: 'T' } }, { pageTitle: 'Page T' });
  assert.deepEqual(empty.groups, []);
  assert.match(empty.notes[0], /no downloadable streams/);

  assert.doesNotThrow(() => buildYouTubeListing(null));
  assert.doesNotThrow(() => buildYouTubeListing({ streamingData: { adaptiveFormats: [null, 1, 'x'] } }));
  const bad = buildYouTubeListing({ streamingData: { adaptiveFormats: [{ itag: 1, url: 'http://127.0.0.1/a.mp4', mimeType: 'video/mp4' }] } });
  assert.deepEqual(bad.groups, [], 'private address URLs are dropped');

  const cipherOnly = buildYouTubeListing({ streamingData: { adaptiveFormats: [{ itag: 1, signatureCipher: 's=x', mimeType: 'video/mp4', height: 720 }] } });
  assert.deepEqual(cipherOnly.groups, []);
  assert.match(cipherOnly.notes.join(' '), /signature-protected/);
});

test('codec, size and host helpers', () => {
  assert.equal(videoCodecLabel('avc1.64002A'), 'H.264');
  assert.equal(videoCodecLabel('av01.0.13M.08'), 'AV1');
  assert.equal(videoCodecLabel('vp9'), 'VP9');
  assert.equal(audioCodecLabel('mp4a.40.2'), 'AAC');
  assert.equal(audioCodecLabel('opus'), 'Opus');
  assert.equal(audioCodecLabel('mp3'), 'MP3');
  assert.equal(formatBytes(1024), '1.0 KB');
  assert.equal(formatBytes(1048576), '1.0 MB');
  assert.equal(formatBytes(282209171), '269 MB');
  for (const host of ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com']) assert.equal(isYouTubeHost(host), true);
  for (const host of ['notyoutube.com', 'youtube.com.evil.test', 'example.com', '']) assert.equal(isYouTubeHost(host), false);
});

test('SABR-only YouTube response is reported honestly and SABR URLs are never sniffed', () => {
  const listing = buildYouTubeListing({
    videoDetails: { videoId: 'aqz-KE-bpKQ', title: 'Big Buck Bunny' },
    playabilityStatus: { status: 'OK' },
    streamingData: {
      serverAbr: true,
      formats: [],
      adaptiveFormats: [
        { itag: 315, mimeType: 'video/webm; codecs="vp9"', bitrate: 26529656, height: 2160, qualityLabel: '2160p60' },
        { itag: 140, mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130992 },
      ],
    },
  });
  assert.deepEqual(listing.groups, []);
  assert.match(listing.notes[0], /SABR streaming protocol/);
  assert.match(listing.notes[0], /no direct download URL/);
  assert.equal(isSabrMediaUrl('https://rr1---sn-test.googlevideo.com/videoplayback?expire=1&sabr=1&rqh=1&sig=abc'), true);
  assert.equal(isSabrMediaUrl('https://rr1---sn-test.googlevideo.com/videoplayback?id=1&itag=140'), false);
  assert.equal(isSabrMediaUrl('https://example.com/videoplayback?sabr=1'), false);
  assert.equal(isSabrMediaUrl('not a url'), false);
});

test('content overlay messages: URL, filename and payload validation', () => {
  const okDl = validateContentMessage({ type: 'ext.overlayDownload', url: 'https://example.com/v.mp4', filename: 'v.mp4' });
  assert.equal(okDl.ok, true);
  assert.equal(okDl.filename, 'v.mp4');
  assert.equal(validateContentMessage({ type: 'ext.overlayDownload', url: 'file:///C:/x.mp4' }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.overlayDownload', url: 'javascript:alert(1)' }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.overlayDownload', url: 'https://example.com/a', filename: 'a'.repeat(256) }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.overlayDownload', url: 'https://example.com/a', filename: 'bad\nname' }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.overlayDownload', url: 'https://example.com/a', filename: 5 }).ok, false);

  assert.deepEqual(validateContentMessage({ type: 'ext.getPageMedia' }), { ok: true, type: 'ext.getPageMedia' });

  const raw = samplePayload();
  raw.videoDetails.title = 'X'.repeat(500);
  const fmt = validateContentMessage({ type: 'ext.overlayFormats', payload: raw });
  assert.equal(fmt.ok, true);
  assert.equal(fmt.payload.videoDetails.title.length, 256);
  assert.equal(fmt.payload.streamingData.adaptiveFormats.length, 12);
  const cipherFmt = fmt.payload.streamingData.adaptiveFormats.find((f) => f.itag === 999);
  assert.equal(cipherFmt.signatureCipher, '1');
  assert.equal('url' in cipherFmt, false);
  const filtered = validateContentMessage({ type: 'ext.overlayFormats', payload: { streamingData: { adaptiveFormats: [{ itag: 1, url: 'javascript:x', mimeType: 'video/mp4' }] } } });
  assert.equal(filtered.ok, true);
  assert.equal('url' in filtered.payload.streamingData.adaptiveFormats[0], false);
  assert.equal(validateContentMessage({ type: 'ext.overlayFormats', payload: null }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.overlayFormats', payload: { videoDetails: {} } }).ok, false);
  assert.equal(validateContentMessage({ type: 'ext.overlayFormats', payload: 'x' }).ok, false);
});
