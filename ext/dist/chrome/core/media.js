// Media helpers (FR-43): media.found params and popup Download records.
import { handoffAllowed, isHttpUrl, hostOf } from './url-guard.js';
import { cookiesForHost } from './cookies.js';
import { buildHandoffRecord } from './handoff.js';
import { isMediaKind } from './media-kind.js';

/// Builds nmh-protocol §6.6 media.found params, or null when not hand-off allowed.
export function buildMediaFoundParams({ url, pageUrl, kind, title, mime, size, userAgent, cookieList } = {}) {
  if (!handoffAllowed(url) || !isHttpUrl(pageUrl)) return null;
  if (!isMediaKind(kind)) return null;
  const params = { url, pageUrl, kind };
  if (typeof title === 'string' && title.length > 0) params.title = title.slice(0, 256);
  if (typeof mime === 'string' && mime.length > 0) params.mime = mime.slice(0, 127);
  if (typeof size === 'number' && Number.isInteger(size) && size >= 0) params.size = size;
  if (typeof userAgent === 'string' && userAgent.length > 0 && userAgent.length <= 4096 && !/[\r\n\0]/.test(userAgent)) {
    params.headers = { 'User-Agent': userAgent };
  }
  const cookies = cookiesForHost(cookieList, hostOf(url));
  if (cookies.length > 0) params.cookies = cookies;
  return params;
}

/// Builds the download.add record for a popup Download click (entry URL, referer, cookies, UA).
export function buildMediaDownloadRecord({ url, pageUrl, userAgent, cookieList } = {}) {
  return buildHandoffRecord({ url, referer: pageUrl, cookieList, userAgent });
}
