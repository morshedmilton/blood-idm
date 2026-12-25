// Native messaging client (nmh-protocol §4, §5, §6, §12): lazy port, hello first,
// id-correlated requests with timeouts, reconnect with backoff, pings and idle close.
import { buildRequest, validateEnvelope, validateHelloParams, PROTOCOL_VERSION } from './core/protocol.js';

export const HOST_NAME = 'com.bloodidm.nmh';
export const EXTENSION_VERSION = '1.0.0';
export const HELLO_TIMEOUT_MS = 3000;
export const REQUEST_TIMEOUT_MS = 10000;
export const PING_TIMEOUT_MS = 2500;
export const IDLE_CLOSE_MS = 1500;
export const BACKOFF_MS = [500, 1000, 2000, 4000, 8000, 10000];

export function backoffMs(attempt) {
  if (!Number.isInteger(attempt) || attempt < 0) return BACKOFF_MS[0];
  return BACKOFF_MS[Math.min(attempt, BACKOFF_MS.length - 1)];
}

function unavailable() {
  return { ok: false, error: { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unavailable' } };
}

export function createNmhClient({
  connectNative,
  clientName = 'blood-ext-chrome',
  setTimer = (fn, ms) => setTimeout(fn, ms),
  clearTimer = (timer) => clearTimeout(timer),
} = {}) {
  let port = null;
  let helloDone = false;
  let status = 'unknown';
  let engineVersion = null;
  let nextId = 1;
  let helloPromise = null;
  let reconnectAttempt = 0;
  let reconnectTimer = null;
  let idleTimer = null;
  const pending = new Map();
  const demands = new Set();
  const statusListeners = [];
  const eventListeners = [];

  function setStatus(next, version = engineVersion) {
    engineVersion = version;
    if (status === next) return;
    status = next;
    for (const fn of statusListeners) {
      try { fn(status, engineVersion); } catch { /* listener errors are ignored */ }
    }
  }

  function clearPending() {
    for (const [, p] of pending) {
      clearTimer(p.timer);
      p.resolve(unavailable());
    }
    pending.clear();
  }

  function onMessage(msg) {
    const v = validateEnvelope(msg);
    if (!v.ok) return;
    if (v.kind === 'response') {
      const p = pending.get(v.id);
      if (!p) return;
      pending.delete(v.id);
      clearTimer(p.timer);
      p.resolve(v.success ? { ok: true, result: v.result } : { ok: false, error: v.error });
      return;
    }
    if (v.kind === 'event') {
      for (const fn of eventListeners) {
        try { fn(v.event, v.data); } catch { /* ignore */ }
      }
    }
  }

  function onDisconnect() {
    port = null;
    helloDone = false;
    helloPromise = null;
    clearPending();
    setStatus('unavailable', null);
    if (demands.size > 0) scheduleReconnect();
  }

  function openPort() {
    if (port) return true;
    if (typeof connectNative !== 'function') return false;
    let p = null;
    try { p = connectNative(HOST_NAME); } catch { p = null; }
    if (!p) {
      if (demands.size > 0) scheduleReconnect();
      return false;
    }
    port = p;
    port.onMessage.addListener(onMessage);
    port.onDisconnect.addListener(onDisconnect);
    return true;
  }

  function scheduleReconnect() {
    if (reconnectTimer || typeof connectNative !== 'function') return;
    const delay = backoffMs(reconnectAttempt);
    reconnectAttempt += 1;
    reconnectTimer = setTimer(() => {
      reconnectTimer = null;
      if (demands.size === 0) return;
      if (openPort()) void ensureHello();
    }, delay);
  }

  function sendRaw(method, params, timeoutMs) {
    if (!port) return Promise.resolve(unavailable());
    const id = nextId;
    nextId += 1;
    const env = buildRequest(id, method, params || {});
    return new Promise((resolve) => {
      const timer = setTimer(() => {
        if (!pending.has(id)) return;
        pending.delete(id);
        resolve({ ok: false, error: { code: 'E_TIMEOUT', message: 'engine did not answer in time' } });
      }, timeoutMs);
      pending.set(id, { resolve, timer });
      try {
        port.postMessage(env);
      } catch {
        clearTimer(timer);
        pending.delete(id);
        resolve(unavailable());
      }
    });
  }

  async function doHello() {
    const helloParams = { client: { name: clientName, version: EXTENSION_VERSION } };
    if (!validateHelloParams(helloParams).ok) return 'unavailable';
    if (!port && !openPort()) return 'unavailable';
    const resp = await sendRaw('hello', helloParams, HELLO_TIMEOUT_MS);
    if (resp.ok) {
      helloDone = true;
      const eng = resp.result && resp.result.engine ? resp.result.engine : null;
      const st = eng && eng.status === 'ready' ? 'ready' : 'unavailable';
      reconnectAttempt = 0;
      setStatus(st, eng && typeof eng.version === 'string' ? eng.version : null);
      return st;
    }
    helloDone = false;
    setStatus('unavailable', null);
    return 'unavailable';
  }

  async function ensureHello() {
    if (helloDone && port) return status;
    if (!port && !openPort()) {
      setStatus('unavailable', null);
      return 'unavailable';
    }
    if (!helloPromise) {
      helloPromise = doHello()
        .catch(() => 'unavailable')
        .finally(() => { helloPromise = null; });
    }
    return helloPromise;
  }

  /// Sends one protocol request after the hello handshake; resolves with { ok, result | error }.
  async function call(method, params = {}, timeoutMs = REQUEST_TIMEOUT_MS) {
    if (typeof method !== 'string' || method.length === 0 || method === 'hello') {
      return { ok: false, error: { code: 'E_HANDSHAKE', message: 'hello is sent by the client handshake' } };
    }
    await ensureHello();
    if (!port || !helloDone) return unavailable();
    const resp = await sendRaw(method, params, timeoutMs);
    if (!resp.ok && resp.error && resp.error.code === 'E_ENGINE_UNAVAILABLE') setStatus('unavailable', null);
    return resp;
  }

  async function ping() {
    const resp = await call('ping', {}, PING_TIMEOUT_MS);
    if (resp.ok) setStatus(resp.result && resp.result.engine === 'ready' ? 'ready' : 'unavailable');
    else setStatus('unavailable', null);
    return resp;
  }

  /// Marks a feature reason as needing the engine; opens the port and cancels a pending idle close.
  function acquire(reason) {
    if (idleTimer) { clearTimer(idleTimer); idleTimer = null; }
    demands.add(reason);
    openPort();
  }

  /// Releases a feature reason; the port closes after IDLE_CLOSE_MS once nothing needs it (FR-44).
  function release(reason) {
    demands.delete(reason);
    if (demands.size === 0 && !idleTimer) {
      idleTimer = setTimer(() => {
        idleTimer = null;
        if (demands.size === 0) close();
      }, IDLE_CLOSE_MS);
    }
  }

  function close() {
    if (reconnectTimer) { clearTimer(reconnectTimer); reconnectTimer = null; }
    if (idleTimer) { clearTimer(idleTimer); idleTimer = null; }
    clearPending();
    helloDone = false;
    helloPromise = null;
    const p = port;
    port = null;
    if (p) {
      try { p.disconnect(); } catch { /* already gone */ }
    }
    setStatus('unavailable', null);
  }

  return {
    acquire,
    release,
    ensureHello,
    call,
    ping,
    close,
    onStatus(fn) { statusListeners.push(fn); },
    onEvent(fn) { eventListeners.push(fn); },
    get status() { return status; },
    get engineVersion() { return engineVersion; },
    get helloDone() { return helloDone; },
    get protocolVersion() { return PROTOCOL_VERSION; },
  };
}
