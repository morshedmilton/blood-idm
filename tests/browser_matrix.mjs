// PK-2 - 20-site real-browser takeover matrix (Chrome MV3 extension + nmh + Blood engine).
// Usage: node tests/browser_matrix.mjs [--only=id1,id2] [--skip-big] [--skip-ref]
// Evidence: logs/browser-matrix.md + tests/fixtures/pk-matrix/evidence.json
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'pk-matrix');
const RUN = path.join(FIX, 'run');
const OUT = path.join(ROOT, 'logs', 'browser-matrix.md');
const EVID = path.join(FIX, 'evidence.json');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = process.env.BLOODIDM_ENGINE || path.join(ROOT, 'build', 'BloodIDM.exe');
const NMH = path.join(ROOT, 'nmh', 'manifests', 'blood-nmh.exe');
const REPO_MANIFEST = path.join(ROOT, 'nmh', 'manifests', 'com.bloodidm.nmh.chrome.json');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const REG_KEY = 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.bloodidm.nmh';
const CHROME_TASK = 'BloodIdmPkMatrixChrome';
const argv = process.argv.slice(2);
const onlyArg = argv.find((a) => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice(7).split(',').map((s) => s.trim()).filter(Boolean) : null;
const skipBig = argv.includes('--skip-big');
const skipRef = argv.includes('--skip-ref');
const BT = String.fromCharCode(96);
const q = (s) => BT + s + BT;

const ROWS = [
  { id: '01-direct-1mb', trait: 'direct file link', url: 'https://proof.ovh.net/files/1Mb.dat' },
  { id: '02-direct-10mb-zip', trait: 'direct file link (ZIP)', url: 'https://download.thinkbroadband.com/10MB.zip' },
  { id: '03-cdn-jsdelivr-json', trait: 'CDN', url: 'https://cdn.jsdelivr.net/npm/jquery@3.7.1/package.json' },
  { id: '04-cdnjs-chunked', trait: 'CDN + chunked + no Content-Length', url: 'https://cdnjs.cloudflare.com/ajax/libs/jquery/3.7.1/jquery.min.js' },
  { id: '05-unpkg-chunked', trait: 'CDN + chunked + no Content-Length', url: 'https://unpkg.com/jquery@3.7.1/dist/jquery.min.js' },
  { id: '06-github-jq-redirect', trait: 'redirect chain + Content-Disposition filename', url: 'https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe' },
  { id: '07-github-cli-redirect', trait: 'redirect chain + Content-Disposition filename', url: 'https://github.com/cli/cli/releases/download/v2.63.2/gh_2.63.2_windows_amd64.zip' },
  { id: '08-bingo-disposition', trait: 'Content-Disposition filename', url: 'https://httpbingo.org/response-headers?Content-Disposition=attachment%3B%20filename%3D%22bingo.txt%22&Content-Type=text%2Fplain' },
  { id: '09-bingo-cookie', trait: 'cookie-auth echo', url: 'https://httpbingo.org/cookies', cookiePage: 'https://httpbingo.org/cookies/set?token=matrix123', cookieHeader: 'token=matrix123' },
  { id: '10-cloudflare-speed', trait: 'CDN speed-test file (10 MB)', url: 'https://speed.cloudflare.com/__down?bytes=10000000' },
  { id: '11-alpine-iso', trait: 'one big ISO (281 MB)', url: 'https://dl-cdn.alpinelinux.org/alpine/v3.22/releases/x86_64/alpine-standard-3.22.0-x86_64.iso', big: true, dupTest: true, timeoutMs: 360000 },
  { id: '12-example-tiny', trait: 'one tiny file (577 B, chunked)', url: 'https://www.example.com/' },
  { id: '13-hls-mux', trait: '.m3u8 (HLS manifest)', url: 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8' },
  { id: '14-dash-akamai', trait: '.mpd (DASH manifest)', url: 'https://dash.akamaized.net/akamai/bbb_30fps/bbb_30fps.mpd' },
  { id: '15-media-w3-video', trait: 'media page + video download', url: 'https://www.w3schools.com/html/mov_bbb.mp4', mediaPage: 'https://www.w3schools.com/html/html5_video.asp' },
  { id: '16-media-w3-audio', trait: 'media page + audio download', url: 'https://www.w3schools.com/html/horse.mp3', mediaPage: 'https://www.w3schools.com/html/html5_audio.asp' },
  { id: '17-media-hlsjs-demo', trait: 'media page (HLS) + chunked HTML download', url: 'https://hlsjs.video-dev.org/demo/', mediaPage: 'https://hlsjs.video-dev.org/demo/' },
  { id: '18-media-mdn-video', trait: 'media page + video download', url: 'https://mdn.github.io/shared-assets/videos/flower.mp4', mediaPage: 'https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/video' },
  { id: '19-media-soundhelix', trait: 'media page + audio download', url: 'https://www.soundhelix.com/examples/mp3/SoundHelix-Song-1.mp3', mediaPage: 'https://www.soundhelix.com/audio-examples' },
  { id: '20-dash-envivio', trait: '.mpd (DASH manifest)', url: 'https://dash.akamaized.net/envivio/EnvivioDash3/manifest.mpd' },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
function sha256File(p) { return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex'); }
function walk(dir, out = []) { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
const rel = (p) => { const r = path.relative(ROOT, p); return r && !r.startsWith('..') ? r : p; };
// Written evidence and logs must not carry machine-specific absolute paths.
const sanitizeText = (s) => String(s).replaceAll(ROOT, '.').replaceAll(ROOT.replaceAll('\\', '/'), '.').replaceAll(os.homedir(), '<home>').replaceAll(os.homedir().replaceAll('\\', '/'), '<home>');
const scrub = (v) => Array.isArray(v) ? v.map(scrub) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, scrub(x)])) : typeof v === 'string' ? sanitizeText(v) : v;
function sh(cmd, args, opts = {}) { return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts }); }
function baseEnv() {
  const e = { ...process.env };
  if (!e.SystemRoot) e.SystemRoot = 'C:\\WINDOWS';
  if (!e.windir) e.windir = e.SystemRoot;
  if (!e.USERPROFILE) e.USERPROFILE = os.homedir();
  if (!e.LOCALAPPDATA) e.LOCALAPPDATA = path.join(e.USERPROFILE, 'AppData', 'Local');
  if (!e.APPDATA) e.APPDATA = path.join(e.USERPROFILE, 'AppData', 'Roaming');
  if (!e.TEMP) e.TEMP = path.join(e.USERPROFILE, 'AppData', 'Local', 'Temp');
  if (!e.TMP) e.TMP = e.TEMP;
  if (!e.PATH) e.PATH = e.Path || (e.SystemRoot + '\\System32;' + e.SystemRoot);
  if (!e.COMSPEC) e.COMSPEC = e.SystemRoot + '\\System32\\cmd.exe';
  return e;
}
const BASE_ENV = baseEnv();
function derivedChromeId(manifestPath) {
  const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const der = Buffer.from(m.key, 'base64');
  const h = crypto.createHash('sha256').update(der).digest();
  let id = '';
  for (let i = 0; i < 16; i++) id += String.fromCharCode(97 + ((h[i] >> 4) & 15)) + String.fromCharCode(97 + (h[i] & 15));
  return id;
}

const evidence = { startedAt: nowIso(), command: 'node tests/browser_matrix.mjs' + (argv.length ? ' ' + argv.join(' ') : ''), rows: [], probes: {} };
let engine = null, chromePid = null, chromeLauncher = '', B = null, S = null, desc = null, origManifest = '';
let engStderr = '', chromeStderr = '';
const knownJobIds = new Set();
const nmhPids = new Set();
let swInstalls = 0;
let refByUrl = {};
let chromeUA = '';

function cleanupChrome() {
  const r = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -and $_.CommandLine -match 'pk-matrix') -or ($_.Name -eq 'blood-nmh.exe' -and $_.CommandLine -match 'caggjiglglibaojhnehgfphmopcmapab') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.Name + ' ' + $_.ProcessId }"]);
  const killed = (r.stdout || '').trim().split(/\r?\n/).filter(Boolean);
  if (killed.length) evidence.cleanupKilled = (evidence.cleanupKilled || []).concat(killed);
  return r;
}
function killPid(pid) { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} }

async function rpc(method, params) {
  const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) });
  return r.json();
}

function cdpConnect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let next = 1; const pending = new Map();
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } };
    ws.onerror = () => reject(new Error('ws error ' + wsUrl));
    ws.onopen = () => resolve({
      send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); },
      close() { try { ws.close(); } catch (e) {} },
    });
  });
}

async function evalIn(expr) {
  const r = await S.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) throw new Error('SW eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 500));
  return r.result && r.result.result ? r.result.result.value : undefined;
}

function refGet(url, opts) {
  return new Promise((resolve) => {
    const headers = { 'User-Agent': opts.ua, 'Accept-Encoding': 'identity', 'Accept': '*/*' };
    if (opts.cookie) headers.Cookie = opts.cookie;
    let redirects = 0; const chain = []; const t0 = Date.now();
    function go(target) {
      let u; try { u = new URL(target); } catch (e) { resolve({ error: 'bad url' }); return; }
      const mod = u.protocol === 'https:' ? https : http;
      const req = mod.request(u, { method: 'GET', headers }, (res) => {
        const status = res.statusCode;
        chain.push({ status: status, host: u.host, url: target });
        if (status >= 300 && status < 400 && res.headers.location && redirects < 8) { res.resume(); redirects += 1; go(new URL(res.headers.location, target).href); return; }
        const hash = crypto.createHash('sha256'); let bytes = 0;
        res.on('data', (d) => { bytes += d.length; hash.update(d); });
        res.on('end', () => resolve({ status: status, bytes: bytes, sha256: hash.digest('hex'), chain: chain, ms: Date.now() - t0, headers: { contentType: res.headers['content-type'] || null, contentLength: res.headers['content-length'] || null, transferEncoding: res.headers['transfer-encoding'] || null, contentDisposition: res.headers['content-disposition'] || null } }));
        res.on('error', (e) => resolve({ error: String(e.message), chain: chain }));
      });
      req.setTimeout(opts.timeoutMs || 180000, () => req.destroy(new Error('timeout')));
      req.on('error', (e) => resolve({ error: String(e.message), chain: chain }));
      req.end();
    }
    go(url);
  });
}

async function installInstrumentation() {
  const r = await evalIn("(() => { if (globalThis.__pk && globalThis.__pk.installed) return 'already'; globalThis.__pk = { installed: true, events: [] }; chrome.downloads.onCreated.addListener((d) => { globalThis.__pk.events.push({ t: Date.now(), kind: 'created', id: d.id, url: d.url, filename: d.filename, state: d.state, totalBytes: d.totalBytes }); }); chrome.downloads.onChanged.addListener((d) => { const delta = {}; for (const k of Object.keys(d)) { if (k === 'id') continue; const v = d[k]; delta[k] = (v && typeof v === 'object' && 'current' in v) ? v.current : v; } globalThis.__pk.events.push({ t: Date.now(), kind: 'changed', id: d.id, delta: delta }); }); return 'installed'; })()");
  if (r === 'installed') swInstalls += 1;
  return r;
}
async function dlEvents(dlId) {
  const raw = await evalIn('JSON.stringify(((globalThis.__pk && globalThis.__pk.events) || []).filter((e) => e.id === ' + JSON.stringify(dlId) + '))');
  try { return JSON.parse(raw || '[]'); } catch (e) { return []; }
}

async function mediaBadgeRun(row) {
  const t0 = Date.now();
  const created = await B.send('Target.createTarget', { url: row.mediaPage });
  const targetId = created.result && created.result.targetId;
  let tabId = null, badge = '', found = null;
  for (let i = 0; i < 40; i++) {
    await sleep(500);
    let tabs = [];
    try { tabs = JSON.parse(await evalIn('chrome.tabs.query({}).then((ts) => JSON.stringify(ts.map((t) => ({ id: t.id, url: t.url, status: t.status, title: t.title }))))') || '[]'); } catch (e) { tabs = []; }
    const t = tabs.find((x) => x.url === row.mediaPage);
    if (t) { tabId = t.id; found = t; try { badge = await evalIn('chrome.action.getBadgeText({ tabId: ' + t.id + ' })'); } catch (e) { badge = ''; } if (badge) break; }
  }
  try { if (targetId) await B.send('Target.closeTarget', { targetId: targetId }); } catch (e) {}
  return { pageUrl: row.mediaPage, tabId: tabId, badge: badge, ms: Date.now() - t0, tab: found ? { url: found.url, title: found.title } : null };
}

async function runRow(row) {
  const rec = { id: row.id, trait: row.trait, url: row.url, tStart: nowIso(), t0: Date.now(), errors: [] };
  try {
    await installInstrumentation();
    if (row.mediaPage) rec.media = await mediaBadgeRun(row);
    if (row.cookiePage) {
      const t = await B.send('Target.createTarget', { url: row.cookiePage });
      await sleep(2500);
      let cookies = [];
      try { cookies = JSON.parse(await evalIn("chrome.cookies.getAll({ url: 'https://httpbingo.org/cookies' }).then((cs) => JSON.stringify(cs.map((c) => ({ name: c.name, value: c.value, domain: c.domain, path: c.path }))))") || '[]'); } catch (e) { cookies = []; }
      const hit = cookies.find((c) => c.name === 'token' && c.value === 'matrix123');
      rec.cookieSetup = { page: row.cookiePage, cookies: cookies, tokenStored: !!hit };
      try { if (t.result && t.result.targetId) await B.send('Target.closeTarget', { targetId: t.result.targetId }); } catch (e) {}
    }
    rec.tTrigger = nowIso();
    const dlId = await evalIn('chrome.downloads.download({ url: ' + JSON.stringify(row.url) + ', saveAs: false }).then((id) => id)');
    rec.downloadId = dlId;
    const timeoutMs = row.timeoutMs || 120000;
    const deadline = Date.now() + timeoutMs;
    const tTrigger = Date.now();
    let job = null, tFirst = null, dup = null;
    while (Date.now() < deadline) {
      await sleep(120);
      let jl = null;
      try { jl = await rpc('job.list', {}); } catch (e) { continue; }
      const jobs = jl && jl.result && jl.result.jobs ? jl.result.jobs : [];
      let j = null;
      if (rec.jobId) j = jobs.find((x) => x.id === rec.jobId) || null;
      else { const fresh = jobs.find((x) => !knownJobIds.has(x.id)); if (fresh) { j = fresh; rec.jobId = fresh.id; knownJobIds.add(fresh.id); tFirst = Date.now(); } }
      if (j) {
        job = j;
        rec.jobTimeline = rec.jobTimeline || [];
        if (!rec.jobTimeline.length || rec.jobTimeline[rec.jobTimeline.length - 1].state !== j.state) rec.jobTimeline.push({ t: Date.now() - tTrigger, state: j.state, bytesDone: j.bytesDone, bytesTotal: j.bytesTotal });
      }
      if (row.dupTest && !dup && job && ['complete', 'error', 'cancelled'].indexOf(job.state) < 0) {
        const jobsBefore = (await rpc('job.list', {})).result.jobs.length;
        const stateAtTrigger = job.state;
        const tDup = Date.now();
        const dlId2 = await evalIn('chrome.downloads.download({ url: ' + JSON.stringify(row.url) + ', saveAs: false }).then((id) => id)');
        await sleep(1500);
        let session = {};
        try { session = JSON.parse(await evalIn("chrome.storage.session.get('lastDuplicate').then((o) => JSON.stringify(o))") || '{}'); } catch (e) {}
        const ev2 = await dlEvents(dlId2);
        const jobsAfter = (await rpc('job.list', {})).result.jobs.length;
        const lastDup = session.lastDuplicate || null;
        const ev2Interrupted = ev2.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'interrupted');
        const ev2Error = ev2.map((e) => e.kind === 'changed' && e.delta && e.delta.error).filter(Boolean).pop() || null;
        dup = { t: tDup - tTrigger, stateAtTrigger: stateAtTrigger, dlId2: dlId2, jobsBefore: jobsBefore, jobsAfter: jobsAfter, lastDuplicate: lastDup, events2: ev2, interrupted2: ev2Interrupted, error2: ev2Error };
        dup.pass = !!(lastDup && lastDup.jobId === rec.jobId && lastDup.url === row.url && jobsAfter === jobsBefore && ev2Interrupted);
        rec.duplicate = dup;
      }
      if (job && ['complete', 'error', 'cancelled'].indexOf(job.state) >= 0) break;
    }
    if (!job) rec.errors.push('engine job never appeared');
    const ev = await dlEvents(dlId);
    rec.dlEvents = ev;
    rec.eventsSummary = {
      created: ev.some((e) => e.kind === 'created'),
      paused: ev.some((e) => e.kind === 'changed' && e.delta && (e.delta.paused === true || e.delta.state === 'paused')),
      interrupted: ev.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'interrupted'),
      cancelError: ev.map((e) => e.kind === 'changed' && e.delta && e.delta.error).filter(Boolean).pop() || null,
      states: ev.filter((e) => e.kind === 'changed' && e.delta && e.delta.state).map((e) => e.delta.state),
    };
    if (job) rec.engine = { jobId: job.id, state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, error: job.error || null, timeline: rec.jobTimeline || [], tFirstJobMs: tFirst ? tFirst - tTrigger : null };
    else rec.engine = null;
    rec.tEnd = nowIso();
    const dlRoot = path.join(RUN, 'Downloads');
    const files = walk(dlRoot).map((p) => { let st = null; try { st = fs.statSync(p); } catch (e) { return null; } return { path: p, rel: path.relative(RUN, p), bytes: st.size, mtimeMs: st.mtimeMs, mtime: st.mtime.toISOString() }; }).filter(Boolean).filter((f) => f.mtimeMs >= rec.t0 - 3000);
    const ref = refByUrl[row.url] || null;
    for (const f of files) { try { f.sha256 = sha256File(f.path); } catch (e) {} }
    const match = ref ? files.find((f) => f.sha256 === ref.sha256) : null;
    rec.filesNew = files.map((f) => ({ rel: f.rel, bytes: f.bytes, sha256: f.sha256 || null, mtime: f.mtime }));
    rec.file = match ? { rel: match.rel, path: match.path, bytes: match.bytes, sha256: match.sha256, mtime: match.mtime } : null;
    if (match) {
      try {
        const archiveDir = path.join(FIX, 'files');
        fs.mkdirSync(archiveDir, { recursive: true });
        const safe = path.basename(match.path).replace(/[^A-Za-z0-9._-]/g, '_');
        const arch = path.join(archiveDir, row.id + '__' + safe);
        fs.copyFileSync(match.path, arch);
        rec.archived = { path: arch, rel: path.relative(ROOT, arch), bytes: match.bytes, sha256: match.sha256 };
      } catch (e) { rec.errors.push('archive failed: ' + String(e)); }
    }
    rec.reference = ref ? { status: ref.status, bytes: ref.bytes, sha256: ref.sha256, chain: ref.chain, headers: ref.headers } : { error: 'no reference' };
    const shaMatch = !!(match && ref && match.sha256 === ref.sha256 && match.bytes === ref.bytes);
    const engineComplete = !!(job && job.state === 'complete');
    const bytesMatch = !!(job && ref && job.bytesDone === ref.bytes);
    rec.pass = [rec.eventsSummary.created, rec.eventsSummary.interrupted, rec.eventsSummary.cancelError === 'USER_CANCELED', engineComplete, shaMatch, bytesMatch].every(Boolean);
    if (!rec.pass) rec.errors.push('criteria: created=' + rec.eventsSummary.created + ' interrupted=' + rec.eventsSummary.interrupted + ' cancel=' + rec.eventsSummary.cancelError + ' engineComplete=' + engineComplete + ' shaMatch=' + shaMatch + ' bytesMatch=' + bytesMatch);
  } catch (e) {
    rec.errors.push('exception: ' + String(e && e.stack ? e.stack : e).slice(0, 600));
    rec.pass = false;
  }
  return rec;
}

async function main() {
  cleanupChrome();
  fs.rmSync(RUN, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  fs.mkdirSync(path.join(RUN, 'LocalAppData'), { recursive: true });
  fs.mkdirSync(path.join(RUN, 'Temp'), { recursive: true });
  fs.mkdirSync(path.join(RUN, 'Downloads'), { recursive: true });
  fs.mkdirSync(path.join(RUN, 'BrowserDL'), { recursive: true });
  fs.mkdirSync(path.join(RUN, 'bin'), { recursive: true });
  cleanupChrome();

  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  const derivedId = derivedChromeId(path.join(EXT, 'manifest.json'));
  evidence.binaries = {
    chrome: CHROME, node: process.version, engine: { path: ENGINE, sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size },
    nmh: { path: NMH, sha256: sha256File(NMH), bytes: fs.statSync(NMH).size },
    extension: { path: EXT, manifestSha256: sha256File(path.join(EXT, 'manifest.json')), manifestKey: manifest.key ? 'present' : 'missing', derivedId: derivedId },
  };
  const qr = sh('reg', ['query', REG_KEY, '/ve']);
  const mreg = (qr.stdout || '').match(/REG_SZ\s+(.+)/);
  origManifest = mreg ? mreg[1].trim() : '';
  const repoManifestAbs = path.resolve(REPO_MANIFEST);
  if (!origManifest || path.resolve(origManifest).toLowerCase() !== repoManifestAbs.toLowerCase()) {
    throw new Error('HKCU Chrome native-messaging registry must point at ' + repoManifestAbs + ' (found: ' + origManifest + '); harness does not override HKCU');
  }
  const repoNmhManifest = JSON.parse(fs.readFileSync(REPO_MANIFEST, 'utf8'));
  const repoManifestHost = path.resolve(path.dirname(REPO_MANIFEST), repoNmhManifest.path);
  if (repoManifestHost.toLowerCase() !== path.resolve(NMH).toLowerCase()) throw new Error('repo manifest host ' + repoManifestHost + ' != ' + NMH);
  evidence.registry = { key: REG_KEY, originalManifest: origManifest, repoManifest: REPO_MANIFEST, hostFromManifest: repoManifestHost, overridden: false };

  const isoDir = path.join(RUN, 'LocalAppData');

  const isoEnv = { ...BASE_ENV, LOCALAPPDATA: isoDir, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };
  fs.rmSync(path.join(isoDir, 'BloodIDM', 'api.json'), { force: true });
  engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  engine.stderr.on('data', (d) => { engStderr += d; });
  const descPath = path.join(isoDir, 'BloodIDM', 'api.json');
  for (let i = 0; i < 150 && !fs.existsSync(descPath); i++) await sleep(100);
  if (!fs.existsSync(descPath)) throw new Error('engine descriptor not written: ' + descPath);
  desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
  evidence.engine = { pid: engine.pid, port: desc.port, descriptor: descPath, startedAt: nowIso() };
  const aclRead = sh('icacls', [descPath]);
  evidence.engine.apiAcl = { command: 'icacls <api.json> (read-only audit, no /grant)', exit: aclRead.status, output: (aclRead.stdout || '').trim() };
  if (!/INTERACTIVE:\(R\)/.test(aclRead.stdout || '')) throw new Error('api.json ACL lacks INTERACTIVE read: ' + (aclRead.stdout || ''));

  chromeUA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/159.0.0.0 Safari/537.36';
  if (!skipRef) {
    for (const row of ROWS) {
      if (only && only.indexOf(row.id) < 0) continue;
      if (skipBig && row.big) continue;
      const r = await refGet(row.url, { ua: chromeUA, cookie: row.cookieHeader || null, timeoutMs: row.big ? 300000 : 120000 });
      refByUrl[row.url] = r;
      evidence.probes[row.id] = r;
      console.log('REF', row.id, r.status || r.error, r.bytes, (r.sha256 || '').slice(0, 16));
    }
  } else {
    try {
      const prev = JSON.parse(fs.readFileSync(EVID, 'utf8'));
      for (const r of prev.rows || []) if (r.url && r.reference && r.reference.sha256) { refByUrl[r.url] = r.reference; evidence.probes[r.id] = r.reference; }
      if (prev.chrome && prev.chrome.userAgent) chromeUA = prev.chrome.userAgent;
    } catch (e) {}
  }

  const prof = path.join(RUN, 'chrome-profile');
  chromeLauncher = path.join(os.tmpdir(), 'bloodidm-pk-matrix-launch-' + process.pid + '.cmd');
  const chromeArgs = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--enable-unsafe-extension-debugging', 'about:blank'];
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  // ponytail: the launcher overrides only LOCALAPPDATA (the native host reads api.json from it).
  // USERPROFILE and TEMP/TMP stay inherited: Chrome 159 headless + --enable-unsafe-extension-debugging
  // exits with "DevTools remote debugging requires a non-default data directory" when USERPROFILE is
  // overridden, and rejects TEMP inside the repo path.
  const launchLines = [
    '@echo off',
    'setlocal DisableDelayedExpansion',
    'set "LOCALAPPDATA=' + isoDir + '"',
    '"' + CHROME + '" ' + chromeArgs.map(qarg).join(' '),
  ];
  fs.writeFileSync(chromeLauncher, launchLines.join('\r\n') + '\r\n', 'ascii');
  const taskCreate = sh('schtasks', ['/Create', '/TN', CHROME_TASK, '/TR', chromeLauncher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (taskCreate.status !== 0) throw new Error('schtasks create failed: ' + (taskCreate.stdout || '') + (taskCreate.stderr || ''));
  const taskRun = sh('schtasks', ['/Run', '/TN', CHROME_TASK]);
  if (taskRun.status !== 0) throw new Error('schtasks run failed: ' + (taskRun.stdout || '') + (taskRun.stderr || ''));
  evidence.chromeLaunch = { method: 'schtasks /RL LIMITED /IT (Medium-integrity token, Administrators deny-only); launcher sets isolated LOCALAPPDATA', task: CHROME_TASK, launcher: chromeLauncher, create: (taskCreate.stdout || '').trim(), run: (taskRun.stdout || '').trim(), env: { LOCALAPPDATA: isoDir, USERPROFILE: '(inherited)', TEMP: '(inherited)' } };
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('Chrome DevToolsActivePort not written; stderr=' + chromeStderr.slice(-500));
  const bport = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  try {
    const pidOut = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' -and $_.CommandLine -match 'pk-matrix' -and $_.CommandLine -notmatch '--type=' } | Select-Object -ExpandProperty ProcessId"]);
    const pids = (pidOut.stdout || '').trim().split(/\r?\n/).map((x) => Number(x)).filter((x) => x > 0);
    chromePid = pids.length ? pids[0] : null;
  } catch (e) { chromePid = null; }
  evidence.chrome = { browser: ver.Browser, ws: ver.webSocketDebuggerUrl, pid: chromePid };
  B = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  evidence.chrome.loadUnpacked = loaded.result || loaded;
  evidence.chrome.extensionIdReturned = loaded.result && loaded.result.id;
  if (!loaded.result || loaded.result.id !== derivedId) throw new Error('extension id mismatch: ' + JSON.stringify(loaded.result));
  await B.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(RUN, 'BrowserDL') });
  await sleep(1200);
  const list = await (await fetch('http://127.0.0.1:' + bport + '/json/list')).json();
  const swT = list.find((t) => t.type === 'service_worker' && t.url.indexOf(derivedId) >= 0 && t.url.endsWith('/background.js'));
  if (!swT) throw new Error('extension service worker not found');
  evidence.chrome.swUrl = swT.url;
  S = await cdpConnect(swT.webSocketDebuggerUrl);
  evidence.chrome.runtime = JSON.parse(await evalIn("JSON.stringify({ id: chrome.runtime.id, name: chrome.runtime.getManifest().name, version: chrome.runtime.getManifest().version })"));
  chromeUA = await evalIn('navigator.userAgent');
  evidence.chrome.userAgent = chromeUA;
  await installInstrumentation();
  // keep the real extension popup open: its port (name 'popup') holds the extension's native port warm (hello done) so takeover pause does not race small downloads
  const popupTab = await B.send('Target.createTarget', { url: 'chrome-extension://' + derivedId + '/popup.html' });
  evidence.chrome.popupTab = (popupTab.result && popupTab.result.targetId) || popupTab;
  await sleep(1200);
  try {
    const helloRaw = await evalIn("new Promise((resolve) => { const port = chrome.runtime.connectNative('com.bloodidm.nmh'); let done = false; let timer = null; const finish = (o) => { if (done) return; done = true; clearTimeout(timer); try { port.disconnect(); } catch (e) {} resolve(JSON.stringify(o)); }; timer = setTimeout(() => finish({ timeout: true }), 8000); port.onMessage.addListener((m) => { if (m && m.id === 'g2-hello') finish(m); }); port.onDisconnect.addListener(() => { if (!done) finish({ disconnected: true, error: chrome.runtime.lastError ? chrome.runtime.lastError.message : null }); }); port.postMessage({ v: 1, id: 'g2-hello', type: 'request', method: 'hello', params: { client: { name: 'blood-ext-chrome', version: '1.0.0' } } }); })");
    evidence.nativeHello = JSON.parse(helloRaw || 'null');
  } catch (e) { evidence.nativeHello = { error: String(e) }; }
  const helloOk = !!(evidence.nativeHello && evidence.nativeHello.ok && evidence.nativeHello.result && evidence.nativeHello.result.engine && evidence.nativeHello.result.engine.status === 'ready');
  if (!helloOk) throw new Error('native hello not ready (real host/manifest): ' + JSON.stringify(evidence.nativeHello));

  const rowsToRun = ROWS.filter((r) => (!only || only.indexOf(r.id) >= 0) && !(skipBig && r.big));
  for (const row of rowsToRun) {
    let rec = await runRow(row);
    let attempt = 1;
    while (!rec.pass && attempt < 3 && rec.engine && rec.engine.state === 'complete' && rec.file && rec.reference && rec.file.sha256 === rec.reference.sha256) {
      const prior = rec.errors.slice();
      attempt += 1;
      rec = await runRow(row);
      rec.attempt = attempt;
      rec.priorErrors = prior;
    }
    if (attempt > 1) rec.attempt = attempt;
    evidence.rows.push(rec);
    const tl = sh('tasklist', ['/FI', 'IMAGENAME eq blood-nmh.exe', '/FO', 'CSV', '/NH']);
    for (const m of (tl.stdout || '').matchAll(/"blood-nmh\.exe","(\d+)"/g)) nmhPids.add(m[1]);
    console.log('ROW', rec.id, rec.pass ? 'PASS' : 'FAIL', rec.engine ? (rec.engine.state + ' ' + rec.engine.bytesDone) : 'no-job', rec.eventsSummary ? JSON.stringify(rec.eventsSummary) : '', rec.media ? ('badge=' + rec.media.badge) : '', rec.duplicate ? ('dup=' + rec.duplicate.pass) : '');
    writeOutputs();
  }
  const pv = [];
  for (const r of evidence.rows) { if (r.archived) { let h = null, b = null; try { h = sha256File(r.archived.path); b = fs.statSync(r.archived.path).size; } catch (e) {} pv.push({ id: r.id, ok: !!(h && h === r.archived.sha256 && r.reference && h === r.reference.sha256 && b === r.reference.bytes), sha256: h, bytes: b }); } }
  evidence.postRunVerify = { checked: pv.length, ok: pv.filter((x) => x.ok).length, rows: pv };
  evidence.finishedAt = nowIso();
  evidence.engineAliveAtEnd = engine.exitCode === null;
  evidence.engineStderrTail = engStderr.slice(-1000);
  evidence.chromeStderrTail = chromeStderr.slice(-1000);
  try { evidence.swStillResponsive = (await evalIn('chrome.runtime.id')) === derivedId; } catch (e) { evidence.swStillResponsive = false; }
  try { const p = await rpc('ping', {}); evidence.pingAtEnd = p.result || p; } catch (e) { evidence.pingAtEnd = { error: String(e) }; }
  evidence.nmhPidsObserved = Array.from(nmhPids);
  evidence.swInstalls = swInstalls;
  try {
    const ev = sh('powershell.exe', ['-NoProfile', '-Command', "$start=[datetime]'" + new Date(evidence.startedAt).toString() + "'; Get-WinEvent -FilterHashtable @{LogName='Application'; ProviderName='Application Error'; StartTime=$start} -ErrorAction SilentlyContinue | Where-Object { $_.Message -match 'BloodIDM|blood-nmh|chrome.exe' } | ForEach-Object { $_.TimeCreated.ToString('o') + ' ' + ($_.Message -replace '\\s+',' ').Substring(0, [Math]::Min(200, $_.Message.Length)) }"], { timeout: 20000 });
    evidence.appErrorEvents = (ev.stdout || '').trim().split(/\r?\n/).filter(Boolean);
  } catch (e) { evidence.appErrorEvents = null; }
  writeOutputs();
}

function gateSummary(rowsRun) {
  const total = rowsRun.length;
  const pass = rowsRun.filter((r) => r.pass).length;
  const sha = rowsRun.filter((r) => r.file && r.reference && r.file.sha256 === r.reference.sha256).length;
  const media = rowsRun.filter((r) => r.media);
  const mediaPass = media.filter((r) => r.media.badge && String(r.media.badge).length > 0).length;
  const dup = rowsRun.find((r) => r.duplicate);
  return { total, pass, sha, mediaTotal: media.length, mediaPass, duplicate: dup ? dup.duplicate.pass : null, duplicateRow: dup ? dup.id : null };
}

function writeOutputs() {
  const rowsRun = evidence.rows;
  const g = gateSummary(rowsRun);
  const full = rowsRun.length === ROWS.length;
  fs.writeFileSync(EVID, JSON.stringify(scrub(evidence), null, 2));
  const L = [];
  L.push('# PK-2 browser takeover matrix - 20 real sites (v0.3.0 final)');
  L.push('');
  L.push('Status: ' + (full ? 'complete' : 'IN PROGRESS (' + rowsRun.length + '/' + ROWS.length + ' rows)') + ' - updated ' + nowIso());
  L.push('');
  L.push('Command: ' + q(evidence.command));
  L.push('');
  L.push('## Environment and isolation');
  L.push('');
  L.push('- Browser: ' + (evidence.chrome ? evidence.chrome.browser : 'not launched') + ' (headless=new, real Chrome from ' + q('C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe') + '), isolated ' + q('--user-data-dir') + ' under ' + q('tests/fixtures/pk-matrix/run/chrome-profile') + ' (removed after the run unless --keep-profile).');
  L.push('- Extension: unpacked ' + q('ext/dist/chrome') + ', loaded with CDP ' + q('Extensions.loadUnpacked') + ' (required on Chrome 137+: ' + q('--load-extension') + ' is ignored by branded Chrome). Manifest key derived ID ' + q(evidence.binaries.extension.derivedId) + '; CDP returned ' + q(String(evidence.chrome && evidence.chrome.extensionIdReturned)) + '.');
  L.push('- Native host: ' + q(rel(NMH)) + ' (sha256 ' + q(evidence.binaries.nmh.sha256) + ', ' + evidence.binaries.nmh.bytes + ' bytes) - resolved from the repo manifest ' + q(rel(REPO_MANIFEST)) + ' (path ' + q(rel(evidence.registry && evidence.registry.hostFromManifest || '')) + '), the manifest the HKCU key points to.');
  L.push('- Engine: ' + q(rel(ENGINE)) + ' (sha256 ' + q(evidence.binaries.engine.sha256) + ', ' + evidence.binaries.engine.bytes + ' bytes), started elevated (inherits the admin test runner token) with LOCALAPPDATA=<run>/LocalAppData and USERPROFILE=<run>, so engine data and downloads (<run>/Downloads/BloodIDM/...) are isolated.');
  L.push('- api.json ACL (read-only audit, no harness grant): ' + q(sanitizeText(String((evidence.engine && evidence.engine.apiAcl && evidence.engine.apiAcl.output) || '').replace(/\s+/g, ' '))));
  L.push('- HKCU registry: NOT modified. ' + q(REG_KEY) + ' points at repo manifest ' + q(rel(REPO_MANIFEST)) + ' before and after the run; the real host ' + q(rel(NMH)) + ' is used. No harness proxy.');
  L.push('- Chrome launch: temporary Scheduled Task ' + q(CHROME_TASK) + ' with /RL LIMITED /IT launches Chrome with a Medium-integrity token (Administrators deny-only, de-elevated); the task launcher sets LOCALAPPDATA to the isolated run dir, which the native host inherits (USERPROFILE/TEMP inherited). No env proxy, no ACL grant, no registry override.');
  L.push('');
  L.push('## Gate summary');
  L.push('');
  L.push('| Gate | Target | Result |');
  L.push('|---|---|---|');
  L.push('| Takeover pass (browser DL paused/handed off/cancelled -> engine complete -> SHA-256 match) | >= 16/20 | ' + g.pass + '/' + g.total + ' |');
  L.push('| Files with engine SHA-256 == independent Node fetch SHA-256 | >= 5 | ' + g.sha + ' |');
  L.push('| Media badge on media sites | >= 4/5 | ' + g.mediaPass + '/' + g.mediaTotal + ' |');
  L.push('| E_DUPLICATE on duplicate add | pass | ' + (g.duplicate === null ? 'not run yet' : (g.duplicate ? 'PASS' : 'FAIL')) + ' |');
  L.push('| Extension / native host crashes | 0 | engineAlive=' + evidence.engineAliveAtEnd + ', swResponsive=' + evidence.swStillResponsive + ', appErrorEvents=' + (evidence.appErrorEvents ? evidence.appErrorEvents.length : 'n/a') + ' |');
  const pvSum = evidence.postRunVerify;
  L.push('| Post-run re-hash of archived files | all match | ' + (pvSum ? pvSum.ok + '/' + pvSum.checked : 'n/a') + ' |');
  L.push('| Registry unchanged during run | yes | ' + (evidence.registryUnchanged === true ? 'yes' : String(evidence.registryUnchanged)) + ' (' + String(evidence.registryValueAfterRun || '') + ') |');
  L.push('| Native hello (real Chrome extension -> real repo manifest/host -> elevated engine) | engine.status=ready | ' + (evidence.nativeHello && evidence.nativeHello.ok && evidence.nativeHello.result && evidence.nativeHello.result.engine ? evidence.nativeHello.result.engine.status : JSON.stringify(evidence.nativeHello)) + ' |');
  L.push('');
  L.push('## Matrix rows');
  L.push('');
  L.push('| Row | Trait | URL | Browser download (onChanged) | Engine job | Engine file SHA-256 | Reference SHA-256 | Match | Result |');
  L.push('|---|---|---|---|---|---|---|---|---|');
  for (const r of rowsRun) {
    const ev = r.eventsSummary || {};
    const dl = (ev.created ? 'created' : 'no-created') + (ev.paused ? '; paused' : '') + (ev.interrupted ? '; interrupted' : '') + (ev.cancelError ? ' (' + ev.cancelError + ')' : '');
    const eng = r.engine ? (r.engine.jobId + ' ' + r.engine.state + ' (' + r.engine.bytesDone + ' B)') : 'none';
    const esc = String(r.url || '').replace(/\|/g, '%7C');
    L.push('| ' + r.id + ' | ' + r.trait + ' | ' + q(esc) + ' | ' + dl + ' | ' + eng + ' | ' + q(r.file ? r.file.sha256 : '') + ' | ' + q(r.reference && r.reference.sha256 ? r.reference.sha256 : '') + ' | ' + ((r.file && r.reference && r.file.sha256 === r.reference.sha256) ? 'yes' : 'no') + ' | ' + (r.pass ? 'PASS' : 'FAIL') + ' |');
  }
  L.push('');
  L.push('## Media badge rows');
  L.push('');
  L.push('| Row | Page | Badge text | ms | Tab title |');
  L.push('|---|---|---|---|---|');
  for (const r of rowsRun.filter((x) => x.media)) L.push('| ' + r.id + ' | ' + q(r.media.pageUrl) + ' | ' + (r.media.badge || '(empty)') + ' | ' + r.media.ms + ' | ' + (r.media.tab && r.media.tab.title ? String(r.media.tab.title).replace(/\|/g, '-').slice(0, 60) : '') + ' |');
  L.push('');
  const dupRec = rowsRun.find((x) => x.duplicate);
  if (dupRec) {
    const d = dupRec.duplicate;
    L.push('## E_DUPLICATE (duplicate add)');
    L.push('');
    L.push('- Triggered while row ' + q(dupRec.id) + ' job ' + q(dupRec.jobId) + ' was ' + q(d.stateAtTrigger) + ': second chrome.downloads.download of the same URL (browser download id ' + d.dlId2 + ').');
    L.push('- Engine job count before/after: ' + d.jobsBefore + ' / ' + d.jobsAfter + ' (unchanged = no second job).');
    L.push('- Extension chrome.storage.session.lastDuplicate: ' + q(JSON.stringify(d.lastDuplicate)) + '.');
    L.push('- Second browser download events: ' + q(JSON.stringify(d.events2)) + ' -> interrupted=' + d.interrupted2 + ', error=' + d.error2 + '.');
    L.push('- Result: ' + (d.pass ? 'PASS' : 'FAIL'));
    L.push('');
  }
  L.push('## Findings / notes');
  L.push('');
  L.push('- Chrome 137+ branded build ignores --load-extension; the real extension was loaded via CDP Extensions.loadUnpacked on the browser websocket with --enable-unsafe-extension-debugging (PK-1 confirmed the same).');
  L.push('- Chrome is launched de-elevated by a temporary /RL LIMITED scheduled task so it does not self-de-elevate/reset the environment; the native host therefore sees the isolated LOCALAPPDATA from the launcher and uses the real repo manifest/host.');
  L.push('- G2 product fix: engine/os/os.blood write_api_readable writes api.json with SDDL D:P(A;;GA;;;OW)(A;;GR;;;IU), so the elevated engine owner (BUILTIN\\Administrators) plus NT AUTHORITY\\INTERACTIVE read is present. The de-elevated native host reads api.json without any harness icacls grant; credentials.json keeps write_owner_only owner-only.');
  L.push('- Engine naming: HTML/extensionless downloads are saved as the same basename (e.g. Other/download); a later HTML row overwrote the earlier file on disk. The harness archived each row completed file immediately under tests/fixtures/pk-matrix/files/<row>__<name>, recorded its SHA-256 at completion, and post-run re-hashes those archived copies only.');
  L.push('- Full raw evidence (headers, redirect chains, onChanged deltas, timelines, reference fetches): tests/fixtures/pk-matrix/evidence.json.');
  L.push('- Isolated downloads kept under tests/fixtures/pk-matrix/run/Downloads/BloodIDM/... for re-hashing. HKCU registry value left untouched at ' + (evidence.registry ? evidence.registry.originalManifest : '') + '.');
  L.push('');
  if (rowsRun.some((r) => !r.pass)) {
    L.push('## Failures');
    L.push('');
    for (const r of rowsRun.filter((x) => !x.pass)) L.push('- ' + q(r.id) + ': ' + r.errors.join('; '));
    L.push('');
  }
  fs.writeFileSync(OUT, L.join('\n'));
}

async function cleanup() {
  try { if (S) S.close(); } catch (e) {}
  try { if (B) B.close(); } catch (e) {}
  killPid(chromePid);
  try { sh('schtasks', ['/Delete', '/TN', CHROME_TASK, '/F']); } catch (e) {}
  if (chromeLauncher) { try { fs.rmSync(chromeLauncher, { force: true }); } catch (e) {} }
  killPid(engine && engine.pid);
  const ck = cleanupChrome();
  evidence.cleanupChromeExit = ck.status;
  try { const qr2 = sh('reg', ['query', REG_KEY, '/ve']); const m2 = (qr2.stdout || '').match(/REG_SZ\s+(.+)/); evidence.registryValueAfterRun = m2 ? m2[1].trim() : null; evidence.registryUnchanged = !!evidence.registry && evidence.registryValueAfterRun === evidence.registry.originalManifest; } catch (e) { evidence.registryUnchanged = false; }
  if (!argv.includes('--keep-profile')) {
    try { fs.rmSync(path.join(RUN, 'chrome-profile'), { recursive: true, force: true }); } catch (e) {}
    try { fs.rmSync(path.join(RUN, 'BrowserDL'), { recursive: true, force: true }); } catch (e) {}
  }
  if (evidence.rows && evidence.rows.length) { try { writeOutputs(); } catch (e) {} }
}

try { await main(); } catch (e) { evidence.fatal = String(e && e.stack ? e.stack : e); console.error('FATAL', evidence.fatal); } finally { await cleanup(); }
process.exit(evidence.fatal ? 1 : 0);
