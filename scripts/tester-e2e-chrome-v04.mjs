// Independent tester T6a/v0.4 - Chrome human-flow E2E suite (no product code touched).
// Real Chrome (headless, Extensions.loadUnpacked) + real extension + real native host + real engine + public file URLs.
// Usage: node scripts/tester-e2e-chrome-v04.mjs [--ext=tests/fixtures/...] [--nmh=build/blood-nmh-v04-start.exe] [--out=logs/t6-e2e-chrome.json]
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2);
const argOf = (name) => { const a = argv.find((x) => x.startsWith('--' + name + '=')); return a ? a.slice(name.length + 3) : null; };
const FIX = path.join(ROOT, 'tests', 'fixtures', 'tester-v04');
const RUN = path.join(FIX, 'run-chrome');
const EXT = argOf('ext') ? path.resolve(ROOT, argOf('ext')) : path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = argOf('engine') ? path.resolve(ROOT, argOf('engine')) : path.join(ROOT, 'build', 'BloodIDM.exe');
const NMH_OVERRIDE = argOf('nmh') ? path.resolve(ROOT, argOf('nmh')) : null;
const OUT = argOf('out') ? path.resolve(ROOT, argOf('out')) : path.join(ROOT, 'logs', 't6-e2e-chrome.json');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const TASK = 'BloodIdmTesterE2EChrome';
const REG_KEY = 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.bloodidm.nmh';
const SHOTS = path.join(ROOT, 'logs', 'tester-shots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
function walk(dir, out = []) { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
const scrub = (s) => String(s).replaceAll(ROOT, '.').replaceAll(ROOT.replaceAll('\\', '/'), '.').replaceAll(os.homedir(), '<home>').replaceAll(os.homedir().replaceAll('\\', '/'), '<home>');
function sh(cmd, args, opts = {}) { return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, timeout: 60000, ...opts }); }
function baseEnv() { const e = { ...process.env }; if (!e.SystemRoot) e.SystemRoot = 'C:\\WINDOWS'; if (!e.windir) e.windir = e.SystemRoot; if (!e.USERPROFILE) e.USERPROFILE = os.homedir(); if (!e.LOCALAPPDATA) e.LOCALAPPDATA = path.join(e.USERPROFILE, 'AppData', 'Local'); if (!e.APPDATA) e.APPDATA = path.join(e.USERPROFILE, 'AppData', 'Roaming'); if (!e.TEMP) e.TEMP = path.join(e.USERPROFILE, 'AppData', 'Local', 'Temp'); if (!e.TMP) e.TMP = e.TEMP; if (!e.PATH) e.PATH = e.Path || (e.SystemRoot + '\\System32;' + e.SystemRoot); if (!e.COMSPEC) e.COMSPEC = e.SystemRoot + '\\System32\\cmd.exe'; return e; }
const BASE_ENV = baseEnv();
const HOME_DIR = BASE_ENV.USERPROFILE;
const REAL_DL = path.join(HOME_DIR, 'Downloads', 'BloodIDM');
function derivedChromeId(manifestPath) { const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); const der = Buffer.from(m.key, 'base64'); const h = crypto.createHash('sha256').update(der).digest(); let id = ''; for (let i = 0; i < 16; i++) id += String.fromCharCode(97 + ((h[i] >> 4) & 15)) + String.fromCharCode(97 + (h[i] & 15)); return id; }
const URLS = { exe: 'https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe', zip: 'https://github.com/cli/cli/releases/download/v2.63.2/gh_2.63.2_windows_amd64.zip', pdf: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', mp4: 'https://mdn.github.io/shared-assets/videos/flower.mp4', cookie: 'https://httpbingo.org/anything/e2e-cookie.zip' };
const evidence = { startedAt: nowIso(), command: 'node scripts/tester-e2e-chrome-v04.mjs' + (argv.length ? ' ' + argv.join(' ') : ''), urls: URLS, refs: {}, ext: {}, scenarios: {}, pass: {}, notes: [] };
let engine = null, desc = null, descPath = '', chromePid = null, B = null, S = null, engStderr = '';
const isoDir = path.join(RUN, 'LocalAppData');
const isoEnv = { ...BASE_ENV, LOCALAPPDATA: isoDir, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };
let regBackup = null, manifestPath = null;

function killPid(pid) { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} }
function cleanupOwn() { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('chrome.exe','cmd.exe') -and $_.CommandLine -match 'tester-v04[\\\\/]run-chrome' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" ]); }
function refGet(url, timeoutMs) { return new Promise((resolve) => { let redirects = 0; const chain = []; function go(target) { let u; try { u = new URL(target); } catch (e) { resolve({ error: 'bad url' }); return; } const mod = u.protocol === 'https:' ? https : http; const req = mod.request(u, { method: 'GET', headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', 'Accept-Encoding': 'identity', 'Accept': '*/*' } }, (res) => { const status = res.statusCode; chain.push({ status, host: u.host }); if (status >= 300 && status < 400 && res.headers.location && redirects < 8) { res.resume(); redirects += 1; go(new URL(res.headers.location, target).href); return; } const hash = crypto.createHash('sha256'); let bytes = 0; res.on('data', (d) => { bytes += d.length; hash.update(d); }); res.on('end', () => resolve({ status, bytes, sha256: hash.digest('hex'), chain })); res.on('error', (e) => resolve({ error: String(e.message) })); }); req.setTimeout(timeoutMs || 120000, () => req.destroy(new Error('timeout'))); req.on('error', (e) => resolve({ error: String(e.message) })); req.end(); } go(url); }); }
function cdpConnect(wsUrl) { return new Promise((resolve, reject) => { const ws = new WebSocket(wsUrl); let next = 1; const pending = new Map(); ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } }; ws.onerror = () => reject(new Error('ws error ' + wsUrl)); ws.onopen = () => resolve({ send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); }, close() { try { ws.close(); } catch (e) {} } }); }); }
async function evalIn(sock, expr) { const r = await sock.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result && r.result.result ? r.result.result.value : undefined; }
async function listTargets(port) { return (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()); }
async function rpc(method, params, d) { const dd = d || desc; const r = await fetch('http://127.0.0.1:' + dd.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + dd.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) }); return r.json(); }
async function listJobs(d) { try { const r = await rpc('job.list', {}, d); return (r.result && r.result.jobs) || []; } catch (e) { return null; } }

function buildPage() {
  const link = (id, href, text) => '<a id="' + id + '" href="' + href + '" style="display:block;padding:20px;font-size:21px;margin:14px;background:#e8e8e8">' + text + '</a>';
  return '<!doctype html><meta charset="utf-8"><title>Tester E2E links</title><h1>Tester E2E links</h1>' + link('exe-link', URLS.exe, 'Download jq.exe (GitHub redirect)') + link('zip-link', URLS.zip, 'Download gh zip (GitHub redirect)') + link('pdf-link', URLS.pdf, 'Download dummy.pdf') + link('mp4-link', URLS.mp4, 'Download flower.mp4') + link('cookie-link', URLS.cookie, 'Download cookie/header echo .zip') + '<p id="state">ready</p>';
}
function startServer() { return new Promise((resolve) => { const page = buildPage(); const srv = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(page); }); srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port })); }); }

async function startEngineIsolated() { fs.rmSync(path.join(isoDir, 'BloodIDM', 'api.json'), { force: true }); engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] }); engine.stderr.on('data', (d) => { engStderr += d; }); const dp = path.join(isoDir, 'BloodIDM', 'api.json'); for (let i = 0; i < 150 && !fs.existsSync(dp); i++) await sleep(100); if (!fs.existsSync(dp)) throw new Error('engine descriptor not written'); desc = JSON.parse(fs.readFileSync(dp, 'utf8')); evidence.engine = { pid: engine.pid, startedAt: nowIso(), sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size }; }
function killEngine() { if (engine) { killPid(engine.pid); engine = null; } }
async function ensureSW() { for (let attempt = 0; attempt < 12; attempt++) { const list = await listTargets(evidence.chrome.port); const sw = list.find((t) => t.type === 'service_worker' && t.url.indexOf(evidence.chrome.extId) >= 0 && t.url.endsWith('/background.js')); if (sw) { try { if (!S) S = await cdpConnect(sw.webSocketDebuggerUrl); const id = await evalIn(S, 'chrome.runtime.id'); if (id === evidence.chrome.extId) return S; } catch (e) { try { S.close(); } catch (e2) {} S = null; } } await sleep(500); } throw new Error('service worker not reachable'); }
async function swEval(expr) { await ensureSW(); return evalIn(S, expr); }
async function openPage(url) { const created = await B.send('Target.createTarget', { url }); const targetId = created.result.targetId; let t = null; for (let i = 0; i < 60; i++) { await sleep(250); const l = await listTargets(evidence.chrome.port); t = l.find((x) => x.id === targetId); if (t && t.webSocketDebuggerUrl) break; } if (!t) throw new Error('page target missing'); const sock = await cdpConnect(t.webSocketDebuggerUrl); for (let i = 0; i < 40; i++) { try { if ((await evalIn(sock, 'document.readyState')) === 'complete') break; } catch (e) {} await sleep(200); } return { targetId, sock }; }
async function clickLink(sock, selector) { const raw = await evalIn(sock, '(() => { const el = document.querySelector(' + JSON.stringify(selector) + '); if (!el) return null; const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2 }); })()'); if (!raw) throw new Error('link missing ' + selector); const { x, y } = JSON.parse(raw); await sock.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y }); await sock.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 }); await sock.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 }); }
async function screenshot(sock, name) { try { const r = await sock.send('Page.captureScreenshot', { format: 'png' }); if (r.result && r.result.data) { fs.mkdirSync(SHOTS, { recursive: true }); const p = path.join(SHOTS, name); fs.writeFileSync(p, Buffer.from(r.result.data, 'base64')); return path.relative(ROOT, p); } } catch (e) {} return null; }
async function openPopup() { const created = await B.send('Target.createTarget', { url: 'chrome-extension://' + evidence.chrome.extId + '/popup.html' }); const tid = created.result.targetId; let t = null; for (let i = 0; i < 40; i++) { await sleep(200); const l = await listTargets(evidence.chrome.port); t = l.find((x) => x.id === tid); if (t && t.webSocketDebuggerUrl) break; } if (!t) return null; const sock = await cdpConnect(t.webSocketDebuggerUrl); await sleep(1500); return { tid, sock }; }
async function popupRead(pop) { return JSON.parse(await evalIn(pop.sock, "JSON.stringify({ status: (document.getElementById('status')||{}).textContent || '', controls: [...document.querySelectorAll('input,button,select,[role=switch],textarea')].map(e => ({ tag: e.tagName, type: e.type||'', id: e.id||'', text: (e.textContent||'').trim().slice(0,40), checked: e.checked === undefined ? null : e.checked })) })")); }
async function closePopup(pop) { try { await B.send('Target.closeTarget', { targetId: pop.tid }); } catch (e) {} try { pop.sock.close(); } catch (e) {} }
function downloadsIn(dir, since) { return walk(dir).map((p) => { let st = null; try { st = fs.statSync(p); } catch (e) { return null; } return { path: p, rel: path.relative(RUN, p), abs: p, bytes: st.size, mtimeMs: st.mtimeMs, sha256: sha256File(p) }; }).filter(Boolean).filter((f) => f.mtimeMs >= since - 1500); }
async function browserDownloads() { try { return JSON.parse(await swEval('chrome.downloads.search({}).then((ds) => JSON.stringify(ds.map((d) => ({ id: d.id, url: d.url, state: d.state, paused: d.paused, error: d.error || null, bytesReceived: d.bytesReceived, totalBytes: d.totalBytes, filename: d.filename }))))')); } catch (e) { return 'eval-failed: ' + String(e); } }
async function waitJob(d, urlPart, timeoutMs, baselineIds) { const deadline = Date.now() + timeoutMs; let job = null; while (Date.now() < deadline) { await sleep(700); const jobs = await listJobs(d); if (!jobs) continue; const cand = jobs.filter((j) => !(baselineIds && baselineIds.has(j.id))); const j = cand[0] || null; if (j) { job = j; if (['complete', 'error', 'cancelled'].indexOf(j.state) >= 0) break; } } return job; }
async function jobIds(d) { const jobs = await listJobs(d); return new Set((jobs || []).map((j) => j.id)); }

async function main() {
  cleanupOwn();
  fs.rmSync(RUN, { recursive: true, force: true, maxRetries: 6, retryDelay: 400 });
  for (const d of ['LocalAppData', 'Temp', 'Downloads', 'BrowserDL']) fs.mkdirSync(path.join(RUN, d), { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  cleanupOwn();
  const site = await startServer(); evidence.server = 'http://localtest.me:' + site.port; evidence.serverBind = '127.0.0.1:' + site.port + ' (localtest.me resolves to 127.0.0.1; public-looking host so the content-script localhost exclusion does not skip the click net)';
  const mf = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  evidence.ext = { path: path.relative(ROOT, EXT), version: mf.version, manifestSha256: sha256File(path.join(EXT, 'manifest.json')), backgroundSha256: sha256File(path.join(EXT, 'background.js')), contentSha256: sha256File(path.join(EXT, 'content', 'content.js')), derivedId: derivedChromeId(path.join(EXT, 'manifest.json')) };
  evidence.binaries = { engine: { sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size }, chrome: CHROME };
  if (NMH_OVERRIDE) {
    const md = path.join(FIX, 'nmh'); fs.mkdirSync(md, { recursive: true }); manifestPath = path.join(md, 'com.bloodidm.nmh.chrome.json');
    fs.writeFileSync(manifestPath, JSON.stringify({ name: 'com.bloodidm.nmh', description: 'Blood IDM native messaging host (tester override)', path: NMH_OVERRIDE, type: 'stdio', allowed_origins: ['chrome-extension://' + evidence.ext.derivedId + '/'] }, null, 2));
    const q = sh('reg', ['query', REG_KEY, '/ve']); const m = (q.stdout || '').match(/REG_SZ\s+(.+)/); regBackup = m ? m[1].trim() : '';
    const sc = sh('reg', ['add', REG_KEY, '/ve', '/t', 'REG_SZ', '/d', manifestPath, '/f']);
    evidence.nmhOverride = { registryKey: REG_KEY, original: regBackup, overrideManifest: manifestPath, nmhPath: NMH_OVERRIDE, nmhSha256: sha256File(NMH_OVERRIDE), regExit: sc.status };
  }
  for (const [k, url] of Object.entries(URLS)) { evidence.refs[k] = await refGet(url, 120000); console.log('REF', k, evidence.refs[k].status || evidence.refs[k].error, evidence.refs[k].bytes); }

  const prof = path.join(RUN, 'chrome-profile');
  const launcher = path.join(os.tmpdir(), 'bloodidm-tester-e2e-launch-' + process.pid + '.cmd');
  const chromeArgs = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--enable-unsafe-extension-debugging', '--window-size=1280,900', 'about:blank'];
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoDir + '"', '"' + CHROME + '" ' + chromeArgs.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
  const tc = sh('schtasks', ['/Create', '/TN', TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (tc.status !== 0) throw new Error('schtasks create failed: ' + tc.stdout + tc.stderr);
  if (sh('schtasks', ['/Run', '/TN', TASK]).status !== 0) throw new Error('schtasks run failed');
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('Chrome DevToolsActivePort not written');
  const bport = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  evidence.chrome = { browser: ver.Browser, port: bport, extId: evidence.ext.derivedId };
  try { const pidOut = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' -and $_.CommandLine -match 'tester-v04[\\\\/]run-chrome' -and $_.CommandLine -notmatch '--type=' } | Select-Object -ExpandProperty ProcessId"]); chromePid = Number((pidOut.stdout || '').trim().split(/\r?\n/)[0]) || null; } catch (e) {}
  B = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  evidence.chrome.loadUnpacked = loaded.result || loaded;
  if (!loaded.result || loaded.result.id !== evidence.ext.derivedId) throw new Error('extension id mismatch: ' + JSON.stringify(loaded.result));
  await B.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(RUN, 'BrowserDL') });
  await sleep(2000);
  let pop = await openPopup(); if (pop) { evidence.popupInitial = await popupRead(pop); await closePopup(pop); }
  {
    const dp0 = path.join(isoDir, 'BloodIDM', 'api.json');
    let pre = null; try { pre = JSON.parse(fs.readFileSync(dp0, 'utf8')); } catch (e) {}
    evidence.engineBeforeClick = pre ? { autoStartedByExtensionKeepalive: true, pid: pre.pid, port: pre.port } : { autoStartedByExtensionKeepalive: false };
    if (pre && pre.pid) { killPid(pre.pid); await sleep(1200); }
    try { fs.rmSync(dp0, { force: true }); } catch (e) {}
  }
  await sleep(500);

  // ===== S1: cold start, engine NOT running, click a real link -> NMH must auto-start engine and take over ======
  {
    const t0 = Date.now(); const realBefore = new Set(walk(REAL_DL));
    const pg = await openPage(evidence.server + '/page.html'); await sleep(600);
    const shot = await screenshot(pg.sock, 'e2e-chrome-page.png');
    await clickLink(pg.sock, '#exe-link');
    const dp = path.join(isoDir, 'BloodIDM', 'api.json');
    let coldDesc = null; for (let i = 0; i < 80 && !fs.existsSync(dp); i++) await sleep(250);
    if (fs.existsSync(dp)) { try { coldDesc = JSON.parse(fs.readFileSync(dp, 'utf8')); } catch (e) {} }
    let job = null; if (coldDesc) job = await waitJob(coldDesc, 'jq-windows-amd64', 90000, new Set());
    const newReal = walk(REAL_DL).filter((p) => !realBefore.has(p)).map((p) => ({ rel: path.relative(REAL_DL, p), bytes: fs.statSync(p).size, sha256: sha256File(p) }));
    const bd = await browserDownloads();
    const matched = newReal.find((f) => f.sha256 === evidence.refs.exe.sha256 && f.bytes === evidence.refs.exe.bytes);
    evidence.scenarios.s1_cold_click_autostart = { screenshot: shot, engineDescriptorAfterClick: !!coldDesc, engineStartPid: coldDesc ? coldDesc.pid : null, job: job ? { id: job.id, state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, error: job.error || null, url: (job.url || '').slice(0, 160) } : null, newFilesRealDownloads: newReal, fileMatchedRef: !!matched, engineSpawnedPid: coldDesc ? coldDesc.pid : null, browserDownloads: bd };
    if (coldDesc && coldDesc.pid) killPid(coldDesc.pid);
    await sleep(800); try { fs.rmSync(dp, { force: true }); } catch (e) {}
    try { await B.send('Target.closeTarget', { targetId: pg.targetId }); } catch (e) {} try { pg.sock.close(); } catch (e) {}
  }

  // ===== S2: engine running (isolated), popup open, click zip link -> takeover ======
  await startEngineIsolated(); await sleep(1200);
  pop = await openPopup();
  if (pop) { evidence.popupWithEngine = await popupRead(pop); }
  await swEval("(() => { if (globalThis.__tester) return 'already'; globalThis.__tester = { events: [] }; chrome.downloads.onCreated.addListener((d) => __tester.events.push({ k: 'created', id: d.id, url: d.url, state: d.state })); chrome.downloads.onChanged.addListener((delta) => __tester.events.push({ k: 'changed', id: delta.id, delta: JSON.parse(JSON.stringify(Object.fromEntries(Object.entries(delta).filter(([k]) => k !== 'id').map(([k, v]) => [k, v && typeof v === 'object' && 'current' in v ? v.current : v])))) })); return 'installed'; })()");
  {
    const t0 = Date.now(); const base = await jobIds(desc);
    const pg = await openPage(evidence.server + '/page.html'); await sleep(1200);
    let tabInfo = null, linksReply = null, swSettings = null;
    try { tabInfo = JSON.parse(await swEval("chrome.tabs.query({}).then((ts) => JSON.stringify(ts.map((t) => ({ id: t.id, url: t.url, status: t.status }))))")); } catch (e) { tabInfo = String(e); }
    try { const t = Array.isArray(tabInfo) ? tabInfo.find((x) => x.url && x.url.indexOf('/page.html') >= 0) : null; if (t) linksReply = await swEval("chrome.tabs.sendMessage(" + t.id + ", { type: 'ext.collectLinks' }).then((r) => JSON.stringify(r)).catch((e) => 'ERR:' + (e && e.message))"); } catch (e) { linksReply = String(e); }
    try { swSettings = JSON.parse(await swEval("chrome.storage.local.get('bloodSettings').then((o) => JSON.stringify(o.bloodSettings || null))")); } catch (e) { swSettings = String(e); }
    evidence.diagS2 = { tabInfo, linksReply, swSettings };
    await clickLink(pg.sock, '#zip-link');
    const job = await waitJob(desc, 'gh_2.63.2', 90000, base);
    const engFiles = downloadsIn(REAL_DL, t0);
    const matched = engFiles.find((f) => f.sha256 === evidence.refs.zip.sha256 && f.bytes === evidence.refs.zip.bytes);
    const bd = await browserDownloads();
    let swEvents = null; try { swEvents = JSON.parse(await swEval('JSON.stringify((globalThis.__tester && __tester.events) || [])')); } catch (e) { swEvents = 'eval-failed'; }
    evidence.scenarios.s2_click_zip_takeover = { job: job ? { id: job.id, state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, error: job.error || null } : null, engineFiles: engFiles, fileMatchedRef: !!matched, browserDownloads: bd, swEvents };
    try { await B.send('Target.closeTarget', { targetId: pg.targetId }); } catch (e) {} try { pg.sock.close(); } catch (e) {}
  }

  // ===== S3: toggle OFF -> browser downloads normally ======
  {
    if (pop) {
      const before = await evalIn(pop.sock, "document.getElementById('enabled') ? document.getElementById('enabled').checked : null");
      await evalIn(pop.sock, "(() => { const el = document.getElementById('enabled'); if (!el) return 'no-toggle'; el.click(); return el.checked; })()");
      await sleep(1200);
      const stored = JSON.parse(await swEval("chrome.storage.local.get('bloodSettings').then((o) => JSON.stringify(o.bloodSettings || null))"));
      await closePopup(pop); pop = null; await sleep(1200);
      const t0 = Date.now(); const base = await jobIds(desc);
      const pg = await openPage(evidence.server + '/page.html'); await sleep(700);
      await clickLink(pg.sock, '#exe-link');
      for (let i = 0; i < 40; i++) { await sleep(500); const f = downloadsIn(path.join(RUN, 'BrowserDL'), t0); if (f.some((x) => x.sha256 === evidence.refs.exe.sha256)) break; }
      await sleep(2000);
      const bFiles = downloadsIn(path.join(RUN, 'BrowserDL'), t0);
      const bMatch = bFiles.find((f) => f.sha256 === evidence.refs.exe.sha256 && f.bytes === evidence.refs.exe.bytes);
      const jobsAfter = await listJobs(desc); const newJobs = (jobsAfter || []).filter((j) => !base.has(j.id));
      const bd = await browserDownloads();
      evidence.scenarios.s3_toggle_off = { toggleBefore: before, storedSetting: stored, browserFiles: bFiles, browserMatchedRef: !!bMatch, newEngineJobs: newJobs.map((j) => ({ id: j.id, state: j.state, url: (j.url || '').slice(0, 100) })), browserDownloads: bd };
      try { await B.send('Target.closeTarget', { targetId: pg.targetId }); } catch (e) {} try { pg.sock.close(); } catch (e) {}
      // toggle back ON via popup
      pop = await openPopup();
      if (pop) { await evalIn(pop.sock, "(() => { const el = document.getElementById('enabled'); if (!el) return 'no-toggle'; if (!el.checked) el.click(); return el.checked; })()"); await sleep(1000); const stored2 = JSON.parse(await swEval("chrome.storage.local.get('bloodSettings').then((o) => JSON.stringify(o.bloodSettings || null))")); evidence.scenarios.s3_toggle_off = Object.assign(evidence.scenarios.s3_toggle_off, { toggleOnStored: stored2 }); await closePopup(pop); pop = null; }
    } else evidence.scenarios.s3_toggle_off = { error: 'no popup' };
  }

  // ===== S4: site exclusion (github.com) -> browser download; then clear ======
  {
    pop = await openPopup();
    if (pop) {
      await evalIn(pop.sock, "(() => { const ex = document.getElementById('excluded'); const sv = document.getElementById('save-settings'); if (!ex || !sv) return 'no-controls'; ex.value = 'github.com'; sv.click(); return 'saved'; })()");
      await sleep(1200);
      const stored = JSON.parse(await swEval("chrome.storage.local.get('bloodSettings').then((o) => JSON.stringify(o.bloodSettings || null))"));
      await closePopup(pop); pop = null; await sleep(1200);
      const t0 = Date.now(); const base = await jobIds(desc);
      const pg = await openPage(evidence.server + '/page.html'); await sleep(700);
      await clickLink(pg.sock, '#zip-link');
      for (let i = 0; i < 60; i++) { await sleep(500); const f = downloadsIn(path.join(RUN, 'BrowserDL'), t0); if (f.some((x) => x.sha256 === evidence.refs.zip.sha256)) break; }
      await sleep(1500);
      const bFiles = downloadsIn(path.join(RUN, 'BrowserDL'), t0);
      const bMatch = bFiles.find((f) => f.sha256 === evidence.refs.zip.sha256 && f.bytes === evidence.refs.zip.bytes);
      const jobsAfter = await listJobs(desc); const newJobs = (jobsAfter || []).filter((j) => !base.has(j.id));
      evidence.scenarios.s4_site_exclusion = { storedSetting: stored, browserFiles: bFiles, browserMatchedRef: !!bMatch, newEngineJobs: newJobs.map((j) => ({ id: j.id, state: j.state, url: (j.url || '').slice(0, 100) })) };
      try { await B.send('Target.closeTarget', { targetId: pg.targetId }); } catch (e) {} try { pg.sock.close(); } catch (e) {}
      pop = await openPopup(); if (pop) { await evalIn(pop.sock, "(() => { const ex = document.getElementById('excluded'); const sv = document.getElementById('save-settings'); if (!ex || !sv) return 'no-controls'; ex.value = ''; sv.click(); return 'cleared'; })()"); await sleep(1000); await closePopup(pop); pop = null; }
    } else evidence.scenarios.s4_site_exclusion = { error: 'no popup' };
  }

  // ===== S5: toggle ON restored, click dat link -> takeover ======
  {
    const t0 = Date.now(); const base = await jobIds(desc);
    const pg = await openPage(evidence.server + '/page.html'); await sleep(700);
    await clickLink(pg.sock, '#mp4-link');
    const job = await waitJob(desc, 'flower.mp4', 60000, base);
    const engFiles = downloadsIn(REAL_DL, t0);
    const matched = engFiles.find((f) => f.sha256 === evidence.refs.mp4.sha256 && f.bytes === evidence.refs.mp4.bytes);
    evidence.scenarios.s5_mp4_click_on = { job: job ? { id: job.id, state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, error: job.error || null } : null, engineFiles: engFiles, fileMatchedRef: !!matched };
    try { await B.send('Target.closeTarget', { targetId: pg.targetId }); } catch (e) {} try { pg.sock.close(); } catch (e) {}
  }

  // ===== S6: cookie + referer forwarding (httpbingo echo .zip) ======
  {
    const cookiePage = await openPage('https://httpbingo.org/cookies/set?token=e2e123'); await sleep(2500);
    try { await B.send('Target.closeTarget', { targetId: cookiePage.targetId }); } catch (e) {} try { cookiePage.sock.close(); } catch (e) {}
    const t0 = Date.now(); const base = await jobIds(desc);
    const pg = await openPage(evidence.server + '/page.html'); await sleep(700);
    await clickLink(pg.sock, '#cookie-link');
    const job = await waitJob(desc, 'e2e-cookie', 60000, base);
    const engFiles = downloadsIn(REAL_DL, t0);
    let echo = null; let cookieOk = false, refererOk = false;
    for (const f of engFiles) { try { const txt = fs.readFileSync(f.path, 'utf8'); if (txt.indexOf('headers') >= 0) { echo = JSON.parse(txt); const h = echo.headers || {}; const cookie = Array.isArray(h.Cookie) ? h.Cookie.join(';') : String(h.Cookie || h.cookie || ''); const referer = Array.isArray(h.Referer) ? h.Referer.join(' ') : String(h.Referer || h.referer || ''); cookieOk = /token=e2e123/.test(cookie); refererOk = referer.indexOf(evidence.server.replace('http://', '')) >= 0 || referer.indexOf('/page.html') >= 0; } } catch (e) {} }
    evidence.scenarios.s6_cookie_referer = { job: job ? { id: job.id, state: job.state, bytesDone: job.bytesDone, error: job.error || null } : null, files: engFiles.map((f) => ({ rel: f.rel, bytes: f.bytes })), cookieOk, refererOk, echoHeaders: echo ? { Cookie: echo.headers && (echo.headers.Cookie || echo.headers.cookie), Referer: echo.headers && (echo.headers.Referer || echo.headers.referer) } : null };
    try { await B.send('Target.closeTarget', { targetId: pg.targetId }); } catch (e) {} try { pg.sock.close(); } catch (e) {}
  }

  evidence.finishedAt = nowIso();
}

try { await main(); } catch (e) { evidence.fatal = String(e && e.stack ? e.stack : e); console.error('FATAL', evidence.fatal); }
finally {
  try { if (S) S.close(); } catch (e) {} try { if (B) B.close(); } catch (e) {}
  killPid(chromePid);
  try { sh('schtasks', ['/Delete', '/TN', TASK, '/F']); } catch (e) {}
  killEngine();
  cleanupOwn();
  if (regBackup !== null && manifestPath) { try { if (regBackup) sh('reg', ['add', REG_KEY, '/ve', '/t', 'REG_SZ', '/d', regBackup, '/f']); else sh('reg', ['delete', REG_KEY, '/ve', '/f']); evidence.nmhOverrideRestored = true; } catch (e) {} }
  try { fs.writeFileSync(OUT, JSON.stringify(JSON.parse(scrub(JSON.stringify(evidence))), null, 2)); } catch (e) { console.error('write failed', e); }
}
process.exit(evidence.fatal ? 1 : 0);