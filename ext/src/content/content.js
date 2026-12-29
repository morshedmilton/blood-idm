// Content script (classic IIFE, isolated world, all frames): reports DOM media candidates,
// captures the right-clicked element for suggested names, and enumerates links. It never talks
// to the extension's background native messaging; only fixed message types are handled.
(() => {
  const api = globalThis.browser ?? globalThis.chrome;
  const MAX_MEDIA = 100;
  const MAX_LINKS = 5000;

  // --- automatic left-click takeover (second net): direct file links and download-attributed anchors ---
  // Kept in sync with core/settings.js DOWNLOAD_EXTENSIONS (classic content script has no module imports).
  const DL_EXTS = new Set(('exe,msi,msix,appx,zip,rar,7z,tar,gz,tgz,bz2,xz,zst,iso,img,dmg,bin,apk,deb,rpm,jar,crx,xpi,torrent,' +
    'mp4,mkv,avi,mov,wmv,webm,flv,m4v,mpg,mpeg,3gp,ts,m2ts,mp3,flac,wav,aac,ogg,opus,m4a,wma,ape,alac,' +
    'pdf,doc,docx,xls,xlsx,ppt,pptx,odt,ods,odp,rtf,epub,mobi,csv,psd,ai,psb,blend,fbx,stl,obj,ttf,otf,woff,woff2,dat,db,sql').split(','));
  let bloodSettings = { enabled: true, excludedSites: [] };

  function loadSettings() {
    try {
      if (!api.storage || !api.storage.local) return;
      const p = api.storage.local.get('bloodSettings');
      if (!p || typeof p.then !== 'function') return;
      p.then((got) => {
        const s = got && got.bloodSettings;
        bloodSettings = {
          enabled: !s || s.enabled !== false,
          excludedSites: s && Array.isArray(s.excludedSites) ? s.excludedSites : [],
        };
      }).catch(() => {});
    } catch { /* storage unavailable */ }
  }
  loadSettings();
  try {
    if (api.storage && api.storage.onChanged && api.storage.onChanged.addListener) {
      api.storage.onChanged.addListener((changes, area) => {
        if (area && area !== 'local') return;
        if (changes && changes.bloodSettings) {
          const s = changes.bloodSettings.newValue;
          bloodSettings = {
            enabled: !s || s.enabled !== false,
            excludedSites: s && Array.isArray(s.excludedSites) ? s.excludedSites : [],
          };
        }
      });
    }
  } catch { /* settings are best-effort */ }

  function siteExcluded(url) {
    let host = '';
    try { host = new URL(url).hostname.toLowerCase(); } catch { return true; }
    if (!host || host === 'localhost' || /^127\./.test(host) || host === '[::1]') return true;
    if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(host)) return true;
    for (const raw of bloodSettings.excludedSites || []) {
      let s = String(raw || '').trim().toLowerCase();
      s = s.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0].replace(/^\*\./, '').replace(/^\./, '');
      if (!s) continue;
      if (host === s || host.endsWith('.' + s)) return true;
    }
    return false;
  }

  function hasFileExtension(url) {
    let pathname = '';
    try { pathname = new URL(url).pathname.toLowerCase(); } catch { return false; }
    const base = pathname.split('/').pop() || '';
    const dot = base.lastIndexOf('.');
    if (dot <= 0 || dot === base.length - 1) return false;
    return DL_EXTS.has(base.slice(dot + 1));
  }

  function onDocumentClick(ev) {
    if (!ev || ev.defaultPrevented || ev.button !== 0 || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    const t = ev.target;
    if (typeof Element !== 'undefined' && !(t instanceof Element)) return;
    const anchor = t && typeof t.closest === 'function' ? t.closest('a[href]') : null;
    if (!anchor) return;
    const href = anchor.href;
    if (typeof href !== 'string' || !/^https?:\/\//i.test(href)) return;
    if (bloodSettings.enabled === false) return;
    const downloadAttr = anchor.getAttribute('download');
    if (downloadAttr === null && !hasFileExtension(href)) return;
    const pageUrl = (typeof document !== 'undefined' && document.baseURI) || '';
    if (siteExcluded(href) || (pageUrl && siteExcluded(pageUrl))) return;
    ev.preventDefault();
    if (ev.stopPropagation) ev.stopPropagation();
    if (ev.stopImmediatePropagation) ev.stopImmediatePropagation();
    try {
      const p = api.runtime.sendMessage({
        type: 'ext.takeoverClick',
        url: href,
        pageUrl,
        filename: downloadAttr || '',
        linkText: (anchor.textContent || '').trim().slice(0, 120),
      });
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch { /* background temporarily unavailable */ }
  }
  try {
    document.addEventListener('click', onDocumentClick, true);
  } catch { /* observation is best-effort */ }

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
