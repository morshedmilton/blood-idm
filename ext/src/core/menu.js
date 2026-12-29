// Context-menu target resolution (FR-42 AC1/AC3): link, image, video/audio element, selected text.
import { handoffAllowed } from './url-guard.js';
import { extractUrls } from './batch.js';
import { suggestFilename } from './handoff.js';

/// http/https URLs found in selected text: address-guarded, deduplicated, in order.
export function extractSelectionUrls(text) {
  const out = [];
  const seen = new Set();
  for (const raw of extractUrls(text)) {
    if (!handoffAllowed(raw)) continue;
    if (seen.has(raw)) continue;
    seen.add(raw);
    out.push(raw);
  }
  return out;
}

/// Resolves a "Download with Blood IDM" click into [{ url, name? }] entries; blocked URLs are dropped.
export function resolveMenuEntries({ info = {}, suggestion = {} } = {}) {
  const s = suggestion && typeof suggestion === 'object' ? suggestion : {};
  const entries = [];
  if (typeof info.linkUrl === 'string' && info.linkUrl.length > 0) {
    const name = suggestFilename({ downloadAttr: s.downloadAttr, alt: s.alt, linkText: s.linkText });
    entries.push(name ? { url: info.linkUrl, name } : { url: info.linkUrl });
  } else if (typeof info.srcUrl === 'string' && info.srcUrl.length > 0) {
    const name = suggestFilename({ alt: s.alt, downloadAttr: s.downloadAttr, linkText: s.linkText });
    entries.push(name ? { url: info.srcUrl, name } : { url: info.srcUrl });
  } else if (typeof info.selectionText === 'string' && info.selectionText.length > 0) {
    for (const url of extractSelectionUrls(info.selectionText)) entries.push({ url });
  } else if (typeof info.pageUrl === 'string' && info.pageUrl.length > 0) {
    // Page context: "Download with Blood IDM" on the page itself sends the page URL to the engine.
    entries.push({ url: info.pageUrl });
  }
  return entries.filter((e) => handoffAllowed(e.url));
}
