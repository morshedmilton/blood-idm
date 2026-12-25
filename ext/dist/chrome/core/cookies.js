// Cookie selection for a hand-off (FR-45): only cookies that apply to the download URL host.
// The background calls cookies.getAll({ url }) first; this filter keeps only host-matching cookies
// (including parent-domain cookies that the browser itself would send to that host).

const TOKEN_RE = /^[!#$%&'*+\-.^_`|~0-9A-Za-z]{1,128}$/;

export function cookieDomainMatches(host, cookieDomain) {
  const h = String(host || '').toLowerCase();
  const d = String(cookieDomain || '').toLowerCase().replace(/^\./, '');
  if (!h || !d) return false;
  return h === d || h.endsWith(`.${d}`);
}

export function cookieNameOk(name) {
  return typeof name === 'string' && TOKEN_RE.test(name);
}

export function cookieValueOk(value) {
  return typeof value === 'string' && value.length <= 4096 && !/[;\r\n\0]/.test(value);
}

/// Maps browser cookie objects to nmh-protocol §6.1 cookies entries for `host` only.
export function cookiesForHost(cookies, host) {
  const out = [];
  for (const c of Array.isArray(cookies) ? cookies : []) {
    if (!c || typeof c !== 'object') continue;
    if (!cookieNameOk(c.name) || !cookieValueOk(c.value)) continue;
    if (!cookieDomainMatches(host, c.domain)) continue;
    out.push({ name: c.name, value: c.value });
    if (out.length >= 500) break;
  }
  return out;
}
