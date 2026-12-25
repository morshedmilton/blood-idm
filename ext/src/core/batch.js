// Batch link planning (FR-42): guard-filtered, deduplicated, in order, at most 200 entries.
import { handoffAllowed, stripFragment } from './url-guard.js';
import { cleanFilename } from './handoff.js';

export const MAX_BATCH_ITEMS = 200;

export function planBatch(entries = []) {
  const seen = new Set();
  const items = [];
  let total = 0;
  for (const entry of Array.isArray(entries) ? entries : []) {
    const rawUrl = typeof entry === 'string' ? entry : entry && entry.url;
    if (typeof rawUrl !== 'string') continue;
    const url = stripFragment(rawUrl.trim());
    if (url.length === 0 || url.length > 8192) continue;
    if (!/^https?:\/\//i.test(url)) continue;
    if (!handoffAllowed(url)) continue;
    if (seen.has(url)) continue;
    seen.add(url);
    total += 1;
    if (items.length < MAX_BATCH_ITEMS) {
      const item = { url };
      const name = cleanFilename(typeof entry === 'object' && entry ? entry.name : null);
      if (name) item.name = name;
      items.push(item);
    }
  }
  const truncated = total > MAX_BATCH_ITEMS;
  let message;
  if (total === 0) message = 'No links found on this page.';
  else if (truncated) message = `showing first ${MAX_BATCH_ITEMS} of ${total}`;
  else message = `${total} link${total === 1 ? '' : 's'} found.`;
  return { items, total, truncated, message };
}

/// Extracts http/https URLs from selected text in order, trimming trailing punctuation.
export function extractUrls(text) {
  if (typeof text !== 'string') return [];
  const out = [];
  for (const m of text.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const url = m[0].replace(/[.,;:!?)\]}]+$/g, '');
    if (url.length > 0) out.push(url);
  }
  return out;
}

export function formatBatchResult(item, result) {
  const label = item && item.name ? `${item.name} (${item.url})` : (item && item.url) || '';
  if (result && result.ok) return `${label}\tjob ${result.jobId}`;
  const err = result && result.error ? result.error : { code: 'E_INTERNAL', message: 'no result' };
  return `${label}\t${err.code}: ${err.message}`;
}
