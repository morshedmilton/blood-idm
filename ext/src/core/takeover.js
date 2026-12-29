// Download takeover: browser downloads are handed to Blood IDM through native messaging.
// Chrome/Edge use the MV3 onDeterminingFilename listener (cancel the browser download, then
// download.add; if the engine cannot be reached the request is queued). Firefox uses onCreated
// (pause -> engine -> cancel / resume on failure).
import { handoffAllowed, stripFragment, hostOf } from './url-guard.js';
import { buildHandoffRecord } from './handoff.js';
import { normalizeSettings, isSiteExcluded } from './settings.js';
import { parseCookieHeader, mergeCookies } from './capture.js';

export const TAKEOVER_TIMEOUT_MS = 3000;

export function createTakeover({
  downloads,
  cookies,
  nmh,
  ensureEngine,
  userAgent,
  getSettings = () => ({ enabled: true, excludedSites: [] }),
  getCaptured = () => null,
  onQueue = null,
  onDuplicate = () => {},
  onJob = () => {},
} = {}) {
  const inflight = new Set();

  function allowedBySettings(item, targetRaw) {
    const settings = normalizeSettings(getSettings());
    if (!settings.enabled) return { ok: false, reason: 'disabled' };
    const page = item && typeof item.referrer === 'string' ? item.referrer : '';
    if (page && isSiteExcluded(page, settings.excludedSites)) return { ok: false, reason: 'excluded' };
    if (isSiteExcluded(targetRaw, settings.excludedSites)) return { ok: false, reason: 'excluded' };
    return { ok: true, settings };
  }

  async function buildRecord(item, url) {
    let cookieList = [];
    try {
      cookieList = await cookies.getAll(url);
    } catch {
      cookieList = [];
    }
    const captured = getCaptured(url) || (item.url !== url ? getCaptured(item.url) : null);
    if (captured && captured.cookie) {
      cookieList = mergeCookies(cookieList, parseCookieHeader(captured.cookie, hostOf(url)));
    }
    const referer = item.referrer || (captured && captured.referer) || '';
    return buildHandoffRecord({
      url,
      referer,
      filename: item.filename,
      cookieList,
      userAgent,
    });
  }

  async function handleCreated(item) {
    if (!item || (typeof item.id !== 'number' && typeof item.id !== 'string')) return { action: 'ignored', reason: 'no-id' };
    if (inflight.has(item.id)) return { action: 'ignored', reason: 'inflight' };
    const targetRaw = item.finalUrl || item.url;
    if (typeof targetRaw !== 'string' || !handoffAllowed(targetRaw)) return { action: 'ignored', reason: 'guard' };
    const policy = allowedBySettings(item, targetRaw);
    if (!policy.ok) return { action: 'ignored', reason: policy.reason };
    inflight.add(item.id);
    let paused = false;
    try {
      // Engine unavailable: never interfere with the browser download (FR-41 AC2).
      let status = 'unavailable';
      try {
        status = await ensureEngine();
      } catch {
        status = 'unavailable';
      }
      if (status !== 'ready') return { action: 'ignored', reason: 'engine-unavailable' };
      try {
        await downloads.pause(item.id);
        paused = true;
      } catch {
        return { action: 'ignored', reason: 'pause-failed' };
      }
      const url = stripFragment(targetRaw.trim());
      const record = await buildRecord(item, url);
      if (!record) {
        if (paused) {
          try { await downloads.resume(item.id); } catch { /* download may have finished */ }
        }
        return { action: 'resumed', reason: 'invalid' };
      }
      let resp;
      try {
        resp = await nmh.call('download.add', record, TAKEOVER_TIMEOUT_MS);
      } catch {
        resp = { ok: false, error: { code: 'E_TIMEOUT', message: 'engine did not answer in time' } };
      }
      if (resp && resp.ok) {
        const jobId = resp.result && resp.result.jobId;
        try { await downloads.cancel(item.id); } catch { /* already gone */ }
        onJob({ jobId, url: record.url });
        return { action: 'cancelled', jobId };
      }
      const err = resp && resp.error ? resp.error : { code: 'E_INTERNAL', message: 'no response' };
      if (err.code === 'E_DUPLICATE') {
        const jobId = err.data && err.data.jobId ? err.data.jobId : null;
        try { await downloads.cancel(item.id); } catch { /* already gone */ }
        onDuplicate({ jobId, url: record.url });
        return { action: 'cancelled-duplicate', jobId };
      }
      if (paused) {
        try { await downloads.resume(item.id); } catch { /* download may have finished */ }
      }
      return { action: 'resumed', reason: 'error', error: err };
    } finally {
      inflight.delete(item.id);
    }
  }

  // Chrome/Edge MV3 onDeterminingFilename path: cancel first, hand off, queue when unreachable.
  async function handleDetermining(item, suggest = null) {
    if (!item || (typeof item.id !== 'number' && typeof item.id !== 'string')) return { action: 'ignored', reason: 'no-id' };
    if (inflight.has(item.id)) return { action: 'ignored', reason: 'inflight' };
    const targetRaw = item.finalUrl || item.url;
    if (typeof targetRaw !== 'string' || !handoffAllowed(targetRaw)) return { action: 'ignored', reason: 'guard' };
    const policy = allowedBySettings(item, targetRaw);
    if (!policy.ok) return { action: 'ignored', reason: policy.reason };
    inflight.add(item.id);
    try {
      try {
        await downloads.cancel(item.id);
      } catch {
        // The browser download could not be cancelled: let it continue under its default name.
        try { if (typeof suggest === 'function') suggest(); } catch { /* already decided */ }
        return { action: 'ignored', reason: 'cancel-failed' };
      }
      const url = stripFragment(targetRaw.trim());
      const record = await buildRecord(item, url);
      if (!record) return { action: 'cancelled-invalid' };
      let status = 'unavailable';
      try {
        status = await ensureEngine();
      } catch {
        status = 'unavailable';
      }
      if (status === 'ready') {
        let resp;
        try {
          resp = await nmh.call('download.add', record, TAKEOVER_TIMEOUT_MS);
        } catch {
          resp = { ok: false, error: { code: 'E_TIMEOUT', message: 'engine did not answer in time' } };
        }
        if (resp && resp.ok) {
          const jobId = resp.result && resp.result.jobId;
          onJob({ jobId, url: record.url });
          return { action: 'cancelled', jobId };
        }
        if (resp && resp.error && resp.error.code === 'E_DUPLICATE') {
          const jobId = resp.error.data && resp.error.data.jobId ? resp.error.data.jobId : null;
          onDuplicate({ jobId, url: record.url });
          return { action: 'cancelled-duplicate', jobId };
        }
      }
      // Engine still unreachable: keep the request queued so it downloads once the engine is ready.
      if (typeof onQueue === 'function') {
        await onQueue(record);
        return { action: 'queued', url: record.url };
      }
      return { action: 'cancelled-no-engine', url: record.url };
    } finally {
      inflight.delete(item.id);
    }
  }

  return { handleCreated, handleDetermining };
}
