// Media candidate classification (FR-43): video / audio / hls / dash from URL, content type and DOM tag.

export const MEDIA_KINDS = ['video', 'audio', 'hls', 'dash'];

const HLS_MIMES = new Set([
  'application/vnd.apple.mpegurl',
  'application/x-mpegurl',
  'audio/mpegurl',
  'audio/x-mpegurl',
]);
const DASH_MIMES = new Set(['application/dash+xml']);
const VIDEO_EXTS = ['.mp4', '.m4v', '.webm', '.mov', '.mkv', '.ogv', '.ts', '.m2ts', '.avi', '.flv', '.wmv', '.3gp'];
const AUDIO_EXTS = ['.mp3', '.m4a', '.aac', '.ogg', '.oga', '.opus', '.wav', '.flac', '.weba', '.wma'];

function pathOf(url) {
  try {
    return new URL(url).pathname.toLowerCase();
  } catch {
    return '';
  }
}

function extKind(path) {
  if (VIDEO_EXTS.some((e) => path.endsWith(e))) return 'video';
  if (AUDIO_EXTS.some((e) => path.endsWith(e))) return 'audio';
  return null;
}

/// Classifies one candidate; returns a MEDIA_KINDS entry or null when it is not media.
export function classifyCandidate({ url, contentType, elementTag } = {}) {
  const rawMime = typeof contentType === 'string' ? contentType.trim().toLowerCase() : '';
  const mime = rawMime.split(';')[0].trim();
  const path = pathOf(url || '');
  const tag = elementTag === 'video' || elementTag === 'audio' ? elementTag : null;
  // An HTML document is never a media resource, even when its path ends in .m3u8/.mpd.
  if (mime === 'text/html' || mime === 'application/xhtml+xml') return null;
  if (mime) {
    if (HLS_MIMES.has(mime)) return 'hls';
    if (DASH_MIMES.has(mime)) return 'dash';
    if (mime.startsWith('video/')) return 'video';
    if (mime.startsWith('audio/')) return 'audio';
  }
  // Generic or non-media content type (or none at all): use the URL path, then the DOM element tag.
  if (path.endsWith('.m3u8')) return 'hls';
  if (path.endsWith('.mpd')) return 'dash';
  const byExt = extKind(path);
  if (byExt) return byExt;
  if (tag) return tag;
  return null;
}

export function isMediaKind(kind) {
  return MEDIA_KINDS.includes(kind);
}

/// YouTube's SABR endpoint is a POST/protobuf stream API, not a direct file URL; a plain GET fails.
export function isSabrMediaUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (!/(^|\.)googlevideo\.com$/i.test(u.hostname)) return false;
    return u.pathname.indexOf('/videoplayback') === 0 && u.searchParams.has('sabr');
  } catch {
    return false;
  }
}
