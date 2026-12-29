// YouTube format listing (T1c): turns a compact playerResponse into honest menu groups.
// Pure functions only. No fake MP3 labels: the codec and container come from mimeType.
// Merge ceiling: this build cannot merge separate DASH video+audio streams, so video-only
// streams above 1080p are deliberately not offered (never a broken 4K button).
import { handoffAllowed } from './url-guard.js';
import { cleanFilename } from './handoff.js';

export const MAX_SILENT_VIDEO_HEIGHT = 1080;
export const MAX_PAYLOAD_FORMATS = 96;
export const MAX_TITLE_CHARS = 140;

const MIME_RE = /^([a-z]+)\/([a-z0-9.+-]+)/;

function parseMime(raw) {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  const mt = s.match(MIME_RE);
  const type = mt ? mt[1] : '';
  const container = mt ? mt[2] : '';
  const cm = s.match(/codecs?\s*=\s*"?([^";]+)"?/);
  const codec = cm ? cm[1].trim() : '';
  return { type, container, codec };
}

function cleanCodecFirst(codec) {
  return String(codec || '').split(',')[0].trim().toLowerCase().replace(/^"|"$/g, '');
}

export function videoCodecLabel(codec) {
  const c = cleanCodecFirst(codec);
  if (c.startsWith('avc1') || c.startsWith('avc3')) return 'H.264';
  if (c.startsWith('av01')) return 'AV1';
  if (c.startsWith('vp9') || c.startsWith('vp09')) return 'VP9';
  if (c.startsWith('vp8')) return 'VP8';
  if (c.startsWith('hev1') || c.startsWith('hvc1')) return 'HEVC';
  return c ? c.split('.')[0].toUpperCase() : 'video';
}

export function audioCodecLabel(codec) {
  const c = cleanCodecFirst(codec);
  if (c.startsWith('mp4a')) return 'AAC';
  if (c.startsWith('opus')) return 'Opus';
  if (c.startsWith('vorbis')) return 'Vorbis';
  if (c.startsWith('ec-3') || c.startsWith('eac3')) return 'E-AC-3';
  if (c.startsWith('ac-3') || c.startsWith('ac3')) return 'AC-3';
  if (c.startsWith('mp3') || c === 'mpeg') return 'MP3';
  if (c.startsWith('flac')) return 'FLAC';
  return c ? c.split('.')[0].toUpperCase() : 'audio';
}

export function formatBytes(n) {
  if (typeof n !== 'number' || !Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1048576) return (n / 1024).toFixed(n < 10240 ? 1 : 0) + ' KB';
  if (n < 1073741824) return (n / 1048576).toFixed(n < 104857600 ? 1 : 0) + ' MB';
  return (n / 1073741824).toFixed(2) + ' GB';
}

function bitrateKbps(bitrate) {
  if (typeof bitrate !== 'number' || !Number.isFinite(bitrate) || bitrate <= 0) return null;
  return Math.round(bitrate / 1000);
}

function parseHeight(f) {
  if (typeof f.height === 'number' && Number.isFinite(f.height) && f.height > 0) return Math.round(f.height);
  const m = typeof f.qualityLabel === 'string' ? f.qualityLabel.match(/^(\d+)p/i) : null;
  return m ? Number(m[1]) : null;
}

function qualityText(f, height) {
  if (typeof f.qualityLabel === 'string' && f.qualityLabel.trim()) return f.qualityLabel.trim();
  if (height) return height + 'p';
  return '';
}

function audioExt(container) {
  if (container === 'mp4') return 'm4a';
  if (container === 'mpeg' || container === 'mp3') return 'mp3';
  if (container === 'webm') return 'webm';
  return container || 'audio';
}

function videoExt(container) {
  return container === 'webm' ? 'webm' : container === 'mp4' ? 'mp4' : (container || 'mp4');
}

export function safeTitle(raw, fallback = 'video') {
  let t = typeof raw === 'string' ? raw.replace(/\s+/g, ' ').trim() : '';
  if (t.length > MAX_TITLE_CHARS) t = t.slice(0, MAX_TITLE_CHARS).trim();
  t = cleanFilename(t) || '';
  return t || fallback;
}

function baseName(title) {
  return safeTitle(title).replace(/\.[a-z0-9]{1,5}$/i, '').trim() || 'video';
}

function buildItem(f, kind, opts) {
  const mime = parseMime(f.mimeType);
  const height = parseHeight(f);
  const q = qualityText(f, height);
  const kbps = bitrateKbps(f.bitrate);
  const sizeText = formatBytes(f.contentLength);
  const base = opts.base;
  let label;
  let ext;
  let filename;
  let suffix;
  if (kind === 'audio') {
    const extKind = audioExt(mime.container);
    ext = '.' + extKind;
    const codecName = audioCodecLabel(mime.codec);
    const containerName = extKind === 'm4a' ? 'M4A' : extKind === 'webm' ? 'WebM' : extKind.toUpperCase();
    label = 'Audio only — ' + containerName + ' (' + codecName + ')' + (kbps ? ' · ' + kbps + ' kbps' : '');
    suffix = 'audio ' + (kbps ? kbps + 'kbps ' : '') + containerName;
  } else if (kind === 'video-audio') {
    ext = '.' + videoExt(mime.container);
    label = (q ? q + ' ' : '') + ext.slice(1).toUpperCase() + ' (' + videoCodecLabel(mime.codec) + ') — video + audio';
    suffix = q || 'video';
  } else {
    ext = '.' + videoExt(mime.container);
    label = (q ? q + ' ' : '') + ext.slice(1).toUpperCase() + ' (' + videoCodecLabel(mime.codec) + ') — video only (no audio)';
    suffix = (q || 'video') + ' silent';
  }
  if (sizeText) label += ' · ' + sizeText;
  filename = cleanFilename(base + ' [' + suffix + ']' + ext) || base + ext;
  return {
    id: 'yt-' + String(f.itag) + '-' + kind,
    itag: Number.isInteger(f.itag) ? f.itag : null,
    kind,
    url: f.url,
    mimeType: typeof f.mimeType === 'string' ? f.mimeType.slice(0, 127) : '',
    label,
    filename,
    height,
    qualityLabel: q,
    bitrate: typeof f.bitrate === 'number' ? f.bitrate : null,
    size: typeof f.contentLength === 'number' && Number.isFinite(f.contentLength) && f.contentLength >= 0 ? Math.round(f.contentLength) : null,
  };
}

function pickFormats(payload) {
  const sd = payload && typeof payload === 'object' && payload.streamingData && typeof payload.streamingData === 'object' ? payload.streamingData : null;
  if (!sd) return { muxed: [], video: [], audio: [], cipherSkipped: 0, missingUrl: 0, sabr: false, live: false };
  const list = (arr) => (Array.isArray(arr) ? arr.slice(0, MAX_PAYLOAD_FORMATS) : []);
  const muxed = [];
  const video = [];
  const audio = [];
  let cipherSkipped = 0;
  let missingUrl = 0;
  const add = (f, kind) => {
    if (!f || typeof f !== 'object') return;
    if (typeof f.url !== 'string' || !handoffAllowed(f.url)) {
      if (typeof f.signatureCipher === 'string' && f.signatureCipher.length > 0) cipherSkipped += 1;
      else missingUrl += 1;
      return;
    }
    const item = { f, kind };
    if (kind === 'audio') audio.push(item);
    else if (kind === 'video') video.push(item);
    else muxed.push(item);
  };
  for (const f of list(sd.formats)) {
    if (!f || typeof f !== 'object') continue;
    const mime = parseMime(f.mimeType);
    if (mime.type === 'audio') add(f, 'audio');
    else if (mime.type === 'video') add(f, 'video-audio');
  }
  for (const f of list(sd.adaptiveFormats)) {
    if (!f || typeof f !== 'object') continue;
    const mime = parseMime(f.mimeType);
    if (mime.type === 'audio') add(f, 'audio');
    else if (mime.type === 'video') add(f, 'video');
  }
  return {
    muxed, video, audio, cipherSkipped, missingUrl,
    sabr: sd.serverAbr === true,
    live: sd.isLive === true || payload.isLive === true,
  };
}

function dedupe(items) {
  const best = new Map();
  for (const x of items) {
    const key = (Number.isInteger(x.f.itag) ? x.f.itag : '') + ':' + x.kind;
    const prev = best.get(key);
    if (!prev) { best.set(key, x); continue; }
    const prevBr = typeof prev.f.bitrate === 'number' ? prev.f.bitrate : 0;
    const curBr = typeof x.f.bitrate === 'number' ? x.f.bitrate : 0;
    if (curBr > prevBr) best.set(key, x);
  }
  return [...best.values()];
}

/// Builds the overlay menu listing from a compact YouTube player response.
export function buildYouTubeListing(payload, { pageTitle = '' } = {}) {
  const notes = [];
  const groups = [];
  const videoId = payload && payload.videoDetails && typeof payload.videoDetails.videoId === 'string' ? payload.videoDetails.videoId : '';
  const title = (payload && payload.videoDetails && typeof payload.videoDetails.title === 'string' && payload.videoDetails.title.trim())
    ? payload.videoDetails.title.trim()
    : (typeof pageTitle === 'string' && pageTitle.trim()) || 'YouTube video';
  const status = payload && payload.playabilityStatus && typeof payload.playabilityStatus === 'object' ? payload.playabilityStatus : null;
  const statusName = status && typeof status.status === 'string' ? status.status : '';
  if (statusName && statusName !== 'OK') {
    const reason = status && typeof status.reason === 'string' && status.reason.trim() ? status.reason.trim() : statusName;
    return { ok: true, videoId, title, groups: [], notes: ['Video unavailable: ' + reason] };
  }
  const picked = pickFormats(payload);
  if (picked.live) {
    return { ok: true, videoId, title, groups: [], notes: ['Live streams cannot be downloaded by this build.'] };
  }
  if (picked.muxed.length === 0 && picked.video.length === 0 && picked.audio.length === 0) {
    if (picked.sabr || picked.missingUrl > 0) notes.push('YouTube is delivering this video through its SABR streaming protocol; no direct download URL is exposed to the page. Direct video and audio downloads are unavailable for this video.');
    else if (picked.cipherSkipped > 0) notes.push('This video only exposes signature-protected streams; no direct format is available.');
    else notes.push('This page offers no downloadable streams (it may be live, DRM-protected or members-only).');
    return { ok: true, videoId, title, groups: [], notes };
  }
  const base = baseName(title);
  const opts = { base };

  const muxedItems = dedupe(picked.muxed)
    .map((x) => buildItem(x.f, 'video-audio', opts))
    .sort((a, b) => (b.height || 0) - (a.height || 0) || (b.bitrate || 0) - (a.bitrate || 0));
  if (muxedItems.length > 0) groups.push({ key: 'video-audio', title: 'Video + audio', items: muxedItems.slice(0, 24) });

  const videoAll = dedupe(picked.video).map((x) => buildItem(x.f, 'video', opts));
  const silent = videoAll
    .filter((x) => !x.height || x.height <= MAX_SILENT_VIDEO_HEIGHT)
    .sort((a, b) => (b.height || 0) - (a.height || 0) || (b.bitrate || 0) - (a.bitrate || 0));
  if (silent.length > 0) groups.push({ key: 'video-only', title: 'Video only (silent)', items: silent.slice(0, 24) });
  const omittedHigh = videoAll
    .filter((x) => x.height && x.height > MAX_SILENT_VIDEO_HEIGHT)
    .map((x) => x.qualityLabel || (x.height + 'p'));
  if (omittedHigh.length > 0) {
    const labels = [...new Set(omittedHigh)].sort((a, b) => parseInt(b, 10) - parseInt(a, 10));
    notes.push(labels.join(', ') + ' exist only as separate video streams. Merging audio is not available in this build, so those formats are not offered.');
  }

  const audioItems = dedupe(picked.audio)
    .map((x) => buildItem(x.f, 'audio', opts))
    .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0));
  if (audioItems.length > 0) groups.push({ key: 'audio', title: 'Audio only (no MP3 transcode)', items: audioItems.slice(0, 24) });

  if (muxedItems.length === 0) {
    notes.unshift('No single-file video + audio stream is offered by this page; silent video and audio-only streams are listed separately.');
  }
  if (picked.cipherSkipped > 0) {
    notes.push(picked.cipherSkipped + ' format(s) use signature protection and were skipped.');
  }
  if (picked.sabr || picked.missingUrl > 0) {
    notes.push('Some formats use YouTube\'s SABR streaming protocol and have no direct URL; only the direct formats above are listed.');
  }
  return { ok: true, videoId, title, groups, notes };
}

export function isYouTubeHost(hostname) {
  const h = String(hostname || '').toLowerCase();
  return h === 'youtube.com' || h === 'www.youtube.com' || h === 'm.youtube.com' || h === 'music.youtube.com' ||
    h === 'youtube-nocookie.com' || h === 'www.youtube-nocookie.com' || h.endsWith('.youtube.com');
}
