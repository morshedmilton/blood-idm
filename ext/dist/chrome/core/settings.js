// User settings and automatic-takeover policy: enabled toggle (default ON), site exclusion list,
// and the downloadable-extension list used by the content-script click net.
import { handoffAllowed } from './url-guard.js';

export const DEFAULT_SETTINGS = Object.freeze({ enabled: true, excludedSites: [] });

export const DOWNLOAD_EXTENSIONS = Object.freeze([
  'exe', 'msi', 'msix', 'appx', 'zip', 'rar', '7z', 'tar', 'gz', 'tgz', 'bz2', 'xz', 'zst',
  'iso', 'img', 'dmg', 'bin', 'apk', 'deb', 'rpm', 'jar', 'crx', 'xpi', 'torrent',
  'mp4', 'mkv', 'avi', 'mov', 'wmv', 'webm', 'flv', 'm4v', 'mpg', 'mpeg', '3gp', 'ts', 'm2ts',
  'mp3', 'flac', 'wav', 'aac', 'ogg', 'opus', 'm4a', 'wma', 'ape', 'alac',
  'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'epub', 'mobi', 'csv',
  'psd', 'ai', 'psb', 'blend', 'fbx', 'stl', 'obj', 'ttf', 'otf', 'woff', 'woff2', 'dat', 'db', 'sql',
]);

/// Turns "https://www.example.com/path", "*.example.com" or "Example.COM:443" into "example.com" / "www.example.com".
export function normalizeSiteEntry(raw) {
  if (typeof raw !== 'string') return null;
  let s = raw.trim().toLowerCase();
  if (!s) return null;
  s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0];
  s = s.replace(/^\*\./, '').replace(/^\./, '').replace(/:\d+$/, '');
  if (!s || s.length > 253 || /[\s\r\n]/.test(s)) return null;
  return s;
}

export function normalizeSettings(raw) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const list = Array.isArray(src.excludedSites) ? src.excludedSites : [];
  const excludedSites = [];
  for (const item of list) {
    const s = normalizeSiteEntry(item);
    if (s && !excludedSites.includes(s)) excludedSites.push(s);
    if (excludedSites.length >= 200) break;
  }
  return { enabled: src.enabled !== false, excludedSites };
}

/// Excluded entry matches the host itself and every subdomain of it.
export function isSiteExcluded(rawUrl, excludedSites) {
  let host = '';
  try { host = new URL(String(rawUrl)).hostname.toLowerCase(); } catch { return false; }
  if (!host || !Array.isArray(excludedSites)) return false;
  for (const entry of excludedSites) {
    const s = normalizeSiteEntry(entry);
    if (!s) continue;
    if (host === s || host.endsWith('.' + s)) return true;
  }
  return false;
}

/// True when the URL path ends in one of the downloadable file extensions.
export function hasDownloadExtension(rawUrl) {
  let pathname = '';
  try { pathname = new URL(String(rawUrl)).pathname.toLowerCase(); } catch { return false; }
  const base = pathname.split('/').pop() || '';
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return false;
  return DOWNLOAD_EXTENSIONS.includes(base.slice(dot + 1));
}

/// Automatic takeover applies only when enabled, for a public http(s) host, and not on an excluded site.
export function shouldAutoTakeover(rawUrl, settings) {
  const s = normalizeSettings(settings);
  if (!s.enabled) return false;
  if (!handoffAllowed(rawUrl)) return false;
  if (isSiteExcluded(rawUrl, s.excludedSites)) return false;
  return true;
}
