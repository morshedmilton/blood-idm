// Message schema validation for nmh-protocol v1 (§4, §6, §6.6, §6.9) and the extension's
// internal messages (FR-45 AC1). Pure functions; no browser APIs.

export const PROTOCOL_VERSION = 1;
export const MAX_SAFE_INT = 9007199254740991;
export const MAX_BATCH_ITEMS = 200;
export const MEDIA_KINDS = ['video', 'audio', 'hls', 'dash'];

export const DENY_HEADERS = new Set([
  'host',
  'content-length',
  'range',
  'if-range',
  'connection',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'cookie',
  'referer',
  'accept-encoding',
]);

const TOKEN_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/;
const SETTINGS_KEY_RE = /^[a-z][a-z0-9_.]{0,63}$/;
const FILENAME_RE = /^[^/\\:*?"<>|\x00-\x1f\x7f]{1,255}$/;
const CTL_RE = /[\x00-\x1f\x7f]/;

export function isPlainObject(v) {
  return v !== null && typeof v === 'object' && !Array.isArray(v);
}

function bad(reason) {
  return { ok: false, reason };
}

function validId(id) {
  if (typeof id === 'string') return id.length >= 1 && id.length <= 64;
  if (typeof id === 'number') return Number.isInteger(id) && id >= 0 && id <= MAX_SAFE_INT;
  return false;
}

function validHttpUrl(v) {
  if (typeof v !== 'string' || v.length < 1 || v.length > 8192) return false;
  if (/[\r\n\0]/.test(v)) return false;
  try {
    const u = new URL(v);
    return (u.protocol === 'http:' || u.protocol === 'https:') && u.hostname.length > 0;
  } catch {
    return false;
  }
}

function validHeaders(h) {
  if (!isPlainObject(h)) return false;
  const names = Object.keys(h);
  if (names.length > 64) return false;
  for (const name of names) {
    if (name.length < 1 || name.length > 64 || !TOKEN_RE.test(name)) return false;
    if (DENY_HEADERS.has(name.toLowerCase())) return false;
    const value = h[name];
    if (typeof value !== 'string' || value.length > 4096) return false;
    if (!/^[\t\x20-\x7e]*$/.test(value)) return false;
  }
  return true;
}

function validCookies(c) {
  if (!Array.isArray(c) || c.length > 500) return false;
  for (const e of c) {
    if (!isPlainObject(e)) return false;
    if (typeof e.name !== 'string' || e.name.length < 1 || e.name.length > 128 || !TOKEN_RE.test(e.name)) return false;
    if (typeof e.value !== 'string' || e.value.length > 4096 || /[;\r\n\0]/.test(e.value)) return false;
  }
  return true;
}

function validName(v) {
  return typeof v === 'string' && v.length >= 1 && v.length <= 64 && !CTL_RE.test(v);
}

/// Validates one message against the nmh-protocol §4 envelope.
export function validateEnvelope(msg) {
  if (!isPlainObject(msg)) return bad('not an object');
  if (!Number.isInteger(msg.v) || msg.v !== PROTOCOL_VERSION) return bad('v must be 1');
  if (msg.type === 'request') {
    if (!validId(msg.id)) return bad('invalid id');
    if (typeof msg.method !== 'string' || msg.method.length === 0) return bad('method missing');
    if (msg.params !== undefined && !isPlainObject(msg.params)) return bad('params must be an object');
    return { ok: true, kind: 'request', id: msg.id, method: msg.method, params: msg.params || {} };
  }
  if (msg.type === 'response') {
    if (!validId(msg.id)) return bad('invalid id');
    if (typeof msg.ok !== 'boolean') return bad('ok missing');
    if (msg.ok) {
      if (!isPlainObject(msg.result)) return bad('result must be an object');
      return { ok: true, kind: 'response', id: msg.id, success: true, result: msg.result };
    }
    if (!isPlainObject(msg.error) || typeof msg.error.code !== 'string' || typeof msg.error.message !== 'string') {
      return bad('error shape');
    }
    if (msg.error.data !== undefined && !isPlainObject(msg.error.data)) return bad('error.data must be an object');
    return { ok: true, kind: 'response', id: msg.id, success: false, error: msg.error };
  }
  if (msg.type === 'event') {
    if (typeof msg.event !== 'string' || msg.event.length === 0) return bad('event missing');
    if (!isPlainObject(msg.data)) return bad('data must be an object');
    return { ok: true, kind: 'event', event: msg.event, data: msg.data };
  }
  return bad('unknown type');
}

/// Builds a §4 request envelope.
export function buildRequest(id, method, params = {}) {
  return { v: PROTOCOL_VERSION, id, type: 'request', method, params };
}

/// §6.2 hello params: { client: { name: 1..32, version: 1..32 } }.
export function validateHelloParams(params) {
  if (!isPlainObject(params) || !isPlainObject(params.client)) return bad('client missing');
  const { name, version } = params.client;
  if (typeof name !== 'string' || name.length < 1 || name.length > 32) return bad('client.name');
  if (typeof version !== 'string' || version.length < 1 || version.length > 32) return bad('client.version');
  return { ok: true };
}

/// §6.1 DownloadRequest validation (unknown fields are ignored per §4/§12).
export function validateDownloadRequest(req) {
  if (!isPlainObject(req)) return bad('not an object');
  if (!validHttpUrl(req.url)) return bad('url');
  if (req.filename !== undefined) {
    if (typeof req.filename !== 'string' || !FILENAME_RE.test(req.filename) || req.filename === '.' || req.filename === '..') return bad('filename');
  }
  if (req.headers !== undefined && !validHeaders(req.headers)) return bad('headers');
  if (req.cookies !== undefined && !validCookies(req.cookies)) return bad('cookies');
  if (req.referer !== undefined && !validHttpUrl(req.referer)) return bad('referer');
  if (req.category !== undefined && !validName(req.category)) return bad('category');
  if (req.queue !== undefined && !validName(req.queue)) return bad('queue');
  if (req.start !== undefined && typeof req.start !== 'boolean') return bad('start');
  return { ok: true };
}

/// §6.6 media.found params.
export function validateMediaFoundParams(params) {
  if (!isPlainObject(params)) return bad('not an object');
  if (!validHttpUrl(params.url)) return bad('url');
  if (!validHttpUrl(params.pageUrl)) return bad('pageUrl');
  if (!MEDIA_KINDS.includes(params.kind)) return bad('kind');
  if (params.title !== undefined && (typeof params.title !== 'string' || params.title.length > 256)) return bad('title');
  if (params.mime !== undefined && (typeof params.mime !== 'string' || params.mime.length > 127)) return bad('mime');
  if (params.size !== undefined && (typeof params.size !== 'number' || !Number.isInteger(params.size) || params.size < 0)) return bad('size');
  if (params.headers !== undefined && !validHeaders(params.headers)) return bad('headers');
  if (params.cookies !== undefined && !validCookies(params.cookies)) return bad('cookies');
  return { ok: true };
}

/// §6.9 settings.get params (optional keys: 1..64 Key values).
export function validateSettingsGetParams(params) {
  if (!isPlainObject(params)) return bad('not an object');
  if (params.keys === undefined) return { ok: true };
  if (!Array.isArray(params.keys) || params.keys.length < 1) return bad('keys');
  if (params.keys.length > 64) return bad('keys');
  for (const k of params.keys) {
    if (typeof k !== 'string' || !SETTINGS_KEY_RE.test(k)) return bad('keys');
  }
  return { ok: true };
}

/// Message sent by a content script to the background (FR-45 AC1): only known types and schemas.
export function validateContentMessage(msg) {
  if (!isPlainObject(msg) || typeof msg.type !== 'string') return { ok: false, error: 'E_BAD_SCHEMA' };
  if (msg.type === 'ext.mediaCandidates') {
    if (!Array.isArray(msg.candidates) || msg.candidates.length > 100) return { ok: false, error: 'E_BAD_SCHEMA' };
    const candidates = [];
    for (const c of msg.candidates) {
      if (!isPlainObject(c)) return { ok: false, error: 'E_BAD_SCHEMA' };
      if (typeof c.url !== 'string' || c.url.length < 1 || c.url.length > 8192) return { ok: false, error: 'E_BAD_SCHEMA' };
      if (c.tag !== 'video' && c.tag !== 'audio') return { ok: false, error: 'E_BAD_SCHEMA' };
      if (c.title !== undefined && (typeof c.title !== 'string' || c.title.length > 256)) return { ok: false, error: 'E_BAD_SCHEMA' };
      candidates.push({ url: c.url, tag: c.tag, title: c.title || '' });
    }
    return { ok: true, type: msg.type, candidates };
  }
  if (msg.type === 'ext.takeoverClick') {
    if (!validHttpUrl(msg.url)) return { ok: false, error: 'E_BAD_SCHEMA' };
    if (msg.pageUrl !== undefined && !validHttpUrl(msg.pageUrl)) return { ok: false, error: 'E_BAD_SCHEMA' };
    if (msg.filename !== undefined && (typeof msg.filename !== 'string' || msg.filename.length > 255)) return { ok: false, error: 'E_BAD_SCHEMA' };
    if (msg.linkText !== undefined && (typeof msg.linkText !== 'string' || msg.linkText.length > 120)) return { ok: false, error: 'E_BAD_SCHEMA' };
    return {
      ok: true,
      type: msg.type,
      url: msg.url,
      pageUrl: typeof msg.pageUrl === 'string' ? msg.pageUrl : '',
      filename: typeof msg.filename === 'string' ? msg.filename : '',
      linkText: typeof msg.linkText === 'string' ? msg.linkText : '',
    };
  }
  if (msg.type === 'ext.overlayDownload') {
    if (!validHttpUrl(msg.url)) return { ok: false, error: 'E_BAD_SCHEMA' };
    let filename = '';
    if (msg.filename !== undefined) {
      if (typeof msg.filename !== 'string' || msg.filename.length > 255 || CTL_RE.test(msg.filename)) return { ok: false, error: 'E_BAD_SCHEMA' };
      filename = msg.filename;
    }
    return { ok: true, type: msg.type, url: msg.url, filename };
  }
  if (msg.type === 'ext.getPageMedia') {
    return { ok: true, type: msg.type };
  }
  if (msg.type === 'ext.overlayFormats') {
    if (!isPlainObject(msg.payload)) return { ok: false, error: 'E_BAD_SCHEMA' };
    const payload = sanitizeOverlayPayload(msg.payload);
    if (!payload) return { ok: false, error: 'E_BAD_SCHEMA' };
    return { ok: true, type: msg.type, payload };
  }
  return { ok: false, error: 'E_UNKNOWN_TYPE' };
}

function sanitizeOverlayFormat(f) {
  if (!isPlainObject(f)) return null;
  const out = {};
  if (typeof f.url === 'string' && validHttpUrl(f.url)) out.url = f.url;
  if (typeof f.signatureCipher === 'string' && f.signatureCipher.length > 0) out.signatureCipher = '1';
  if (typeof f.mimeType === 'string') out.mimeType = f.mimeType.slice(0, 127);
  if (typeof f.qualityLabel === 'string') out.qualityLabel = f.qualityLabel.slice(0, 32);
  if (typeof f.audioQuality === 'string') out.audioQuality = f.audioQuality.slice(0, 40);
  for (const k of ['itag', 'bitrate', 'width', 'height', 'contentLength', 'fps']) {
    if (typeof f[k] === 'number' && Number.isFinite(f[k]) && f[k] >= 0) out[k] = f[k];
  }
  if (out.itag !== undefined && !Number.isInteger(out.itag)) delete out.itag;
  return out;
}

function sanitizeOverlayPayload(p) {
  const out = { videoDetails: {}, playabilityStatus: null, streamingData: null, isLiveContent: p.isLiveContent === true };
  if (isPlainObject(p.videoDetails)) {
    const vd = {};
    if (typeof p.videoDetails.videoId === 'string') vd.videoId = p.videoDetails.videoId.slice(0, 32);
    if (typeof p.videoDetails.title === 'string') vd.title = p.videoDetails.title.slice(0, 256);
    vd.isLive = p.videoDetails.isLive === true;
    out.videoDetails = vd;
  }
  if (isPlainObject(p.playabilityStatus)) {
    out.playabilityStatus = {
      status: typeof p.playabilityStatus.status === 'string' ? p.playabilityStatus.status.slice(0, 40) : '',
      reason: typeof p.playabilityStatus.reason === 'string' ? p.playabilityStatus.reason.slice(0, 300) : '',
    };
  }
  if (isPlainObject(p.streamingData)) {
    const arr = (v) => (Array.isArray(v) ? v.slice(0, 96).map(sanitizeOverlayFormat).filter(Boolean) : []);
    out.streamingData = {
      isLive: p.streamingData.isLive === true,
      serverAbr: p.streamingData.serverAbr === true,
      formats: arr(p.streamingData.formats),
      adaptiveFormats: arr(p.streamingData.adaptiveFormats),
    };
  }
  if (!out.streamingData && !out.playabilityStatus) return null;
  return out;
}

/// Validates the reply a content script sends back for tabs.sendMessage (links / context suggestion).
export function validateContentReply(kind, reply) {
  if (kind === 'links') {
    if (!isPlainObject(reply) || !Array.isArray(reply.links) || reply.links.length > 5000) return { ok: false };
    const links = [];
    for (const l of reply.links) {
      if (!isPlainObject(l) || typeof l.url !== 'string' || l.url.length < 1 || l.url.length > 8192) return { ok: false };
      if (l.name !== undefined && (typeof l.name !== 'string' || l.name.length > 255)) return { ok: false };
      links.push(l.name !== undefined ? { url: l.url, name: l.name } : { url: l.url });
    }
    return { ok: true, links };
  }
  if (kind === 'suggestion') {
    if (!isPlainObject(reply)) return { ok: true, suggestion: {} };
    const out = {};
    for (const k of ['linkUrl', 'srcUrl']) {
      if (typeof reply[k] === 'string' && reply[k].length > 0) {
        if (reply[k].length > 8192) return { ok: false };
        out[k] = reply[k];
      }
    }
    for (const k of ['downloadAttr', 'alt', 'linkText']) {
      if (typeof reply[k] === 'string' && reply[k].length > 0) out[k] = reply[k].slice(0, 256);
    }
    return { ok: true, suggestion: out };
  }
  return { ok: false };
}

/// Message sent by an extension page (popup/confirm) to the background: only ext.batchSend.
export function validatePageMessage(msg) {
  if (!isPlainObject(msg) || typeof msg.type !== 'string') return { ok: false, error: 'E_BAD_SCHEMA' };
  if (msg.type === 'ext.batchSend') {
    if (!validHttpUrl(msg.pageUrl)) return { ok: false, error: 'E_BAD_SCHEMA' };
    if (!Array.isArray(msg.items) || msg.items.length < 1 || msg.items.length > MAX_BATCH_ITEMS) return { ok: false, error: 'E_BAD_SCHEMA' };
    const items = [];
    for (const it of msg.items) {
      if (!isPlainObject(it) || !validHttpUrl(it.url)) return { ok: false, error: 'E_BAD_SCHEMA' };
      if (it.name !== undefined && (typeof it.name !== 'string' || it.name.length > 255)) return { ok: false, error: 'E_BAD_SCHEMA' };
      items.push(it.name !== undefined ? { url: it.url, name: it.name } : { url: it.url });
    }
    return { ok: true, type: msg.type, pageUrl: msg.pageUrl, items };
  }
  return { ok: false, error: 'E_UNKNOWN_TYPE' };
}
