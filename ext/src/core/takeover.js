// Download takeover (FR-41): pause the browser download, send download.add through native
// messaging, then cancel on jobId / E_DUPLICATE or resume on any other error or a 3 s timeout.
import { handoffAllowed, stripFragment } from './url-guard.js';
import { buildHandoffRecord } from './handoff.js';

export const TAKEOVER_TIMEOUT_MS = 3000;

export function createTakeover({ downloads, cookies, nmh, ensureEngine, userAgent, onDuplicate = () => {}, onJob = () => {} } = {}) {
  const inflight = new Set();

  async function handleCreated(item) {
    if (!item || (typeof item.id !== 'number' && typeof item.id !== 'string')) return { action: 'ignored', reason: 'no-id' };
    if (inflight.has(item.id)) return { action: 'ignored', reason: 'inflight' };
    const targetRaw = item.finalUrl || item.url;
    if (typeof targetRaw !== 'string' || !handoffAllowed(targetRaw)) return { action: 'ignored', reason: 'guard' };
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
      let cookieList = [];
      try {
        cookieList = await cookies.getAll(url);
      } catch {
        cookieList = [];
      }
      const record = buildHandoffRecord({
        url,
        finalUrl: item.finalUrl,
        referer: item.referrer,
        filename: item.filename,
        cookieList,
        userAgent,
      });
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

  return { handleCreated };
}
