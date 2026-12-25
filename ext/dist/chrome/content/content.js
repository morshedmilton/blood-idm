// Content script (classic IIFE, isolated world, all frames): reports DOM media candidates,
// captures the right-clicked element for suggested names, and enumerates links. It never talks
// to the extension's background native messaging; only fixed message types are handled.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const MAX_MEDIA = 100;
  const MAX_LINKS = 5000;

  function absolute(raw) {
    if (typeof raw !== 'string' || raw.length === 0) return null;
    try {
      return new URL(raw, document.baseURI).href;
    } catch {
      return null;
    }
  }

  // --- media candidates (FR-43): <video>/<audio>/<source> currentSrc/src ---
  function collectMedia() {
    const out = [];
    const seen = new Set();
    const pageTitle = (document.title || '').slice(0, 120);
    const add = (raw, tag) => {
      const abs = absolute(raw);
      if (!abs || seen.has(abs)) return;
      if (!/^https?:\/\//i.test(abs)) return;
      seen.add(abs);
      out.push({ url: abs, tag, title: pageTitle });
    };
    for (const el of document.querySelectorAll('video, audio')) {
      const tag = el.tagName.toLowerCase();
      add(el.currentSrc || el.src || '', tag);
      for (const s of el.querySelectorAll('source')) add(s.src || '', tag);
    }
    for (const s of document.querySelectorAll('source[src]')) {
      const parent = s.closest('video, audio');
      add(s.src || '', parent && parent.tagName.toLowerCase() === 'audio' ? 'audio' : 'video');
    }
    return out.slice(0, MAX_MEDIA);
  }

  function reportMedia() {
    const candidates = collectMedia();
    if (candidates.length === 0) return;
    try {
      const p = api.runtime.sendMessage({ type: 'ext.mediaCandidates', candidates });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch {
      /* background temporarily unavailable */
    }
  }

  let timer = null;
  function scheduleReport() {
    if (timer) return;
    timer = setTimeout(() => {
      timer = null;
      reportMedia();
    }, 200);
  }

  try {
    const observer = new MutationObserver(scheduleReport);
    observer.observe(document.documentElement || document, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['src'],
    });
  } catch {
    /* observation is best-effort */
  }
  document.addEventListener('loadedmetadata', scheduleReport, true);
  document.addEventListener('loadstart', scheduleReport, true);
  document.addEventListener('play', scheduleReport, true);
  scheduleReport();

  // --- context menu target snapshot (FR-42 AC1) ---
  let lastTarget = null;
  document.addEventListener('contextmenu', (ev) => {
    const t = ev.target;
    if (!(t instanceof Element)) {
      lastTarget = null;
      return;
    }
    const link = t.closest('a[href]');
    const media = t.closest('video, audio, img, source');
    lastTarget = {
      linkUrl: link ? link.href : '',
      srcUrl: media ? media.currentSrc || media.src || '' : '',
      downloadAttr: link ? link.getAttribute('download') || '' : '',
      alt: media ? media.getAttribute('alt') || media.getAttribute('title') || '' : '',
      linkText: link ? (link.textContent || '').trim().slice(0, 120) : '',
    };
  }, true);

  // --- link enumeration (FR-42): document + same-origin frames ---
  function collectFrom(doc, out, seen) {
    const selector = 'a[href], area[href], img[src], audio[src], video[src], source[src]';
    for (const el of doc.querySelectorAll(selector)) {
      const raw = el.getAttribute('href') || el.getAttribute('src') || '';
      if (!raw || raw.trim().startsWith('#')) continue;
      let abs;
      try {
        abs = new URL(raw, doc.baseURI).href;
      } catch {
        continue;
      }
      if (!/^https?:\/\//i.test(abs)) continue;
      if (seen.has(abs)) continue;
      seen.add(abs);
      let name = '';
      if (el.tagName === 'A' || el.tagName === 'AREA') name = el.getAttribute('download') || (el.textContent || '').trim();
      else if (el.tagName === 'IMG') name = el.getAttribute('alt') || '';
      name = name.replace(/\s+/g, ' ').trim().slice(0, 255);
      if (name) out.push({ url: abs, name });
      else out.push({ url: abs });
      if (out.length >= MAX_LINKS) return;
    }
    for (const frame of doc.querySelectorAll('iframe, frame')) {
      try {
        const fd = frame.contentDocument;
        if (fd) collectFrom(fd, out, seen);
      } catch {
        /* cross-origin frame */
      }
    }
  }

  function collectLinks() {
    const out = [];
    collectFrom(document, out, new Set());
    return out;
  }

  api.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg !== 'object') return undefined;
    if (sender && sender.id && api.runtime.id && sender.id !== api.runtime.id) return undefined;
    if (msg.type === 'ext.collectLinks') {
      sendResponse({ links: collectLinks() });
      return true;
    }
    if (msg.type === 'ext.getContextSuggestion') {
      sendResponse(lastTarget ? { ...lastTarget } : {});
      return true;
    }
    return undefined;
  });
})();
