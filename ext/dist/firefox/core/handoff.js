// Hand-off record builder (FR-41, FR-42, FR-45): turns browser-side data into an nmh-protocol
// §6.1 DownloadRequest, dropping blocked addresses, foreign cookies and non-allow-listed headers.
import { handoffAllowed, stripFragment, parseHandoffUrl } from './url-guard.js';
import { cookiesForHost } from './cookies.js';

export const MAX_URL_CHARS = 8192;
export const MAX_FILENAME_CHARS = 255;

const HEADER_DENY = new Set([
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
const HEADER_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,64}$/;

/// Sanitizes a suggested file name to the nmh-protocol Filename type (no separators, no control chars).
export function cleanFilename(raw) {
  if (typeof raw !== 'string') return null;
  // Use the last path segment when the browser supplies a full path.
  let name = raw.split(/[\\/]/).pop() || '';
  name = name.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();
  if (name === '' || name === '.' || name === '..') return null;
  if (name.length > MAX_FILENAME_CHARS) {
    const dot = name.lastIndexOf('.');
    if (dot > 0 && name.length - dot <= 16) {
      name = name.slice(0, MAX_FILENAME_CHARS - (name.length - dot)) + name.slice(dot);
    } else {
      name = name.slice(0, MAX_FILENAME_CHARS);
    }
    name = name.trim();
    if (name === '' || name === '.' || name === '..') return null;
  }
  return name;
}

/// Suggested name: link `download` attribute, then alt text, then link text, then the browser file name.
export function suggestFilename(candidates = {}) {
  for (const c of [candidates.downloadAttr, candidates.alt, candidates.linkText]) {
    const cleaned = cleanFilename(c);
    if (cleaned) return cleaned;
  }
  return cleanFilename(candidates.itemFilename);
}

/// Keeps only allow-listed headers with valid names/values (nmh-protocol §6.1 deny list).
export function filterHeaders(rawHeaders) {
  const out = {};
  const entries = Array.isArray(rawHeaders)
    ? rawHeaders
    : rawHeaders && typeof rawHeaders === 'object'
      ? Object.entries(rawHeaders)
      : [];
  let count = 0;
  for (const [name, value] of entries) {
    if (typeof name !== 'string' || typeof value !== 'string') continue;
    if (!HEADER_NAME_RE.test(name)) continue;
    if (HEADER_DENY.has(name.toLowerCase())) continue;
    if (value.length > 4096 || /[\r\n\0]/.test(value) || /[^\t\x20-\x7e]/.test(value)) continue;
    if (Object.prototype.hasOwnProperty.call(out, name)) continue;
    if (count >= 64) break;
    out[name] = value;
    count += 1;
  }
  return out;
}

/// A referer is only sent when it is a plain http/https URL (fragment stripped).
export function safeReferer(raw) {
  if (typeof raw !== 'string') return null;
  const u = parseHandoffUrl(raw);
  if (!u) return null;
  return stripFragment(raw);
}

/// Builds an nmh-protocol §6.1 DownloadRequest, or null when the URL is not hand-off allowed.
export function buildHandoffRecord(input = {}) {
  const targetRaw = input.finalUrl || input.url;
  if (typeof targetRaw !== 'string') return null;
  const url = stripFragment(targetRaw.trim());
  if (url.length < 1 || url.length > MAX_URL_CHARS) return null;
  if (!handoffAllowed(url)) return null;
  const parsed = parseHandoffUrl(url);
  const req = { url };
  const referer = safeReferer(input.referer);
  if (referer) req.referer = referer;
  const filename = cleanFilename(input.filename);
  if (filename) req.filename = filename;
  const cookies = cookiesForHost(input.cookieList || input.cookies, parsed.hostname);
  if (cookies.length > 0) req.cookies = cookies;
  const merged = {};
  const ua = input.userAgent;
  if (typeof ua === 'string' && ua.length > 0 && ua.length <= 4096 && !/[\r\n\0]/.test(ua)) {
    merged['User-Agent'] = ua;
  }
  const headers = filterHeaders(input.headers);
  for (const [k, v] of Object.entries(headers)) {
    if (k.toLowerCase() === 'user-agent' && merged['User-Agent']) continue;
    merged[k] = v;
  }
  if (Object.keys(merged).length > 0) req.headers = merged;
  req.start = input.start !== false;
  return req;
}
