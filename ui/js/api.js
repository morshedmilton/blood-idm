// Local API adapter (§1.4): same-origin POST /rpc with Content-Type application/json and
// Authorization: Bearer <token> taken from the shell config. Never logs or exposes the token.

export const DEFAULT_TIMEOUT_MS = 30000;
export const POLL_TIMEOUT_MS = 1000;

/// Reads the shell-injected config: window.bloodShell.config / getConfig() (or window.BLOOD_CONFIG).
export function readShellConfig(win) {
  const shell = win && win.bloodShell ? win.bloodShell : null;
  if (!shell) return { apiBase: '', token: '', shell: null };
  let cfg = shell.config;
  if (typeof shell.getConfig === 'function') {
    try { cfg = shell.getConfig(); } catch { /* keep static config */ }
  }
  if (!cfg && win.BLOOD_CONFIG) cfg = win.BLOOD_CONFIG;
  const apiBase = cfg && typeof cfg.apiBase === 'string' ? cfg.apiBase.replace(/\/+$/, '') : '';
  const token = cfg && typeof cfg.token === 'string' ? cfg.token : '';
  return { apiBase, token, shell };
}

export function mapHttpError(status) {
  if (status === 401) return { code: 'E_UNAUTHORIZED', message: 'engine authorization failed' };
  if (status === 403) return { code: 'E_FORBIDDEN', message: 'engine rejected the request origin' };
  if (status === 413) return { code: 'E_TOO_LARGE', message: 'request too large' };
  return { code: 'E_ENGINE_UNAVAILABLE', message: `engine HTTP ${status}` };
}

export function createApiClient({ fetchImpl, getConfig, timeoutMs = DEFAULT_TIMEOUT_MS } = {}) {
  let nextId = 1;
  const doFetch = fetchImpl || (typeof fetch === 'function' ? fetch.bind(globalThis) : null);

  async function call(method, params = {}, { timeout = timeoutMs } = {}) {
    const cfg = typeof getConfig === 'function' ? getConfig() || {} : getConfig || {};
    const apiBase = typeof cfg.apiBase === 'string' ? cfg.apiBase.replace(/\/+$/, '') : '';
    const token = typeof cfg.token === 'string' ? cfg.token : '';
    if (!token) return { ok: false, error: { code: 'E_UNAUTHORIZED', message: 'engine token not provided by the shell' } };
    if (!doFetch) return { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'network unavailable' } };
    const id = nextId;
    nextId += 1;
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    let timer = null;
    const timeoutResult = new Promise((resolve) => {
      timer = setTimeout(() => {
        if (controller) { try { controller.abort(); } catch { /* ignore */ } }
        resolve({ kind: 'timeout' });
      }, Math.max(1, timeout));
    });
    const body = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    let result;
    try {
      const fetchResult = doFetch(`${apiBase}/rpc`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body,
        credentials: 'same-origin',
        signal: controller ? controller.signal : undefined,
      }).then((r) => ({ kind: 'response', r }), () => ({ kind: 'neterr' }));
      result = await Promise.race([fetchResult, timeoutResult]);
    } catch {
      result = { kind: 'neterr' };
    } finally {
      if (timer) clearTimeout(timer);
    }
    if (!result || result.kind === 'timeout') {
      return { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine did not respond in time' } };
    }
    if (result.kind === 'neterr') {
      return { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unreachable' } };
    }
    const r = result.r;
    if (!r || !r.ok) return { ok: false, error: mapHttpError(r ? r.status : 0), status: r ? r.status : 0 };
    let obj = null;
    try {
      obj = JSON.parse(await r.text());
    } catch {
      return { ok: false, error: { code: 'E_INTERNAL', message: 'invalid engine response' } };
    }
    if (!obj || typeof obj !== 'object') {
      return { ok: false, error: { code: 'E_INTERNAL', message: 'invalid engine response' } };
    }
    if (obj.error) {
      const data = obj.error.data && typeof obj.error.data === 'object' ? obj.error.data : {};
      const code = typeof data.code === 'string' ? data.code : 'E_INTERNAL';
      const message = typeof obj.error.message === 'string' ? obj.error.message : 'engine error';
      const error = { code, message };
      if (Object.keys(data).length > 0) error.data = data;
      return { ok: false, error };
    }
    return { ok: true, result: obj.result === undefined ? {} : obj.result };
  }

  return { call };
}
