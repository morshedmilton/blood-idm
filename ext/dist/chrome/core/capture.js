// Captures the request Referer and Cookie headers the browser actually sent (webRequest, read-only),
// so a hand-off to the engine can replay them. Bounded map, oldest entry evicted first.
export const MAX_CAPTURED = 500;

export function createRequestCapture(limit = MAX_CAPTURED) {
  const map = new Map();
  return {
    remember({ url, referer, cookie } = {}) {
      if (typeof url !== 'string' || url.length === 0 || url.length > 8192) return;
      const prev = map.get(url) || {};
      const entry = {
        referer: typeof referer === 'string' && referer.length <= 8192 && !/[\r\n\0]/.test(referer) ? referer : (prev.referer || ''),
        cookie: typeof cookie === 'string' && cookie.length <= 65536 && !/[\r\n\0]/.test(cookie) ? cookie : (prev.cookie || ''),
      };
      map.delete(url);
      map.set(url, entry);
      while (map.size > limit) map.delete(map.keys().next().value);
    },
    get(url) { return map.get(url) || null; },
    clear() { map.clear(); },
    get size() { return map.size; },
  };
}

const COOKIE_NAME_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,128}$/;

/// Parses a raw Cookie request header into cookie objects scoped to the target host.
export function parseCookieHeader(header, host) {
  const out = [];
  if (typeof header !== 'string' || !header) return out;
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq <= 0) continue;
    const name = part.slice(0, eq).trim();
    const value = part.slice(eq + 1).trim();
    if (!COOKIE_NAME_RE.test(name)) continue;
    if (value.length > 4096 || /[;\r\n\0]/.test(value)) continue;
    out.push({ name, value, domain: host });
    if (out.length >= 500) break;
  }
  return out;
}

/// Merges browser cookie-store cookies with the raw header cookies; identical name+value pairs are kept once.
export function mergeCookies(apiCookies, headerCookies) {
  const out = [];
  const seen = new Set();
  for (const list of [apiCookies, headerCookies]) {
    for (const c of Array.isArray(list) ? list : []) {
      if (!c || typeof c.name !== 'string' || typeof c.value !== 'string') continue;
      const key = c.name + '\u0000' + c.value;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(c);
      if (out.length >= 500) return out;
    }
  }
  return out;
}
