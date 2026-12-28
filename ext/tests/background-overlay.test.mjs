import test from 'node:test';
import assert from 'node:assert/strict';

function makeEvent() {
  const fns = [];
  return { addListener: (fn) => fns.push(fn), fns };
}

test('background overlay flow: formats listing, media sniff list, real download.add hand-off', async () => {
  const runtimeEvents = { onInstalled: makeEvent(), onStartup: makeEvent(), onMessage: makeEvent(), onConnect: makeEvent() };
  const contextEvents = { onClicked: makeEvent(), removeAll: (cb) => { if (cb) cb(); }, create: () => {}, update: () => {} };
  const tabsEvents = { onUpdated: makeEvent(), onRemoved: makeEvent() };
  const webRequestEvents = { onHeadersReceived: makeEvent() };
  const engineCalls = [];
  let connectName = null;
  let portMsg = null;

  globalThis.chrome = {
    runtime: {
      ...runtimeEvents,
      id: 'blood-ext-test',
      getURL: (p) => 'chrome-extension://blood-ext-test/' + p,
      connectNative: (name) => {
        connectName = name;
        return {
          onMessage: { addListener: (fn) => { portMsg = fn; } },
          onDisconnect: { addListener: () => {} },
          postMessage: (env) => {
            engineCalls.push(env);
            setTimeout(() => {
              if (env.method === 'hello') {
                portMsg({ v: 1, id: env.id, type: 'response', ok: true, result: { engine: { status: 'ready', version: '0.3.0' } } });
              } else if (env.method === 'download.add') {
                portMsg({ v: 1, id: env.id, type: 'response', ok: true, result: { jobId: 'job-1' } });
              } else if (env.method === 'media.found') {
                portMsg({ v: 1, id: env.id, type: 'response', ok: true, result: { mediaId: 'm1' } });
              }
            }, 0);
          },
          disconnect: () => {},
        };
      },
    },
    downloads: { onCreated: makeEvent(), pause: async () => {}, resume: async () => {}, cancel: async () => {} },
    contextMenus: contextEvents,
    tabs: { ...tabsEvents, query: async () => [], sendMessage: async () => ({}), create: async () => {}, get: async () => null },
    webRequest: webRequestEvents,
    action: { setBadgeText: async () => {}, setBadgeBackgroundColor: async () => {} },
    storage: { session: { get: async () => ({}), set: async () => {} }, local: { get: async () => ({}), set: async () => {} } },
    cookies: { getAll: async () => [{ name: 'TOKEN', value: 'v1', domain: '.googlevideo.com', path: '/', secure: true }] },
  };
  try {
    await import('../src/background.js');
    assert.equal(connectName, null, 'native port stays lazy until a feature needs it');
    const onMessage = runtimeEvents.onMessage.fns[0];
    const call = (msg, sender) => new Promise((resolve) => {
      const ret = onMessage(msg, sender, resolve);
      assert.equal(ret, true);
    });
    const tab = { id: 7, url: 'https://www.youtube.com/watch?v=aqz-KE-bpKQ', title: 'YouTube' };
    const sender = { id: 'blood-ext-test', tab };
    const pageSender = { id: 'blood-ext-test' };

    // 1) formats listing: pure, no engine call
    const payload = {
      videoDetails: { videoId: 'aqz-KE-bpKQ', title: 'Big Buck Bunny' },
      playabilityStatus: { status: 'OK' },
      streamingData: {
        formats: [],
        adaptiveFormats: [
          { itag: 299, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=299', mimeType: 'video/mp4; codecs="avc1.64002A"', bitrate: 6731967, height: 1080, qualityLabel: '1080p60' },
          { itag: 315, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=315', mimeType: 'video/webm; codecs="vp9"', bitrate: 26529656, height: 2160, qualityLabel: '2160p60' },
          { itag: 140, url: 'https://rr1---sn-test.googlevideo.com/videoplayback?id=140', mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130992, contentLength: 10271496 },
        ],
      },
    };
    const fmts = await call({ type: 'ext.overlayFormats', payload }, sender);
    assert.equal(fmts.ok, true);
    assert.deepEqual(fmts.listing.groups.map((g) => g.key), ['video-only', 'audio']);
    assert.equal(fmts.listing.groups[0].items.length, 1);
    assert.match(fmts.listing.notes.join(' '), /2160p60/);
    assert.equal(connectName, null, 'listing must not open the native port');

    // invalid payload is rejected before any engine path
    assert.deepEqual(await call({ type: 'ext.overlayFormats', payload: { nope: 1 } }, sender), { ok: false, error: 'E_BAD_SCHEMA' });

    // 2) overlay download: real download.add record with referer, cookies, UA and filename
    const item = fmts.listing.groups[1].items[0];
    const dl = await call({ type: 'ext.overlayDownload', url: item.url, filename: item.filename }, sender);
    assert.deepEqual(dl, { ok: true, jobId: 'job-1' });
    assert.equal(connectName, 'com.bloodidm.nmh');
    const add = engineCalls.find((c) => c.method === 'download.add');
    assert.ok(add, 'download.add was sent');
    assert.equal(add.params.url, item.url);
    assert.equal(add.params.filename, item.filename);
    assert.equal(add.params.referer, 'https://www.youtube.com/watch?v=aqz-KE-bpKQ');
    assert.deepEqual(add.params.cookies, [{ name: 'TOKEN', value: 'v1' }]);
    assert.equal(typeof add.params.headers['User-Agent'], 'string');
    assert.equal(add.params.start, true);

    // 3) private address is rejected, no engine call
    const before = engineCalls.length;
    const bad = await call({ type: 'ext.overlayDownload', url: 'http://127.0.0.1/x.mp4', filename: 'x.mp4' }, sender);
    assert.equal(bad.ok, false);
    assert.equal(bad.error.code, 'E_INVALID_PARAM');
    assert.equal(engineCalls.length, before);
    assert.deepEqual(await call({ type: 'ext.overlayDownload', url: 'file:///C:/x.mp4' }, sender), { ok: false, error: 'E_BAD_SCHEMA' });

    // 4) page media sniff list feeds the generic overlay menu
    const added = await call({ type: 'ext.mediaCandidates', candidates: [{ url: 'https://example.com/movie.m3u8', tag: 'video', title: 'Movie' }] }, sender);
    assert.equal(added.ok, true);
    assert.equal(added.added, 1);
    const listed = await call({ type: 'ext.getPageMedia' }, sender);
    assert.equal(listed.ok, true);
    assert.equal(listed.items.length, 1);
    assert.equal(listed.items[0].url, 'https://example.com/movie.m3u8');
    assert.equal(listed.items[0].kind, 'hls');
    // page-sender cannot call tab-only overlay messages
    assert.equal((await call({ type: 'ext.overlayDownload', url: 'https://example.com/a.mp4' }, pageSender)).ok, false);
  } finally {
    delete globalThis.chrome;
  }
});
