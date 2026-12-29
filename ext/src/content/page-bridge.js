// Page-world bridge (MAIN world, classic script, document_start): reads media metadata that the
// page's own player exposes (YouTube playerResponse) and returns a compact, data-only snapshot
// to the isolated overlay when asked over window.postMessage. It never fetches, executes page
// commands, modifies the page or exposes anything except public stream URLs already in the page.
(() => {
  if (window.__bloodIdmPageBridge) return;
  window.__bloodIdmPageBridge = true;

  var MAX_FORMATS = 96;

  function str(v, max) {
    return typeof v === 'string' ? v.slice(0, max) : '';
  }

  function num(v) {
    return typeof v === 'number' && isFinite(v) ? v : null;
  }

  function compactFormat(f) {
    if (!f || typeof f !== 'object') return null;
    var out = {
      itag: num(f.itag),
      mimeType: str(f.mimeType, 127),
      bitrate: num(f.bitrate),
      width: num(f.width),
      height: num(f.height),
      contentLength: num(f.contentLength),
      qualityLabel: str(f.qualityLabel, 32),
      fps: num(f.fps),
      audioQuality: str(f.audioQuality, 40)
    };
    if (typeof f.url === 'string' && f.url.length > 0 && f.url.length <= 8192) out.url = f.url;
    else if (typeof f.signatureCipher === 'string' && f.signatureCipher.length > 0) out.signatureCipher = '1';
    return out;
  }

  function compactResponse(pr) {
    if (!pr || typeof pr !== 'object') return null;
    var sd = pr.streamingData && typeof pr.streamingData === 'object' ? pr.streamingData : null;
    var st = pr.playabilityStatus && typeof pr.playabilityStatus === 'object' ? pr.playabilityStatus : null;
    if (!sd && !st) return null;
    var out = {
      videoDetails: pr.videoDetails && typeof pr.videoDetails === 'object' ? {
        videoId: str(pr.videoDetails.videoId, 32),
        title: str(pr.videoDetails.title, 256),
        isLive: pr.videoDetails.isLive === true
      } : {},
      isLiveContent: pr.videoDetails && pr.videoDetails.isLiveContent === true,
      playabilityStatus: st ? {
        status: str(st.status, 40),
        reason: str(st.reason, 300)
      } : null,
      streamingData: sd ? {
        isLive: sd.isLive === true,
        serverAbr: typeof sd.serverAbrStreamingUrl === 'string' && sd.serverAbrStreamingUrl.length > 0,
        formats: (Array.isArray(sd.formats) ? sd.formats : []).slice(0, MAX_FORMATS).map(compactFormat).filter(Boolean),
        adaptiveFormats: (Array.isArray(sd.adaptiveFormats) ? sd.adaptiveFormats : []).slice(0, MAX_FORMATS).map(compactFormat).filter(Boolean)
      } : null
    };
    return out;
  }

  function readYouTube() {
    var candidates = [];
    try {
      var mp = document.getElementById('movie_player');
      if (mp && typeof mp.getPlayerResponse === 'function') {
        var gp = mp.getPlayerResponse();
        if (gp && gp.streamingData) candidates.push(gp);
      }
    } catch (e) { /* player not ready */ }
    try {
      var flexy = document.querySelector('ytd-watch-flexy');
      if (flexy && flexy.playerData && flexy.playerData.streamingData) candidates.push(flexy.playerData);
    } catch (e) { /* not a watch page */ }
    try {
      if (window.ytplayer && window.ytplayer.config && window.ytplayer.config.args && window.ytplayer.config.args.player_response) {
        var raw = window.ytplayer.config.args.player_response;
        var parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
        if (parsed && parsed.streamingData) candidates.push(parsed);
      }
    } catch (e) { /* embed config unreadable */ }
    try {
      if (window.ytInitialPlayerResponse && window.ytInitialPlayerResponse.streamingData) candidates.push(window.ytInitialPlayerResponse);
    } catch (e) { /* no initial response */ }

    var want = '';
    try {
      var watch = document.querySelector('ytd-watch-flexy');
      if (watch && watch.getAttribute) want = watch.getAttribute('video-id') || '';
    } catch (e) { /* ignore */ }
    if (!want) {
      try {
        var m = /[?&]v=([A-Za-z0-9_-]{6,})/.exec(location.search);
        if (m) want = m[1];
      } catch (e) { /* ignore */ }
    }
    var chosen = null;
    for (var i = 0; i < candidates.length; i += 1) {
      var vid = candidates[i].videoDetails && candidates[i].videoDetails.videoId;
      if (!want || vid === want) { chosen = candidates[i]; break; }
    }
    if (!chosen && candidates.length > 0) chosen = candidates[0];
    if (!chosen) {
      // A playable page with no streamingData yet still should report its status once available.
      try {
        if (window.ytInitialPlayerResponse) chosen = window.ytInitialPlayerResponse;
      } catch (e) { /* ignore */ }
    }
    return compactResponse(chosen);
  }

  window.addEventListener('message', function (ev) {
    if (ev.source !== window) return;
    var d = ev.data;
    if (!d || typeof d !== 'object' || d.__bloodIdm !== 'requestYoutubeMedia') return;
    if (typeof d.requestId !== 'string' || d.requestId.length > 64) return;
    var payload = null;
    try { payload = readYouTube(); } catch (e) { payload = null; }
    try {
      window.postMessage({ __bloodIdm: 'youtubeMedia', requestId: d.requestId, payload: payload }, '*');
    } catch (e) { /* ignore */ }
  }, false);
})();
