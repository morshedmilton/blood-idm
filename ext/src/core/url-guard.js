// Browser hand-off address guard (FR-45): only http/https, never localhost / *.localhost,
// and never a literal IP in a loopback, private, link-local or reserved range.

const V4_RANGES = [
  [0x00000000, 8], // 0.0.0.0/8 "this network"
  [0x0a000000, 8], // 10.0.0.0/8 private
  [0x64400000, 10], // 100.64.0.0/10 shared address space (RFC 6598)
  [0x7f000000, 8], // 127.0.0.0/8 loopback
  [0xa9fe0000, 16], // 169.254.0.0/16 link-local
  [0xac100000, 12], // 172.16.0.0/12 private
  [0xc0000000, 24], // 192.0.0.0/24 IETF protocol assignments
  [0xc0000200, 24], // 192.0.2.0/24 TEST-NET-1
  [0xc0586300, 24], // 192.88.99.0/24 6to4 relay anycast
  [0xc0a80000, 16], // 192.168.0.0/16 private
  [0xc6120000, 15], // 198.18.0.0/15 benchmarking
  [0xc6336400, 24], // 198.51.100.0/24 TEST-NET-2
  [0xcb007100, 24], // 203.0.113.0/24 TEST-NET-3
  [0xe0000000, 4], // 224.0.0.0/4 multicast
  [0xf0000000, 4], // 240.0.0.0/4 reserved (includes 255.255.255.255)
];

function parseV4(host) {
  const m = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const o = m.slice(1).map(Number);
  if (o.some((x) => x > 255)) return null;
  return (((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0);
}

function v4Blocked(n) {
  for (const [base, bits] of V4_RANGES) {
    const shift = 32 - bits;
    if ((n >>> shift) === (base >>> shift)) return true;
  }
  return false;
}

// Parses an IPv6 literal (with or without brackets, may contain an embedded IPv4 tail) to 8 groups.
function parseV6(rawHost) {
  let h = String(rawHost).trim().toLowerCase();
  if (h.startsWith('[') && h.endsWith(']')) h = h.slice(1, -1);
  if (!h.includes(':')) return null;
  const tail = h.match(/^(.*:)(\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3})$/);
  if (tail) {
    const v4 = parseV4(tail[2]);
    if (v4 === null) return null;
    h = `${tail[1]}${((v4 >>> 16) & 0xffff).toString(16)}:${(v4 & 0xffff).toString(16)}`;
  }
  const halves = h.split('::');
  if (halves.length > 2) return null;
  const parseGroups = (s) => (s === '' ? [] : s.split(':'));
  const left = parseGroups(halves[0]);
  const right = halves.length === 2 ? parseGroups(halves[1]) : [];
  const all = [...left, ...right];
  if (all.some((g) => !/^[0-9a-f]{1,4}$/.test(g))) return null;
  if (halves.length === 1) {
    if (all.length !== 8) return null;
    return all.map((g) => parseInt(g, 16));
  }
  const missing = 8 - all.length;
  if (missing < 1) return null;
  return [
    ...left.map((g) => parseInt(g, 16)),
    ...new Array(missing).fill(0),
    ...right.map((g) => parseInt(g, 16)),
  ];
}

function v6Blocked(g) {
  const zeroPrefix = (n) => g.slice(0, n).every((x) => x === 0);
  if (zeroPrefix(8)) return true; // ::
  if (zeroPrefix(7) && g[7] === 1) return true; // ::1 loopback
  if ((g[0] & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((g[0] & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((g[0] & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (g[0] === 0x2001 && g[1] === 0x0db8) return true; // 2001:db8::/32 documentation
  if (g[0] === 0x0100 && g[1] === 0 && g[2] === 0 && g[3] === 0) return true; // 100::/64 discard
  const lowV4 = ((g[6] << 16) | g[7]) >>> 0;
  if (zeroPrefix(6)) return true; // IPv4-compatible ::/96 (deprecated)
  if (zeroPrefix(5) && g[5] === 0xffff) return v4Blocked(lowV4); // ::ffff:0:0/96 IPv4-mapped
  if (g[0] === 0x0064 && g[1] === 0xff9b && g[2] === 0 && g[3] === 0 && g[4] === 0 && g[5] === 0) {
    return v4Blocked(lowV4); // 64:ff9b::/96 NAT64
  }
  return false;
}

/// True when `hostname` (as returned by URL.hostname, IPv6 in brackets) must not be handed off.
export function hostnameBlocked(rawHost) {
  if (typeof rawHost !== 'string' || rawHost.trim() === '') return true;
  const host = rawHost.trim().toLowerCase();
  if (host.startsWith('[') && host.endsWith(']')) {
    const g = parseV6(host);
    return g === null ? true : v6Blocked(g);
  }
  if (host === 'localhost' || host.endsWith('.localhost')) return true;
  if (host.includes(':')) {
    const g = parseV6(host);
    return g === null ? true : v6Blocked(g);
  }
  const v4 = parseV4(host);
  if (v4 !== null) return v4Blocked(v4);
  return false;
}

/// Returns the parsed URL when it is http/https, else null.
export function parseHandoffUrl(rawUrl) {
  if (typeof rawUrl !== 'string' || rawUrl.length === 0 || rawUrl.length > 8192) return null;
  let u;
  try {
    u = new URL(rawUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  return u;
}

export function isHttpUrl(rawUrl) {
  return parseHandoffUrl(rawUrl) !== null;
}

/// FR-45 address guard: only http/https and a non-blocked host.
export function handoffAllowed(rawUrl) {
  const u = parseHandoffUrl(rawUrl);
  if (!u || !u.hostname) return false;
  return !hostnameBlocked(u.hostname);
}

/// Removes the RFC 3986 fragment before sending a URL to the engine (nmh-protocol §6.1).
export function stripFragment(rawUrl) {
  if (typeof rawUrl !== 'string') return '';
  const i = rawUrl.indexOf('#');
  return i === -1 ? rawUrl : rawUrl.slice(0, i);
}

export function hostOf(rawUrl) {
  const u = parseHandoffUrl(rawUrl);
  return u ? u.hostname : '';
}
