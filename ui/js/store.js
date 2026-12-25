// Read model + poll loop (§1.4, §8.1): the engine is authoritative. Polls job.list at up to 10 Hz
// (non-overlapping, 1 Hz when hidden), job.details at 1 Hz for the selected item, marks changed ids
// dirty for one rAF write, and flips offline after 3 consecutive failed polls with 1→10 s backoff.

export const POLL_MS = 100;
export const HIDDEN_POLL_MS = 1000;
export const DETAIL_POLL_MS = 1000;
export const OFFLINE_FAILS = 3;
export const BACKOFF_MS = [1000, 2000, 4000, 8000, 10000];
export const SKELETON_DELAY_MS = 150;

/// Display-only interpolation between samples: bytesDone + speedBps × elapsed, clamped to bytesTotal.
export function interpolateBytes(job, nowMs) {
  if (!job) return 0;
  const base = Number(job.bytesDone) || 0;
  if (job.state !== 'downloading' && job.state !== 'connecting') return base;
  const speed = Math.max(0, Number(job.speedBps) || 0);
  const at = typeof job._at === 'number' ? job._at : nowMs;
  const extra = speed > 0 ? Math.round((speed * Math.max(0, nowMs - at)) / 1000) : 0;
  const total = job.bytesTotal;
  const value = base + extra;
  return total === null || total === undefined ? value : Math.min(total, value);
}

/// Pure merge of one job.list response into the previous Map (preserves UI metadata on kept rows).
export function mergeJobList(prev, incoming, nowMs) {
  const jobs = new Map();
  const changed = new Set();
  const removed = new Set();
  for (const raw of Array.isArray(incoming) ? incoming : []) {
    if (!raw || typeof raw.id !== 'string') continue;
    const next = { ...raw, _at: nowMs };
    const old = prev.get(raw.id);
    if (old) {
      if (old._category !== undefined) next._category = old._category;
      if (old._queueName !== undefined) next._queueName = old._queueName;
      if (old._queueActive !== undefined) next._queueActive = old._queueActive;
      if (old._destPath !== undefined) next._destPath = old._destPath;
      if (old._updatedAtS !== undefined) next._updatedAtS = old._updatedAtS;
    }
    jobs.set(raw.id, next);
    if (!old) changed.add(raw.id);
    else if (
      old.state !== next.state ||
      old.bytesDone !== next.bytesDone ||
      old.speedBps !== next.speedBps ||
      old.bytesTotal !== next.bytesTotal ||
      old.filename !== next.filename ||
      old.url !== next.url ||
      (old.error && old.error.message) !== (next.error && next.error.message) ||
      (old.error && old.error.code) !== (next.error && next.error.code)
    ) {
      changed.add(raw.id);
    }
  }
  for (const id of prev.keys()) if (!jobs.has(id)) removed.add(id);
  return { jobs, changed, removed };
}

export function backoffDelay(index) {
  const i = Number.isInteger(index) && index >= 0 ? index : 0;
  return BACKOFF_MS[Math.min(i, BACKOFF_MS.length - 1)];
}

export function createStore({
  api,
  now = () => Date.now(),
  setTimeout: setT = setTimeout,
  clearTimeout: clearT = clearTimeout,
  isHidden = () => false,
  pollMs = POLL_MS,
  hiddenPollMs = HIDDEN_POLL_MS,
  detailPollMs = DETAIL_POLL_MS,
  failLimit = OFFLINE_FAILS,
  backoff = BACKOFF_MS,
} = {}) {
  let jobs = new Map();
  let order = [];
  let dirty = new Set();
  let removedIds = new Set();
  let seq = 0;
  let fails = 0;
  let offline = false;
  let retryIndex = 0;
  let lastOkAt = null;
  let lastError = null;
  let timer = null;
  let pendingDelay = null;
  let inflight = false;
  let stopped = true;
  let loading = true;
  let loadingSince = null;
  let selectedId = null;
  let details = null;
  let detailsJobId = null;
  let lastDetailsAt = null;
  let speedSamples = [];
  let lastSpeedAt = 0;
  let queues = [];
  let categories = [];
  let settings = {};
  let quota = null;
  let tick = 0;
  const detailCache = new Map();
  const listeners = new Map();

  function on(event, fn) {
    if (!listeners.has(event)) listeners.set(event, []);
    listeners.get(event).push(fn);
  }

  function emit(event, payload) {
    for (const fn of listeners.get(event) || []) {
      try { fn(payload); } catch { /* listener errors are ignored */ }
    }
  }

  function bump() {
    seq += 1;
    emit('change', { seq });
  }

  function currentDelay() {
    return isHidden() ? hiddenPollMs : pollMs;
  }

  function clearTimer() {
    if (timer) { clearT(timer); timer = null; }
  }

  function scheduleAfter(delay) {
    if (stopped) return;
    clearTimer();
    pendingDelay = delay;
    timer = setT(() => { timer = null; void pollOnce(); }, delay);
  }

  function applyQueueMeta() {
    const byName = new Map(queues.map((q) => [q.name, q]));
    const jobQueue = new Map();
    for (const q of queues) for (const id of q.items || []) jobQueue.set(String(id), q.name);
    for (const [id, job] of jobs) {
      const qn = jobQueue.get(id);
      if (qn) {
        job._queueName = qn;
        const q = byName.get(qn);
        job._queueActive = q ? Boolean(q.active) : true;
      }
    }
  }

  async function pollOnce() {
    if (inflight) return null;
    inflight = true;
    const t = now();
    let res = null;
    try {
      res = await api.call('job.list', {}, { timeout: 1000 });
    } finally {
      inflight = false;
    }
    if (res && res.ok && res.result && Array.isArray(res.result.jobs)) {
      const wasOffline = offline;
      fails = 0;
      retryIndex = 0;
      offline = false;
      lastError = null;
      lastOkAt = t;
      if (loading) { loading = false; emit('loading', false); }
      const merged = mergeJobList(jobs, res.result.jobs, t);
      jobs = merged.jobs;
      order = res.result.jobs.map((j) => j.id).filter((id) => jobs.has(id));
      applyQueueMeta();
      for (const id of merged.changed) dirty.add(id);
      for (const id of merged.removed) removedIds.add(id);
      tick += 1;
      if (lastSpeedAt === 0 || t - lastSpeedAt >= 1000) {
        lastSpeedAt = t;
        let total = 0;
        for (const j of jobs.values()) {
          if (j.state === 'downloading' || j.state === 'connecting') total += Math.max(0, Number(j.speedBps) || 0);
        }
        speedSamples.push(total);
        if (speedSamples.length > 60) speedSamples = speedSamples.slice(-60);
      }
      if (selectedId && (lastDetailsAt === null || t - lastDetailsAt >= detailPollMs)) {
        lastDetailsAt = t;
        const id = selectedId;
        const dres = await api.call('job.details', { jobId: id }, { timeout: 1000 });
        if (dres && dres.ok && selectedId === id) {
          details = dres.result;
          detailsJobId = id;
          detailCache.set(id, dres.result);
          dirty.add(id);
          emit('details', details);
        }
      }
      if (wasOffline) emit('reconnect');
      bump();
      scheduleAfter(currentDelay());
      return res;
    }
    // Failed poll (error object, 401/403 → api maps to error, or timeout).
    fails += 1;
    lastError = (res && res.error) || { code: 'E_ENGINE_UNAVAILABLE', message: 'engine unreachable' };
    if (loading) { loading = false; emit('loading', false); }
    if (fails >= failLimit) {
      offline = true;
      const delay = backoffDelay(retryIndex);
      retryIndex += 1;
      emit('offline', { fails, delay, error: lastError });
      bump();
      if (!stopped) {
        clearTimer();
        pendingDelay = delay;
        timer = setT(() => { timer = null; void pollOnce(); }, delay);
      }
      return res;
    }
    bump();
    if (!stopped) scheduleAfter(currentDelay());
    return res;
  }

  function start() {
    if (!stopped) return;
    stopped = false;
    loading = true;
    loadingSince = now();
    emit('loading', true);
    void pollOnce();
  }

  function stop() {
    stopped = true;
    clearTimer();
  }

  /// Manual Retry: poll immediately; a failure continues the backoff schedule.
  function retryNow() {
    clearTimer();
    return pollOnce();
  }

  function takeDirty() {
    const ids = [...dirty];
    dirty = new Set();
    const removed = [...removedIds];
    removedIds = new Set();
    return { ids, removed, seq };
  }

  function isDirty(id) {
    return dirty.has(String(id));
  }

  function selectJob(id) {
    if (id === selectedId) return;
    selectedId = id || null;
    details = null;
    detailsJobId = null;
    lastDetailsAt = null;
    emit('details', details);
  }

  async function fetchDetails(id) {
    const res = await api.call('job.details', { jobId: id }, { timeout: 5000 });
    if (res && res.ok && res.result) {
      detailCache.set(id, res.result);
      if (selectedId === id) { details = res.result; detailsJobId = id; lastDetailsAt = now(); emit('details', details); }
      dirty.add(id);
      bump();
    }
    return res;
  }

  async function ensureDetails(id) {
    if (detailCache.has(id)) return { ok: true, result: detailCache.get(id) };
    const res = await fetchDetails(id);
    if (res && res.ok && res.result) {
      const det = res.result.details || {};
      const job = jobs.get(id);
      if (job) {
        if (det.category !== undefined) job._category = det.category;
        if (det.destPath !== undefined) job._destPath = det.destPath || '';
        if (det.updatedAtS !== undefined) job._updatedAtS = det.updatedAtS;
        if (det.queue !== undefined) job._queueName = det.queue;
      }
      bump();
    }
    return res;
  }

  async function refreshQueues() {
    const res = await api.call('queue.list', {});
    if (res && res.ok && res.result && Array.isArray(res.result.queues)) {
      queues = res.result.queues;
      applyQueueMeta();
      bump();
    }
    return res;
  }

  async function refreshCategories() {
    const res = await api.call('category.list', {});
    if (res && res.ok && res.result && Array.isArray(res.result.categories)) {
      categories = res.result.categories;
      bump();
    }
    return res;
  }

  async function refreshSettings(keys) {
    const params = keys ? { keys } : {};
    const res = await api.call('settings.get', params);
    if (res && res.ok && res.result && typeof res.result.settings === 'object') {
      settings = { ...settings, ...res.result.settings };
      bump();
    }
    return res;
  }

  async function refreshQuota() {
    const res = await api.call('quota.status', {});
    if (res && res.ok && res.result) { quota = res.result; bump(); }
    return res;
  }

  // Thin API wrappers (results returned unchanged so the app can toast/toast errors).
  const actions = {
    addUrl: (req) => api.call('download.add', req),
    addBatch: (items) => api.call('download.batch', { items }),
    pause: (id) => api.call('job.pause', { jobId: id }),
    resume: (id) => api.call('job.resume', { jobId: id }),
    cancel: (id) => api.call('job.cancel', { jobId: id }),
    remove: (id, deleteFile = false) => api.call('job.remove', { jobId: id, deleteFile: Boolean(deleteFile) }),
    setLimits: (id, speedCapBps, maxConnections) => api.call('job.set_limits', { jobId: id, speedCapBps, maxConnections }),
    queueStart: (name) => api.call('queue.start', { queue: name }),
    queueStop: (name) => api.call('queue.stop', { queue: name }),
    queueCreate: (name) => api.call('queue.create', { name }),
    queueRemove: (name) => api.call('queue.remove', { queue: name }),
    queueSetConcurrency: (name, concurrency) => api.call('queue.set_concurrency', { queue: name, concurrency }),
    queueSetSchedule: (name, schedule) => api.call('queue.set_schedule', { queue: name, schedule }),
    queueAddJob: (queue, jobId) => api.call('queue.add_job', { queue, jobId }),
    queueRemoveJob: (queue, jobId) => api.call('queue.remove_job', { queue, jobId }),
    categoryAdd: (category) => api.call('category.add', category),
    categoryUpdate: (category) => api.call('category.update', category),
    categoryRemove: (name) => api.call('category.remove', { name }),
    settingsSet: (values) => api.call('settings.set', { values }),
    ping: () => api.call('ping', {}),
  };

  return {
    start, stop, pollOnce, retryNow, takeDirty, isDirty,
    selectJob, fetchDetails, ensureDetails,
    refreshQueues, refreshCategories, refreshSettings, refreshQuota,
    actions, on,
    get jobs() { return order.map((id) => jobs.get(id)).filter(Boolean); },
    get jobsMap() { return jobs; },
    get order() { return order; },
    get seq() { return seq; },
    get fails() { return fails; },
    get offline() { return offline; },
    get retryIndex() { return retryIndex; },
    get nextRetryDelay() { return offline ? pendingDelay : null; },
    get lastOkAt() { return lastOkAt; },
    get lastError() { return lastError; },
    get loading() { return loading; },
    get loadingSince() { return loadingSince; },
    get selectedId() { return selectedId; },
    get details() { return details; },
    get detailsJobId() { return detailsJobId; },
    get detailCache() { return detailCache; },
    get speedSamples() { return speedSamples; },
    get queues() { return queues; },
    get categories() { return categories; },
    get settings() { return settings; },
    get quota() { return quota; },
    get pendingDelay() { return pendingDelay; },
    get tick() { return tick; },
    get inflight() { return inflight; },
  };
}
