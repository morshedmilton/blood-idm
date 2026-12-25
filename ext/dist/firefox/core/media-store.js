// Per-tab media candidate store (FR-43): dedupe by URL, reset on navigation, bounded size.
import { handoffAllowed, hostOf } from './url-guard.js';
import { isMediaKind } from './media-kind.js';

export const MAX_PER_TAB = 100;
export const MAX_TABS = 100;
export const MAX_TITLE_CHARS = 256;

export function createMediaStore({ maxPerTab = MAX_PER_TAB, maxTabs = MAX_TABS } = {}) {
  const tabs = new Map(); // tabId -> { pageUrl, items: Map<url, item> }

  function ensureTab(tabId, pageUrl) {
    let t = tabs.get(tabId);
    if (!t) {
      if (tabs.size >= maxTabs) {
        const oldest = tabs.keys().next().value;
        tabs.delete(oldest);
      }
      t = { pageUrl: pageUrl || '', items: new Map() };
      tabs.set(tabId, t);
    }
    if (typeof pageUrl === 'string' && pageUrl.length > 0) t.pageUrl = pageUrl;
    return t;
  }

  return {
    /// Adds a candidate for a tab; returns { added, item, count } or null when rejected.
    add(tabId, pageUrl, cand) {
      if (!cand || typeof cand.url !== 'string') return null;
      if (cand.url.length === 0 || cand.url.length > 8192) return null;
      if (!handoffAllowed(cand.url)) return null;
      if (!isMediaKind(cand.kind)) return null;
      const t = ensureTab(tabId, pageUrl);
      const existing = t.items.get(cand.url);
      if (existing) {
        if (cand.title && !existing.title) existing.title = String(cand.title).slice(0, MAX_TITLE_CHARS);
        if (cand.mime && !existing.mime) existing.mime = String(cand.mime).slice(0, 127);
        if (typeof cand.size === 'number' && Number.isInteger(cand.size) && cand.size >= 0 && existing.size === null) existing.size = cand.size;
        if ((existing.kind === 'video' || existing.kind === 'audio') && (cand.kind === 'hls' || cand.kind === 'dash')) {
          existing.kind = cand.kind;
        }
        return { added: false, item: { ...existing }, count: t.items.size };
      }
      if (t.items.size >= maxPerTab) return null;
      const item = {
        url: cand.url,
        kind: cand.kind,
        title: typeof cand.title === 'string' ? cand.title.slice(0, MAX_TITLE_CHARS) : '',
        mime: typeof cand.mime === 'string' ? cand.mime.slice(0, 127) : '',
        size: typeof cand.size === 'number' && Number.isInteger(cand.size) && cand.size >= 0 ? cand.size : null,
        mediaId: null,
        host: hostOf(cand.url),
      };
      t.items.set(item.url, item);
      return { added: true, item: { ...item }, count: t.items.size };
    },
    list(tabId) {
      const t = tabs.get(tabId);
      return t ? [...t.items.values()].map((x) => ({ ...x })) : [];
    },
    count(tabId) {
      const t = tabs.get(tabId);
      return t ? t.items.size : 0;
    },
    /// Navigation: candidates for the tab start over (FR-43 AC3).
    reset(tabId, pageUrl = '') {
      if (tabs.has(tabId)) tabs.set(tabId, { pageUrl, items: new Map() });
    },
    remove(tabId) {
      tabs.delete(tabId);
    },
    setMediaId(tabId, url, mediaId) {
      const t = tabs.get(tabId);
      if (t && t.items.has(url)) t.items.get(url).mediaId = mediaId;
    },
    tabs() {
      return [...tabs.entries()].map(([tabId, t]) => ({
        tabId,
        pageUrl: t.pageUrl,
        items: [...t.items.values()].map((x) => ({ ...x })),
      }));
    },
  };
}
