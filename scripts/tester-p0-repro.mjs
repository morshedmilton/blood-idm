// Independent tester harness (T6a/v0.4): reproduce v0.3 P0 extension failures on the CURRENT build.
// Real Chrome + real extension + real native host + local link page + PUBLIC file URLs; no product code touched.
// The extension address guard blocks 127.0.0.1, so target files must be public URLs (reference hashes fetched by Node).
// Usage: node scripts/tester-p0-repro.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'tester-v04');
const RUN = path.join(FIX, 'run');
const EXT = process.env.TESTER_EXT ? path.resolve(ROOT, process.env.TESTER_EXT) : path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = path.join(ROOT, 'build', 'BloodIDM.exe');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TASK = 'BloodIdmTesterP0Chrome';
const SHOTS = path.join(ROOT, 'logs', 'tester-shots');
const EVP = path.join(ROOT, 'logs', 't6-p0-repro.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function walk(dir, out = []) { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
const scrub = (s) => String(s).replaceAll(ROOT, '.').replaceAll(ROOT.replaceAll('\\', '/'), '.').replaceAll(os.homedir(), '<home>').replaceAll(os.homedir().replaceAll('\\', '/'), '<home>');
function sh(cmd, args, opts = {}) { return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts }); }
function baseEnv() { const e = { ...process.env }; if (!e.SystemRoot) e.SystemRoot = 'C:\\WINDOWS'; if (!e.windir) e.windir = e.SystemRoot; if (!e.USERPROFILE) e.USERPROFILE = os.homedir(); if (!e.LOCALAPPDATA) e.LOCALAPPDATA = path.join(e.USERPROFILE, 'AppData', 'Local'); if (!e.APPDATA) e.APPDATA = path.join(e.USERPROFILE, 'AppData', 'Roaming'); if (!e.TEMP) e.TEMP = path.join(e.USERPROFILE, 'AppData', 'Local', 'Temp'); if (!e.TMP) e.TMP = e.TEMP; if (!e.PATH) e.PATH = e.Path || (e.SystemRoot + '\\System32;' + e.SystemRoot); if (!e.COMSPEC) e.COMSPEC = e.SystemRoot + '\\System32\\cmd.exe'; return e; }
const BASE_ENV = baseEnv();
function derivedChromeId(manifestPath) { const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); const der = Buffer.from(m.key, 'base64'); const h = crypto.createHash('sha256').update(der).digest(); let id = ''; for (let i = 0; i < 16; i++) id += String.fromCharCode(97 + ((h[i] >> 4) & 15)) + String.fromCharCode(97 + (h[i] & 15)); return id; }

const URLS = {
  zip: 'https://github.com/cli/cli/releases/download/v2.63.2/gh_2.63.2_windows_amd64.zip',
  exe: 'https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe',
  pdf: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf',
  dat: 'https://proof.ovh.net/files/10Mb.dat',
  mp4: 'https://mdn.github.io/shared-assets/videos/flower.mp4'
};
const evidence = { startedAt: nowIso(), command: 'node scripts/tester-p0-repro.mjs', ext: {}, urls: URLS, references: {}, scenarios: {}, serverRequests: [] };
let engine = null, desc = null, chromePid = null, B = null, S = null, engStderr = '';
let reqMark = 0;
const isoDir = path.join(RUN, 'LocalAppData');
const isoEnv = { ...BASE_ENV, LOCALAPPDATA: isoDir, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };

function killPid(pid) { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} }
function cleanupOwn() { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -and $_.CommandLine -match 'tester-v04') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" ]); }

function refGet(url, timeoutMs) { return new Promise((resolve) => { const t0 = Date.now(); let redirects = 0; const chain = []; function go(target) { let u; try { u = new URL(target); } catch (e) { resolve({ error: 'bad url' }); return; } const mod = u.protocol === 'https:' ? https : http; const req = mod.request(u, { method: 'GET', headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', 'Accept-Encoding': 'identity', 'Accept': '*/*' } }, (res) => { const status = res.statusCode; chain.push({ status, host: u.host }); if (status >= 300 && status < 400 && res.headers.location && redirects < 8) { res.resume(); redirects += 1; go(new URL(res.headers.location, target).href); return; } const hash = crypto.createHash('sha256'); let bytes = 0; res.on('data', (d) => { bytes += d.length; hash.update(d); }); res.on('end', () => resolve({ status, bytes, sha256: hash.digest('hex'), chain, ms: Date.now() - t0 })); res.on('error', (e) => resolve({ error: String(e.message), chain })); }); req.setTimeout(timeoutMs || 120000, () => req.destroy(new Error('timeout'))); req.on('error', (e) => resolve({ error: String(e.message), chain })); req.end(); } go(url); }); }

function cdpConnect(wsUrl) { return new Promise((resolve, reject) => { const ws = new WebSocket(wsUrl); let next = 1; const pending = new Map(); ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } }; ws.onerror = () => reject(new Error('ws error ' + wsUrl)); ws.onopen = () => resolve({ send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); }, close() { try { ws.close(); } catch (e) {} } }); }); }
async function evalIn(sock, expr) { const r = await sock.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result && r.result.result ? r.result.result.value : undefined; }
async function rpc(method, params) { const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) }); return r.json(); }
async function listTargets(port) { return (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()); }

// --- local LINK page only (file hrefs are public URLs; 127.0.0.1 is blocked by the extension guard) ---
function buildPage() {
  const link = (id, href, text) => '<a id="' + id + '" href="' + href + '" style="display:block;padding:24px;font-size:22px;margin:16px;background:#e8e8e8">' + text + '</a>';
  return '<!doctype html><meta charset="utf-8"><title>Tester file links</title><h1>Tester file links</h1>' + link('zip-link', URLS.zip, 'Download gh zip (GitHub redirect)') + link('exe-link', URLS.exe, 'Download jq.exe (GitHub redirect)') + link('pdf-link', URLS.pdf, 'Download dummy.pdf') + link('dat-link', URLS.dat, 'Download 10Mb.dat') + link('mp4-link', URLS.mp4, 'Download flower.mp4') + '<p id="state">ready</p>';
}
function startServer() {
  return new Promise((resolve) => {
    const page = buildPage();
    const srv = http.createServer((req, res) => {
      evidence.serverRequests.push({ t: nowIso(), path: req.url, ua: req.headers['user-agent'] || '' });
      res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(page);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

// --- engine ---
async function startEngine() {
  fs.rmSync(path.join(isoDir, 'BloodIDM', 'api.json'), { force: true });
  engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  engine.stderr.on('data', (d) => { engStderr += d; });
  const descPath = path.join(isoDir, 'BloodIDM', 'api.json');
  for (let i = 0; i < 150 && !fs.existsSync(descPath); i++) await sleep(100);
  if (!fs.existsSync(descPath)) throw new Error('engine descriptor not written');
  desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
  evidence.engine = { pid: engine.pid, port: desc.port, startedAt: nowIso(), sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size };
}
function killEngine() { if (engine) { killPid(engine.pid); engine = null; } }
async function jobs() { try { const r = await rpc('job.list', {}); return (r.result && r.result.jobs) || []; } catch (e) { return null; } }
function downloadFiles(dir) { return walk(dir).map((p) => { let st = null; try { st = fs.statSync(p); } catch (e) { return null; } return { rel: path.relative(RUN, p), bytes: st.size, sha256: sha256File(p), mtime: st.mtime.toISOString() }; }).filter(Boolean); }
function filesSince(dir, t0) { return downloadFiles(dir).filter((f) => new Date(f.mtime).getTime() >= t0 - 1500); }

async function ensureSW() {
  for (let attempt = 0; attempt < 10; attempt++) {
    const list = await listTargets(evidence.chrome.port);
    const sw = list.find((t) => t.type === 'service_worker' && t.url.indexOf(evidence.chrome.extId) >= 0 && t.url.endsWith('/background.js'));
    if (sw) { try { if (!S) { S = await cdpConnect(sw.webSocketDebuggerUrl); } const id = await evalIn(S, 'chrome.runtime.id'); if (id === evidence.chrome.extId) return S; } catch (e) { try { S.close(); } catch (e2) {} S = null; } }
    await sleep(500);
  }
  throw new Error('extension service worker not reachable');
}
async function swEval(expr) { await ensureSW(); return evalIn(S, expr); }
async function openPage(url, label) {
  const created = await B.send('Target.createTarget', { url });
  const targetId = created.result && created.result.targetId;
  let t = null;
  for (let i = 0; i < 60; i++) { await sleep(250); const list = await listTargets(evidence.chrome.port); t = list.find((x) => x.id === targetId); if (t && t.webSocketDebuggerUrl) break; }
  if (!t) throw new Error('page target not found ' + label);
  const sock = await cdpConnect(t.webSocketDebuggerUrl);
  for (let i = 0; i < 40; i++) { try { const rs = await evalIn(sock, 'document.readyState'); if (rs === 'complete') break; } catch (e) {} await sleep(200); }
  return { targetId, sock, url };
}
async function clickLink(sock, selector) {
  const raw = await evalIn(sock, '(() => { const el = document.querySelector(' + JSON.stringify(selector) + '); if (!el) return null; const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()');
  if (!raw) throw new Error('link not found: ' + selector);
  const { x, y } = JSON.parse(raw);
  await sock.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await sock.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
  await sock.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  return { x, y };
}
async function screenshot(sock, name) { try { const r = await sock.send('Page.captureScreenshot', { format: 'png' }); if (r.result && r.result.data) { fs.mkdirSync(SHOTS, { recursive: true }); const p = path.join(SHOTS, name); fs.writeFileSync(p, Buffer.from(r.result.data, 'base64')); return path.relative(ROOT, p); } } catch (e) {} return null; }
async function openPopup() {
  const created = await B.send('Target.createTarget', { url: 'chrome-extension://' + evidence.chrome.extId + '/popup.html' });
  const tid = created.result.targetId;
  let t = null; for (let i = 0; i < 40; i++) { await sleep(200); const l = await listTargets(evidence.chrome.port); t = l.find((x) => x.id === tid); if (t && t.webSocketDebuggerUrl) break; }
  if (!t) return null;
  const sock = await cdpConnect(t.webSocketDebuggerUrl);
  return { tid, sock };
}
async function popupRead(sock, label) {
  await sleep(1200);
  let out = {};
  try { out = JSON.parse(await evalIn(sock, "JSON.stringify({ status: (document.getElementById('status')||{}).textContent || '', statusAttr: (document.getElementById('status')||{}).dataset ? document.getElementById('status').dataset.status : '', controls: [...document.querySelectorAll('input,button,select,[role=switch],label')].map(e => ({ tag: e.tagName, type: e.type||'', id: e.id||'', text: (e.textContent||'').trim().slice(0,40) })) })")); } catch (e) { out = { error: String(e) }; }
  out.screenshot = await screenshot(sock, 'p0-popup-' + label + '.png');
  return out;
}
async function popupState(label) {
  const pop = await openPopup(); if (!pop) return { error: 'popup target missing' };
  const out = await popupRead(pop.sock, label);
  try { await B.send('Target.closeTarget', { targetId: pop.tid }); } catch (e) {}
  try { pop.sock.close(); } catch (e) {}
  return out;
}
async function stateSnapshot(label, t0) {
  let jl = null; try { jl = await jobs(); } catch (e) { jl = null; }
  let browserDl = null; try { browserDl = JSON.parse(await swEval('chrome.downloads.search({}).then((ds) => JSON.stringify(ds.map((d) => ({ id: d.id, url: d.url, state: d.state, paused: d.paused, error: d.error || null, bytesReceived: d.bytesReceived, totalBytes: d.totalBytes }))))')); } catch (e) { browserDl = 'eval-failed: ' + String(e); }
  return { label, at: nowIso(), engineReachable: jl !== null, engineJobs: jl, browserDownloads: browserDl, browserDlFiles: filesSince(path.join(RUN, 'BrowserDL'), t0), engineFiles: filesSince(path.join(RUN, 'Downloads'), t0) };
}
async function waitForJobOrBrowser(t0, label, ms) {
  const deadline = Date.now() + ms;
  let snap = null;
  while (Date.now() < deadline) {
    await sleep(1000);
    snap = await stateSnapshot(label, t0);
    const jobsDone = Array.isArray(snap.engineJobs) && snap.engineJobs.some((j) => j.state === 'complete');
    const browserDone = Array.isArray(snap.browserDownloads) && snap.browserDownloads.some((d) => d.state === 'complete');
    const browserFailed = Array.isArray(snap.browserDownloads) && snap.browserDownloads.some((d) => d.state === 'interrupted');
    if (jobsDone || browserDone || browserFailed) {
      if (jobsDone || browserFailed) break;
      if (browserDone) { await sleep(1500); snap = await stateSnapshot(label, t0); const later = Array.isArray(snap.engineJobs) && snap.engineJobs.length > 0; if (!later) break; }
    }
  }
  return snap;
}

async function main() {
  cleanupOwn();
  fs.rmSync(RUN, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  for (const d of ['LocalAppData', 'Temp', 'Downloads', 'BrowserDL']) fs.mkdirSync(path.join(RUN, d), { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  cleanupOwn();
  const site = await startServer();
  evidence.server = 'http://127.0.0.1:' + site.port;
  evidence.ext = { path: path.relative(ROOT, EXT), version: JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version, manifestSha256: sha256File(path.join(EXT, 'manifest.json')), backgroundSha256: sha256File(path.join(EXT, 'background.js')), contentSha256: sha256File(path.join(EXT, 'content', 'content.js')), derivedId: derivedChromeId(path.join(EXT, 'manifest.json')) };
  evidence.binaries = { engine: { sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size }, chrome: CHROME, node: process.version };
  for (const [k, url] of Object.entries(URLS)) { evidence.references[k] = await refGet(url, 120000); console.log('REF', k, evidence.references[k].status || evidence.references[k].error, evidence.references[k].bytes, (evidence.references[k].sha256 || '').slice(0, 16)); }

  // launch Chrome headless (de-elevated, isolated profile)
  const prof = path.join(RUN, 'chrome-profile');
  const launcher = path.join(os.tmpdir(), 'bloodidm-tester-p0-launch-' + process.pid + '.cmd');
  const chromeArgs = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--enable-unsafe-extension-debugging', '--window-size=1280,900', 'about:blank'];
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoDir + '"', '"' + CHROME + '" ' + chromeArgs.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
  const tc = sh('schtasks', ['/Create', '/TN', TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (tc.status !== 0) throw new Error('schtasks create failed: ' + tc.stdout + tc.stderr);
  const tr = sh('schtasks', ['/Run', '/TN', TASK]);
  if (tr.status !== 0) throw new Error('schtasks run failed: ' + tr.stdout + tr.stderr);
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('Chrome DevToolsActivePort not written');
  const bport = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  evidence.chrome = { browser: ver.Browser, port: bport, extId: evidence.ext.derivedId };
  try { const pidOut = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' -and $_.CommandLine -match 'tester-v04' -and $_.CommandLine -notmatch '--type=' } | Select-Object -ExpandProperty ProcessId"]); chromePid = Number((pidOut.stdout || '').trim().split(/\r?\n/)[0]) || null; } catch (e) { chromePid = null; }
  B = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  evidence.chrome.loadUnpacked = loaded.result || loaded;
  if (!loaded.result || loaded.result.id !== evidence.ext.derivedId) throw new Error('extension id mismatch: ' + JSON.stringify(loaded.result));
  await B.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(RUN, 'BrowserDL') });
  await sleep(1500);
  evidence.popupColdNoEngine = await popupState('cold-no-engine');

  // ===== S1: engine NOT running, left-click real public file link =====  
  reqMark = evidence.serverRequests.length; const t1 = Date.now();
  const pg1 = await openPage(evidence.server + '/page.html', 's1');
  await sleep(600);
  await screenshot(pg1.sock, 'p0-s1-page.png');
  const click1 = await clickLink(pg1.sock, '#exe-link');
  await sleep(15000);
  evidence.scenarios.s1_click_engine_not_running = { clicked: click1, url: URLS.exe, reference: evidence.references.exe, download: await stateSnapshot('s1', t1), popupAfter: await popupState('s1') };
  try { await B.send('Target.closeTarget', { targetId: pg1.targetId }); } catch (e) {} try { pg1.sock.close(); } catch (e) {}

  // ===== S2: engine running, popup open, left-click public zip link (GitHub redirect) =====
  await startEngine(); await sleep(1200);
  const pop2 = await openPopup(); await sleep(1500);
  evidence.popupWithEngine = pop2 ? await popupRead(pop2.sock, 'with-engine') : { error: 'no popup' };
  await swEval("(() => { if (globalThis.__tester) return 'already'; globalThis.__tester = { events: [] }; chrome.downloads.onCreated.addListener((d) => __tester.events.push({ k: 'created', id: d.id, url: d.url, state: d.state, t: Date.now() })); chrome.downloads.onChanged.addListener((delta) => __tester.events.push({ k: 'changed', id: delta.id, delta: JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(delta).filter(([k]) => k !== 'id').map(([k, v]) => [k, v && typeof v === 'object' && 'current' in v ? v.current : v])))), t: Date.now() })); return 'installed'; })()");
  reqMark = evidence.serverRequests.length; const t2 = Date.now();
  const pg2 = await openPage(evidence.server + '/page.html', 's2'); await sleep(800);
  await screenshot(pg2.sock, 'p0-s2-page.png');
  const click2 = await clickLink(pg2.sock, '#zip-link');
  const snap2 = await waitForJobOrBrowser(t2, 's2', 60000);
  try { snap2.swEvents = JSON.parse(await swEval('JSON.stringify((globalThis.__tester && __tester.events) || [])')); } catch (e) { snap2.swEvents = 'eval-failed'; }
  try { if (pop2) await B.send('Target.closeTarget', { targetId: pop2.tid }); } catch (e) {}
  evidence.scenarios.s2_click_engine_running = { clicked: click2, url: URLS.zip, reference: evidence.references.zip, download: snap2 };
  try { await B.send('Target.closeTarget', { targetId: pg2.targetId }); } catch (e) {} try { pg2.sock.close(); } catch (e) {}

  // ===== S3: engine running, click pdf link (small file) =====
  reqMark = evidence.serverRequests.length; const t3 = Date.now();
  const pg3 = await openPage(evidence.server + '/page.html', 's3'); await sleep(800);
  const click3 = await clickLink(pg3.sock, '#pdf-link');
  const snap3 = await waitForJobOrBrowser(t3, 's3', 20000);
  evidence.scenarios.s3_click_pdf = { clicked: click3, url: URLS.pdf, reference: evidence.references.pdf, download: snap3 };
  try { await B.send('Target.closeTarget', { targetId: pg3.targetId }); } catch (e) {} try { pg3.sock.close(); } catch (e) {}

  // ===== S4: engine killed, click dat link (auto-start path) =====
  killEngine(); await sleep(1200);
  reqMark = evidence.serverRequests.length; const t4 = Date.now();
  const pg4 = await openPage(evidence.server + '/page.html', 's4'); await sleep(800);
  const click4 = await clickLink(pg4.sock, '#dat-link');
  await sleep(12000);
  const ps = await sh('powershell.exe', ['-NoProfile', '-Command', "(Get-Process BloodIDM -ErrorAction SilentlyContinue | Measure-Object).Count"]);
  evidence.scenarios.s4_click_after_engine_killed = { clicked: click4, url: URLS.dat, reference: evidence.references.dat, download: await stateSnapshot('s4', t4), engineProcessCountAfter: Number((ps.stdout || '').trim()) || 0, popupAfter: await popupState('s4') };
  try { await B.send('Target.closeTarget', { targetId: pg4.targetId }); } catch (e) {} try { pg4.sock.close(); } catch (e) {}

  evidence.finishedAt = nowIso();
}

try { await main(); } catch (e) { evidence.fatal = String(e && e.stack ? e.stack : e); console.error('FATAL', evidence.fatal); }
finally {
  try { if (S) S.close(); } catch (e) {}
  try { if (B) B.close(); } catch (e) {}
  killPid(chromePid);
  try { sh('schtasks', ['/Delete', '/TN', TASK, '/F']); } catch (e) {}
  killEngine();
  cleanupOwn();
  try { fs.writeFileSync(EVP, JSON.stringify(JSON.parse(scrub(JSON.stringify(evidence))), null, 2)); } catch (e) { console.error('write evidence failed', e); }
}
process.exit(evidence.fatal ? 1 : 0);