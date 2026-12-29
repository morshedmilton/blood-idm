// Floating Blood IDM overlay (T1c, isolated content script): one icon per visible HTML5
// <video>. Click opens a menu of downloadable formats. YouTube formats come from the page
// bridge via the background; generic pages list this video's sources plus sniffed media.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  if (!api || !api.runtime || !api.runtime.sendMessage) return;
  const HOST_ATTR = 'data-blood-idm-overlay';
  const MIN_W = 120;
  const MIN_H = 70;
  const ICON = 34;
  const PANEL_W = 330;
  const entries = new Map();
  let active = null;
  let scanTimer = 0;

  function isYouTubePage() {
    const host = (location.hostname || '').toLowerCase();
    return host === 'youtube.com' || host.endsWith('.youtube.com') || host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com');
  }

  function absoluteUrl(raw) {
    if (typeof raw !== 'string' || raw.length === 0) return null;
    try {
      const u = new URL(raw, document.baseURI);
      return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
    } catch (e) {
      return null;
    }
  }

  function filenameFromUrl(raw, fallback) {
    let name = '';
    try {
      const u = new URL(raw);
      const seg = u.pathname.split('/').filter(Boolean).pop() || '';
      try { name = decodeURIComponent(seg); } catch (e) { name = seg; }
    } catch (e) { name = ''; }
    name = name.replace(/[\\/:*?"<>|\x00-\x1f\x7f]/g, '').replace(/\s+/g, ' ').trim();
    if (!name) name = (fallback || 'download').slice(0, 120);
    if (name.length > 120) {
      const dot = name.lastIndexOf('.');
      if (dot > 0 && name.length - dot <= 12) name = name.slice(0, 120 - (name.length - dot)) + name.slice(dot);
      else name = name.slice(0, 120);
    }
    return name;
  }

  function formatBytes(n) {
    if (typeof n !== 'number' || !isFinite(n) || n < 0) return '';
    if (n < 1048576) return (n / 1024).toFixed(0) + ' KB';
    if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
    return (n / 1073741824).toFixed(2) + ' GB';
  }

  function sendMessage(msg) {
    return new Promise((resolve) => {
      try {
        const p = api.runtime.sendMessage(msg);
        if (p && typeof p.then === 'function') {
          p.then((res) => resolve(res || { ok: false, error: { code: 'E_INTERNAL', message: 'no response' } }),
            (err) => resolve({ ok: false, error: { code: 'E_EXTENSION', message: String(err && err.message ? err.message : err) } }));
        } else {
          resolve(p || { ok: false, error: { code: 'E_INTERNAL', message: 'no response' } });
        }
      } catch (err) {
        resolve({ ok: false, error: { code: 'E_EXTENSION', message: String(err && err.message ? err.message : err) } });
      }
    });
  }

  const MARKUP = [
    '<style>',
    ':host { all: initial; position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 2147483647; }',
    '.bd-icon { position: fixed; width: 34px; height: 34px; padding: 0; margin: 0; border-radius: 8px; border: 1px solid #7f1d1d; background: #141a20; box-shadow: 0 2px 10px rgba(0,0,0,.5); display: flex; align-items: center; justify-content: center; cursor: pointer; }',
    '.bd-icon:hover { background: #1e2630; border-color: #c62828; }',
    '.bd-icon svg { width: 20px; height: 20px; display: block; }',
    '.bd-panel { position: fixed; box-sizing: border-box; width: 330px; max-width: calc(100vw - 16px); max-height: 70vh; overflow-y: auto; background: #101418; color: #e9eef3; border: 1px solid #29323b; border-radius: 10px; box-shadow: 0 8px 30px rgba(0,0,0,.55); padding: 10px; font: 12px/1.4 "Segoe UI", system-ui, sans-serif; text-align: left; }',
    '.bd-panel[hidden] { display: none; }',
    '.bd-head { display: flex; align-items: center; justify-content: space-between; margin: 0 0 4px; }',
    '.bd-brand { font-weight: 600; font-size: 13px; color: #ffffff; }',
    '.bd-close { background: none; border: 0; color: #9fb0be; font-size: 18px; line-height: 1; cursor: pointer; padding: 0 4px; }',
    '.bd-title { color: #9fb0be; font-size: 11px; margin: 0 0 6px; overflow-wrap: anywhere; }',
    '.bd-group { color: #9fb0be; font-size: 10px; text-transform: uppercase; letter-spacing: .06em; margin: 9px 0 4px; }',
    '.bd-item { display: block; box-sizing: border-box; width: 100%; text-align: left; background: #171d23; color: #e9eef3; border: 1px solid #29323b; border-radius: 6px; padding: 6px 8px; margin: 0 0 4px; cursor: pointer; font: inherit; }',
    '.bd-item:hover { border-color: #c62828; }',
    '.bd-icon:focus-visible, .bd-close:focus-visible, .bd-item:focus-visible { outline: 2px solid #7aa7ff; outline-offset: 2px; }',
    '.bd-item[disabled] { opacity: .55; cursor: default; }',
    '.bd-note { color: #f2a65a; font-size: 11px; margin: 6px 0 0; overflow-wrap: anywhere; }',
    '.bd-status { color: #a8e6b8; font-size: 11px; margin: 6px 0 0; overflow-wrap: anywhere; white-space: pre-wrap; }',
    '.bd-status.bd-err { color: #ffb4b4; }',
    '</style>',
    '<button class="bd-icon" type="button" aria-label="Download with Blood IDM" aria-haspopup="menu" aria-expanded="false" title="Download with Blood IDM"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#c62828" d="M12 2.5c3.2 4.1 6.5 7.7 6.5 12.1a6.5 6.5 0 0 1-13 0C5.5 10.2 8.8 6.6 12 2.5z"/><path fill="#ffffff" d="M10.2 11.2h3.6v2.6h2.6v3.6h-2.6v2.6h-3.6v-2.6H7.6v-3.6h2.6z"/></svg></button>',
    '<div class="bd-panel" role="menu" aria-label="Blood IDM download options" hidden>',
    '<div class="bd-head"><span class="bd-brand">Blood IDM</span><button class="bd-close" type="button" aria-label="Close">&times;</button></div>',
    '<div class="bd-title" hidden></div>',
    '<div class="bd-body"></div>',
    '<div class="bd-note" hidden></div>',
    '<div class="bd-status" role="status" aria-live="polite" hidden></div>',
    '</div>'
  ].join('');

  function createEntry(video) {
    const host = document.createElement('div');
    host.setAttribute(HOST_ATTR, '');
    host.style.setProperty('position', 'fixed', 'important');
    host.style.setProperty('left', '0', 'important');
    host.style.setProperty('top', '0', 'important');
    host.style.setProperty('width', '0', 'important');
    host.style.setProperty('height', '0', 'important');
    host.style.setProperty('z-index', '2147483647', 'important');
    const shadow = host.attachShadow({ mode: 'open' });
    shadow.innerHTML = MARKUP;
    const icon = shadow.querySelector('.bd-icon');
    const panel = shadow.querySelector('.bd-panel');
    const closeBtn = shadow.querySelector('.bd-close');
    const titleEl = shadow.querySelector('.bd-title');
    const bodyEl = shadow.querySelector('.bd-body');
    const noteEl = shadow.querySelector('.bd-note');
    const statusEl = shadow.querySelector('.bd-status');
    const entry = {
      video, host, shadow, icon, panel, closeBtn, titleEl, bodyEl, noteEl, statusEl,
      open: false, x: 0, y: 0, loading: false, resizeObserver: null, loadToken: 0,
    };
    icon.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      if (entry.open) closeEntry(entry);
      else openEntry(entry);
    });
    closeBtn.addEventListener('click', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      closeEntry(entry);
      try { icon.focus(); } catch (e) { /* ignore */ }
    });
    panel.addEventListener('click', (ev) => ev.stopPropagation());
    entry.onDocClick = (ev) => {
      if (!entry.open) return;
      const path = typeof ev.composedPath === 'function' ? ev.composedPath() : [];
      if (path.indexOf(host) >= 0) return;
      closeEntry(entry);
    };
    entry.onKey = (ev) => {
      if (entry.open && (ev.key === 'Escape' || ev.key === 'Esc')) {
        closeEntry(entry);
        try { icon.focus(); } catch (e) { /* ignore */ }
      }
    };
    if (typeof ResizeObserver === 'function') {
      entry.resizeObserver = new ResizeObserver(() => updatePosition(entry));
      try { entry.resizeObserver.observe(video); } catch (e) { /* ignore */ }
    }
    document.addEventListener('click', entry.onDocClick, true);
    document.addEventListener('keydown', entry.onKey, true);
    appendHost(entry);
    entries.set(video, entry);
    updatePosition(entry);
    return entry;
  }

  function appendHost(entry) {
    let parent = document.documentElement;
    const fs = document.fullscreenElement;
    if (fs && fs !== entry.video && fs.tagName !== 'VIDEO' && fs.tagName !== 'AUDIO') parent = fs;
    if (entry.host.parentNode !== parent) parent.appendChild(entry.host);
  }

  function destroyEntry(entry) {
    entry.loadToken += 1;
    document.removeEventListener('click', entry.onDocClick, true);
    document.removeEventListener('keydown', entry.onKey, true);
    if (entry.resizeObserver) { try { entry.resizeObserver.disconnect(); } catch (e) { /* ignore */ } }
    if (entry.host.parentNode) entry.host.parentNode.removeChild(entry.host);
    entries.delete(entry.video);
    if (active === entry) active = null;
  }

  function updatePosition(entry) {
    const v = entry.video;
    if (!v || !v.isConnected) return;
    let rect;
    try { rect = v.getBoundingClientRect(); } catch (e) { return; }
    const vw = window.innerWidth || document.documentElement.clientWidth || 0;
    const vh = window.innerHeight || document.documentElement.clientHeight || 0;
    const visible = rect.width >= MIN_W && rect.height >= MIN_H && rect.right > 0 && rect.bottom > 0 && rect.left < vw && rect.top < vh;
    if (!visible) {
      entry.icon.hidden = true;
      if (entry.open) closeEntry(entry);
      return;
    }
    let x = Math.max(rect.left + 8, 6);
    let y = Math.max(rect.top + 8, 6);
    x = Math.min(x, Math.max(6, vw - ICON - 6));
    y = Math.min(y, Math.max(6, vh - ICON - 6));
    entry.rect = rect;
    if (x !== entry.x || y !== entry.y) {
      entry.x = x;
      entry.y = y;
      entry.icon.style.left = x + 'px';
      entry.icon.style.top = y + 'px';
    }
    entry.icon.style.left = entry.x + 'px';
    entry.icon.style.top = entry.y + 'px';
    entry.icon.hidden = false;
    if (entry.open) positionPanel(entry);
  }

  function positionPanel(entry) {
    const panel = entry.panel;
    if (panel.hidden) return;
    const vw = window.innerWidth || 0;
    const vh = window.innerHeight || 0;
    const w = Math.min(PANEL_W, Math.max(200, vw - 16));
    panel.style.width = w + 'px';
    panel.style.left = Math.min(Math.max(entry.x, 8), Math.max(8, vw - w - 8)) + 'px';
    const h = panel.offsetHeight || 200;
    let top = entry.y + ICON + 6;
    if (top + h > vh - 8) top = Math.max(8, entry.y - h - 6);
    panel.style.top = top + 'px';
  }

  function updateAll() {
    for (const entry of [...entries.values()]) {
      if (!entry.video.isConnected) { destroyEntry(entry); continue; }
      updatePosition(entry);
    }
  }

  function scheduleScan() {
    if (scanTimer) return;
    scanTimer = setTimeout(() => { scanTimer = 0; scan(); }, 120);
  }

  function scan() {
    const vids = document.querySelectorAll('video');
    for (const v of vids) if (!entries.has(v)) createEntry(v);
    for (const entry of [...entries.values()]) if (!entry.video.isConnected) destroyEntry(entry);
    updateAll();
  }

  function closeEntry(entry) {
    if (!entry.open) return;
    entry.open = false;
    entry.loadToken += 1;
    entry.loading = false;
    entry.panel.hidden = true;
    entry.icon.setAttribute('aria-expanded', 'false');
    if (active === entry) active = null;
  }

  function closeOthers(entry) {
    for (const other of [...entries.values()]) if (other !== entry) closeEntry(other);
  }

  function setStatus(entry, text, isError) {
    entry.statusEl.hidden = !text;
    entry.statusEl.textContent = text || '';
    entry.statusEl.className = isError ? 'bd-status bd-err' : 'bd-status';
  }

  function setNote(entry, text) {
    entry.noteEl.hidden = !text;
    entry.noteEl.textContent = text || '';
  }

  function setTitle(entry, text) {
    entry.titleEl.hidden = !text;
    entry.titleEl.textContent = text || '';
  }

  function clearBody(entry) {
    while (entry.bodyEl.firstChild) entry.bodyEl.removeChild(entry.bodyEl.firstChild);
  }

  function renderListing(entry, listing) {
    clearBody(entry);
    setNote(entry, '');
    setTitle(entry, listing && listing.title ? listing.title : '');
    const groups = listing && Array.isArray(listing.groups) ? listing.groups : [];
    const notes = listing && Array.isArray(listing.notes) ? listing.notes : [];
    if (groups.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'bd-note';
      empty.textContent = 'No downloadable formats found here.';
      entry.bodyEl.appendChild(empty);
    }
    for (const group of groups) {
      const heading = document.createElement('div');
      heading.className = 'bd-group';
      heading.textContent = group.title || '';
      entry.bodyEl.appendChild(heading);
      const items = Array.isArray(group.items) ? group.items : [];
      for (const item of items) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'bd-item';
        btn.setAttribute('role', 'menuitem');
        btn.textContent = item.label || item.filename || 'Download';
        if (!item.url || typeof item.url !== 'string') {
          btn.disabled = true;
        } else {
          btn.addEventListener('click', (ev) => {
            ev.preventDefault();
            ev.stopPropagation();
            void startDownload(entry, item, btn);
          });
        }
        entry.bodyEl.appendChild(btn);
      }
    }
    if (notes.length > 0) setNote(entry, notes.join('\n'));
    positionPanel(entry);
  }

  async function startDownload(entry, item, btn) {
    btn.disabled = true;
    setStatus(entry, 'Starting download…', false);
    const res = await sendMessage({ type: 'ext.overlayDownload', url: item.url, filename: item.filename || '' });
    if (!entry.open) return;
    if (res && res.ok) {
      setStatus(entry, 'Started in Blood IDM — job ' + (res.jobId === undefined ? '?' : res.jobId), false);
      return;
    }
    btn.disabled = false;
    const err = res && res.error ? res.error : { code: 'E_INTERNAL', message: 'download could not start' };
    if (err.code === 'E_ENGINE_UNAVAILABLE') setStatus(entry, 'Blood IDM is not running. Open Blood IDM and try again.', true);
    else if (err.code === 'E_DUPLICATE') setStatus(entry, 'Already downloading in Blood IDM.', true);
    else setStatus(entry, (err.code || 'E_INTERNAL') + ': ' + (err.message || 'download could not start'), true);
  }

  function requestYouTubePayload() {
    return new Promise((resolve) => {
      let requestId = 'b';
      try {
        const rnd = new Uint32Array(2);
        (window.crypto || {}).getRandomValues ? window.crypto.getRandomValues(rnd) : null;
        requestId += rnd[0].toString(36) + rnd[1].toString(36);
      } catch (e) {
        requestId += Math.random().toString(36).slice(2);
      }
      requestId += Date.now().toString(36);
      let finished = false;
      const cleanup = () => {
        window.removeEventListener('message', onMsg);
        clearTimeout(timer);
      };
      const onMsg = (ev) => {
        if (ev.source !== window) return;
        const d = ev.data;
        if (!d || d.__bloodIdm !== 'youtubeMedia' || d.requestId !== requestId) return;
        if (finished) return;
        finished = true;
        cleanup();
        resolve(d.payload || null);
      };
      const timer = setTimeout(() => {
        if (finished) return;
        finished = true;
        cleanup();
        resolve(null);
      }, 1200);
      window.addEventListener('message', onMsg, false);
      window.postMessage({ __bloodIdm: 'requestYoutubeMedia', requestId }, '*');
    });
  }

  async function loadYouTubeListing(entry, token) {
    let payload = null;
    for (let attempt = 0; attempt < 3 && entry.open && token === entry.loadToken; attempt += 1) {
      payload = await requestYouTubePayload();
      if (payload) break;
      await new Promise((r) => setTimeout(r, 250));
    }
    if (!entry.open || token !== entry.loadToken) return;
    if (!payload) {
      clearBody(entry);
      setNote(entry, 'YouTube player data is not ready yet. Wait for the video to load, then click the icon again.');
      positionPanel(entry);
      return;
    }
    const res = await sendMessage({ type: 'ext.overlayFormats', payload });
    if (!entry.open || token !== entry.loadToken) return;
    if (!res || !res.ok) {
      clearBody(entry);
      const err = res && res.error ? res.error : { code: 'E_INTERNAL', message: 'format list failed' };
      setNote(entry, (err.code || 'E_INTERNAL') + ': ' + (err.message || 'format list failed'));
      positionPanel(entry);
      return;
    }
    renderListing(entry, res.listing || { groups: [], notes: [] });
  }

  async function loadGenericListing(entry, token) {
    const items = [];
    const seen = new Set();
    const video = entry.video;
    const pageTitle = (document.title || '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'video';
    const addLocal = (raw) => {
      const url = absoluteUrl(raw);
      if (!url || seen.has(url)) return;
      seen.add(url);
      items.push({
        url,
        filename: filenameFromUrl(url, pageTitle),
        label: 'Video — ' + filenameFromUrl(url, pageTitle),
        kind: 'video',
      });
    };
    try {
      addLocal(video.currentSrc);
      addLocal(video.src);
      for (const s of video.querySelectorAll('source')) addLocal(s.src);
    } catch (e) { /* detached */ }
    let res = null;
    try { res = await sendMessage({ type: 'ext.getPageMedia' }); } catch (e) { res = null; }
    if (!entry.open || token !== entry.loadToken) return;
    const sniffed = res && res.ok && Array.isArray(res.items) ? res.items : [];
    for (const it of sniffed) {
      const url = absoluteUrl(it && it.url);
      if (!url || seen.has(url)) continue;
      seen.add(url);
      const name = filenameFromUrl(url, pageTitle);
      const size = formatBytes(it.size);
      let text;
      if (it.kind === 'hls') text = 'HLS playlist file (.m3u8), saved as-is — ' + name;
      else if (it.kind === 'dash') text = 'DASH manifest file (.mpd), saved as-is — ' + name;
      else if (it.kind === 'audio') text = 'Audio — ' + name;
      else text = 'Video — ' + name;
      if (size) text += ' · ' + size;
      items.push({ url, filename: name, label: text, kind: it.kind || 'video' });
    }
    const groups = [];
    const videoItems = items.filter((x) => x.kind === 'video');
    const audioItems = items.filter((x) => x.kind === 'audio');
    const streamItems = items.filter((x) => x.kind === 'hls' || x.kind === 'dash');
    if (videoItems.length) groups.push({ key: 'video', title: 'Video', items: videoItems.slice(0, 24) });
    if (audioItems.length) groups.push({ key: 'audio', title: 'Audio', items: audioItems.slice(0, 24) });
    if (streamItems.length) groups.push({ key: 'streams', title: 'Stream playlists', items: streamItems.slice(0, 24) });
    const notes = streamItems.length ? ['Streaming playlists are saved as files; converting HLS/DASH segments is not supported in this build.'] : [];
    renderListing(entry, { title: pageTitle, groups, notes });
  }

  function openEntry(entry) {
    closeOthers(entry);
    entry.open = true;
    active = entry;
    entry.icon.setAttribute('aria-expanded', 'true');
    entry.panel.hidden = false;
    setStatus(entry, '', false);
    setNote(entry, '');
    setTitle(entry, '');
    clearBody(entry);
    const loading = document.createElement('div');
    loading.className = 'bd-title';
    loading.textContent = 'Reading formats…';
    entry.bodyEl.appendChild(loading);
    positionPanel(entry);
    const token = entry.loadToken;
    if (isYouTubePage()) {
      void loadYouTubeListing(entry, token);
    } else {
      void loadGenericListing(entry, token);
    }
  }

  // --- lifecycle ---
  try {
    const observer = new MutationObserver(() => {
      scheduleScan();
    });
    observer.observe(document.documentElement || document, { childList: true, subtree: true });
  } catch (e) { /* observation is best-effort */ }
  document.addEventListener('fullscreenchange', () => {
    for (const entry of entries.values()) appendHost(entry);
    updateAll();
  }, true);
  document.addEventListener('webkitfullscreenchange', () => {
    for (const entry of entries.values()) appendHost(entry);
    updateAll();
  }, true);
  window.addEventListener('scroll', () => updateAll(), true);
  window.addEventListener('resize', () => updateAll(), false);
  setInterval(() => {
    if (entries.size > 0) updateAll();
  }, 600);
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', () => scheduleScan(), { once: true });
  } else {
    scheduleScan();
  }
})();
