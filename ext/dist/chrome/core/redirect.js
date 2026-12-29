// Browser-observed redirect map (webRequest.onBeforeRedirect -> click-net hand-off). No network
// request is made by the extension itself (ADR 0001); the engine follows unobserved redirects.
export function createRedirectMap(limit = 200) {
  const map = new Map();
  return {
    remember(from, to) {
      if (typeof from !== 'string' || typeof to !== 'string' || !from || !to || from === to) return;
      if (!/^https?:\/\//i.test(from) || !/^https?:\/\//i.test(to)) return;
      map.delete(from);
      map.set(from, to);
      while (map.size > limit) map.delete(map.keys().next().value);
    },
    resolve(url) {
      let cur = url;
      const seen = new Set();
      for (let i = 0; i < 5; i += 1) {
        if (seen.has(cur)) break;
        seen.add(cur);
        const next = map.get(cur);
        if (typeof next !== 'string') break;
        if (seen.has(next)) break;
        cur = next;
      }
      return cur;
    },
    clear() { map.clear(); },
    get size() { return map.size; },
  };
}
