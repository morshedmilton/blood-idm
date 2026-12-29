// Independent tester (T1b/v0.4): headed Microsoft Edge physical right-click context-menu repro.
// Cloned from tester-menu-repro.mjs; uses Edge, temp HKCU Edge NMH key (restored), isolated profile.
// Usage: node scripts/tester-menu-edge.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'tester-v04');
const MENU = path.join(FIX, 'menu');
const RUN = path.join(MENU, 'run-edge');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = path.join(ROOT, 'build', 'BloodIDM.exe');
const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const TASK = 'BloodIdmTesterMenuEdge';
const TESS = 'C:\\Program Files\\Tesseract-OCR\\tesseract.exe';
const HELPER = path.join(ROOT, 'scripts', 'tester-win-ui.ps1');
const SHOTS = path.join(ROOT, 'logs', 'tester-shots-edge');
const EVP = path.join(ROOT, 'logs', 't6-edge-menu.json');
const NM_KEY = 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.bloodidm.nmh';
const NM_MANIFEST = path.join(FIX, 'nmh', 'com.bloodidm.nmh.chrome.json');
const JQ_URL = 'https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe';
const EXPECTED_BYTES = 985088;
const EXPECTED_SHA = '7451fbbf37feffb9bf262bd97c54f0da558c63f0748e64152dd87b0a07b6d6ab';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const scrub = (s) => String(s).replaceAll(ROOT, '.').replaceAll(ROOT.replaceAll('\\', '/'), '.').replaceAll(os.homedir(), '<home>').replaceAll(os.homedir().replaceAll('\\', '/'), '<home>');
function sh(cmd, args, opts = {}) { return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, ...opts }); }
function ui(...args) { const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', HELPER, ...args], { encoding: 'utf8', timeout: 60000, windowsHide: true }); return { out: (r.stdout || '').trim(), err: (r.stderr || '').trim(), status: r.status }; }
function baseEnv() { const e = { ...process.env }; if (!e.SystemRoot) e.SystemRoot = 'C:\\WINDOWS'; if (!e.windir) e.windir = e.SystemRoot; if (!e.USERPROFILE) e.USERPROFILE = os.homedir(); if (!e.LOCALAPPDATA) e.LOCALAPPDATA = path.join(e.USERPROFILE, 'AppData', 'Local'); if (!e.APPDATA) e.APPDATA = path.join(e.USERPROFILE, 'AppData', 'Roaming'); if (!e.TEMP) e.TEMP = path.join(e.USERPROFILE, 'AppData', 'Local', 'Temp'); if (!e.TMP) e.TMP = e.TEMP; if (!e.PATH) e.PATH = e.Path || (e.SystemRoot + '\\System32;' + e.SystemRoot); if (!e.COMSPEC) e.COMSPEC = e.SystemRoot + '\\System32\\cmd.exe'; return e; }
const BASE_ENV = baseEnv();
function derivedChromeId(manifestPath) { const m = JSON.parse(fs.readFileSync(manifestPath, 'utf8')); const der = Buffer.from(m.key, 'base64'); const h = crypto.createHash('sha256').update(der).digest(); let id = ''; for (let i = 0; i < 16; i++) id += String.fromCharCode(97 + ((h[i] >> 4) & 15)) + String.fromCharCode(97 + (h[i] & 15)); return id; }
const evidence = { startedAt: nowIso(), command: 'node scripts/tester-menu-edge.mjs', browser: 'Microsoft Edge', ext: {}, scenarios: {}, expected: { url: JQ_URL, bytes: EXPECTED_BYTES, sha256: EXPECTED_SHA } };
let engine = null, desc = null, edgePid = null, B = null, pageSock = null;
const isoDir = path.join(RUN, 'LocalAppData');
const isoEnv = { ...BASE_ENV, LOCALAPPDATA: isoDir, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };
const SHOTDIR = SHOTS;
function killPid(pid) { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} }
function cleanupOwn() { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -match 'tester-v04[\\\\/]menu[\\\\/]run-edge|bloodidm-tester-menu-edge-launch' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" ]); }
function cdpConnect(wsUrl) { return new Promise((resolve, reject) => { const ws = new WebSocket(wsUrl); let next = 1; const pending = new Map(); ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } }; ws.onerror = () => reject(new Error('ws error ' + wsUrl)); ws.onopen = () => resolve({ send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); }, close() { try { ws.close(); } catch (e) {} } }); }); }
async function evalIn(sock, expr) { const r = await sock.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400)); return r.result && r.result.result ? r.result.result.value : undefined; }
async function rpc(method, params) { const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) }); return r.json(); }
async function listTargets(port) { return (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()); }
function startServer() { return new Promise((resolve) => { const link = (id, href, text) => '<a id="' + id + '" href="' + href + '" style="display:block;padding:24px;font-size:22px;margin:16px;background:#e8e8e8">' + text + '</a>'; const page = '<!doctype html><meta charset="utf-8"><title>Tester file links</title><h1>Tester file links</h1>' + link('exe-link', JQ_URL, 'Download jq.exe (GitHub redirect)'); const srv = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(page); }); srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port })); }); }
async function startEngine() { fs.rmSync(path.join(isoDir, 'BloodIDM', 'api.json'), { force: true }); engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] }); const descPath = path.join(isoDir, 'BloodIDM', 'api.json'); for (let i = 0; i < 150 && !fs.existsSync(descPath); i++) await sleep(100); if (!fs.existsSync(descPath)) throw new Error('engine descriptor not written'); desc = JSON.parse(fs.readFileSync(descPath, 'utf8')); evidence.engine = { pid: engine.pid, startedAt: nowIso(), sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size }; }
function killEngine() { if (engine) { killPid(engine.pid); engine = null; } }
async function jobs() { try { const r = await rpc('job.list', {}); return (r.result && r.result.jobs) || []; } catch (e) { return null; } }
function ocr(png, psm) { const r = spawnSync(TESS, [png, 'stdout', '-l', 'eng', '--psm', (psm || '11'), 'tsv'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, windowsHide: true }); const lines = {}; for (const row of (r.stdout || '').split(/\r?\n/).slice(1)) { const c = row.split('\t'); if (c.length < 12) continue; const txt = (c[11] || '').trim(); if (!txt) continue; const key = c[2] + '-' + c[3] + '-' + c[4]; const left = Number(c[6]), top = Number(c[7]), w = Number(c[8]), h = Number(c[9]); if (!lines[key]) lines[key] = { words: [], left, top, right: left + w, bottom: top + h }; const L = lines[key]; L.words.push({ text: txt, left, top, right: left + w, bottom: top + h, conf: Number(c[10]) }); L.left = Math.min(L.left, left); L.top = Math.min(L.top, top); L.right = Math.max(L.right, left + w); L.bottom = Math.max(L.bottom, top + h); } return Object.values(lines).map((L) => ({ text: L.words.map((w) => w.text).join(' '), left: L.left, top: L.top, right: L.right, bottom: L.bottom, words: L.words })); }
async function menuShot(label, clickX, clickY) {
  fs.mkdirSync(SHOTDIR, { recursive: true });
  const png = path.join(SHOTDIR, 'menu-' + label + '.png');
  const cap = ui('screenshot', png);
  await sleep(200);
  const crop = path.join(SHOTDIR, 'menu-' + label + '-crop.png');
  ui('crop', png, String(clickX - 14), String(clickY - 14), '520', '560', crop);
  const linesCrop = ocr(crop, '6');
  const linesFull = ocr(png, '11');
  const hit = linesCrop.find((L) => /Download/i.test(L.text) && /Blood/i.test(L.text));
  let lum = null;
  if (hit) { const r = ui('pixels', crop, String(hit.left), String(hit.top), String(Math.min(hit.right, hit.left + 380)), String(Math.min(hit.bottom, hit.top + 40))); try { lum = JSON.parse(r.out); } catch (e) { lum = { raw: r.out, err: r.err }; } }
  return { screenshot: path.relative(ROOT, png), crop: path.relative(ROOT, crop), capture: cap.out, cropLines: linesCrop.map((L) => L.text), fullLines: linesFull.map((L) => L.text).slice(0, 60), menu: hit ? { text: hit.text, box: { left: hit.left, top: hit.top, right: hit.right, bottom: hit.bottom }, luminance: lum } : null };
}
async function physicalPoint(sel) { const raw = await evalIn(pageSock, '(() => { const el = document.querySelector(' + JSON.stringify(sel) + '); if (!el) return null; const r = el.getBoundingClientRect(); return JSON.stringify({ x: window.screenX + r.x + r.width / 2, y: window.screenY + (window.outerHeight - window.innerHeight) + r.y + r.height / 2, dpr: window.devicePixelRatio, screenX: window.screenX, screenY: window.screenY, outerW: window.outerWidth, outerH: window.outerHeight, innerW: window.innerWidth, innerH: window.innerHeight }); })()'); if (!raw) return null; const p = JSON.parse(raw); return { cssX: p.x, cssY: p.y, x: Math.round(p.x * p.dpr), y: Math.round(p.y * p.dpr), meta: p }; }
function foreground() { try { return JSON.parse(ui('foreground').out); } catch (e) { return { raw: ui('foreground').out }; } }
function edgeWindow(action) {
  const windowActions = action === 'focus'
    ? "[EdgeUi]::ShowWindow($p.MainWindowHandle, 9) | Out-Null; [EdgeUi]::SetWindowPos($p.MainWindowHandle, [IntPtr](-1), 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null; [EdgeUi]::BringWindowToTop($p.MainWindowHandle) | Out-Null; [EdgeUi]::SetForegroundWindow($p.MainWindowHandle) | Out-Null; Write-Output ('focused pid=' + $p.Id + ' title=' + $p.MainWindowTitle)"
    : "[EdgeUi]::SetWindowPos($p.MainWindowHandle, [IntPtr](-2), 0, 0, 0, 0, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null; Write-Output ('normal pid=' + $p.Id)";
  const ps = "Add-Type @'\nusing System; using System.Runtime.InteropServices;\npublic class EdgeUi { [DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h, int n); [DllImport(\"user32.dll\")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int X, int Y, int cx, int cy, uint flags); [DllImport(\"user32.dll\")] public static extern bool BringWindowToTop(IntPtr h); }\n'@\n$p = Get-Process msedge -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -like '*Tester file links*' } | Select-Object -First 1\nif ($p) { " + windowActions + " } else { Write-Output 'no edge window' }";
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { encoding: 'utf8', timeout: 30000, windowsHide: true });
  return (r.stdout || '').trim() || (r.stderr || '').trim();
}
function readNmKey() { const r = sh('reg', ['query', NM_KEY, '/ve']); if (r.status !== 0) return { existed: false, value: null }; const m = /REG_SZ\s+(.+?)\s*$/m.exec(r.stdout || ''); return { existed: true, value: m ? m[1].trim() : null, raw: (r.stdout || '').trim() }; }
function writeNmKey(value) { if (value === null) return sh('reg', ['delete', NM_KEY, '/ve', '/f']); return sh('reg', ['add', NM_KEY, '/ve', '/t', 'REG_SZ', '/d', value, '/f']); }
let nmBackup = null;
function installNmKey() { nmBackup = readNmKey(); const wr = writeNmKey(NM_MANIFEST); evidence.nmh = { key: NM_KEY, manifest: path.relative(ROOT, NM_MANIFEST), manifestPath: JSON.parse(fs.readFileSync(NM_MANIFEST, 'utf8')).path, previous: nmBackup, setStatus: wr.status, setOut: (wr.stdout || '').trim() }; if (wr.status !== 0) throw new Error('failed to set temp Edge NMH key: ' + wr.stdout + wr.stderr); }
function restoreNmKey() { if (!nmBackup) return; const wr = nmBackup.value !== null ? writeNmKey(nmBackup.value) : writeNmKey(null); evidence.nmh.restored = { status: wr.status, now: readNmKey(), matchesPrevious: (readNmKey().value || null) === (nmBackup.value || null) }; }
async function rightClickLink(label) {
  ui('esc'); await sleep(250);
  const focusOut = edgeWindow('focus'); await sleep(900);
  const fg = foreground();
  await sleep(300);
  const pt = await physicalPoint('#exe-link');
  ui('click', String(pt.x), String(pt.y), 'right');
  await sleep(1200);
  const shot = await menuShot(label, pt.x, pt.y);
  return { clickPoint: { x: pt.x, y: pt.y, meta: pt.meta }, focusOut, foreground: fg, shot };
}

async function main() {
  cleanupOwn();
  fs.rmSync(RUN, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  for (const d of ['LocalAppData', 'Temp', 'Downloads', 'BrowserDL']) fs.mkdirSync(path.join(RUN, d), { recursive: true });
  fs.mkdirSync(SHOTDIR, { recursive: true });
  cleanupOwn();
  installNmKey();
  evidence.edgeVersion = sh('powershell.exe', ['-NoProfile', '-Command', "(Get-Item '" + EDGE + "').VersionInfo.ProductVersion"]).stdout.trim();
  const site = await startServer(); evidence.sitePort = site.port;
  evidence.ext = { version: JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version, manifestSha256: sha256File(path.join(EXT, 'manifest.json')), backgroundSha256: sha256File(path.join(EXT, 'background.js')), derivedId: derivedChromeId(path.join(EXT, 'manifest.json')) };
  evidence.binaries = { engine: { sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size } };
  const prof = path.join(RUN, 'edge-profile');
  const launcher = path.join(os.tmpdir(), 'bloodidm-tester-menu-edge-launch-' + process.pid + '.cmd');
  const edgeArgs = ['--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--window-position=70,50', '--window-size=1180,800', '--enable-unsafe-extension-debugging', '--disable-features=msEdgeFirstRunExperience,msEdgeSyncPromo', '--disable-sync', '--inprivate', '--no-service-autorun', 'about:blank'];
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoDir + '"', '"' + EDGE + '" ' + edgeArgs.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
  const tc = sh('schtasks', ['/Create', '/TN', TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (tc.status !== 0) throw new Error('schtasks create failed: ' + tc.stdout + tc.stderr);
  const tr = sh('schtasks', ['/Run', '/TN', TASK]);
  if (tr.status !== 0) throw new Error('schtasks run failed: ' + tr.stdout + tr.stderr);
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 240 && !fs.existsSync(portFile); i++) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('Edge DevToolsActivePort not written');
  const bport = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  evidence.edge = { browser: ver.Browser, port: bport, extId: evidence.ext.derivedId, userAgent: ver['User-Agent'] };
  try { const pidOut = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'msedge.exe' -and $_.CommandLine -match 'tester-v04[\\\\/]menu[\\\\/]run-edge' -and $_.CommandLine -notmatch '--type=' } | Select-Object -ExpandProperty ProcessId"]); edgePid = Number((pidOut.stdout || '').trim().split(/\r?\n/)[0]) || null; } catch (e) { edgePid = null; }
  B = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  evidence.edge.loadUnpacked = loaded.result || loaded;
  await B.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(RUN, 'BrowserDL') });
  await sleep(2000);
  const created = await B.send('Target.createTarget', { url: 'http://127.0.0.1:' + site.port + '/page.html' });
  const tid = created.result.targetId;
  let t = null; for (let i = 0; i < 80; i++) { await sleep(250); const l = await listTargets(bport); t = l.find((x) => x.id === tid); if (t && t.webSocketDebuggerUrl) break; }
  pageSock = await cdpConnect(t.webSocketDebuggerUrl);
  await sleep(1500);
  await pageSock.send('Page.bringToFront', {});
  await sleep(1000);
  evidence.focus = edgeWindow('focus');
  await sleep(700);

  // Warm the extension and engine: start engine, open popup (hello), keep it open.
  await startEngine(); await sleep(1800);
  const pop = await B.send('Target.createTarget', { url: 'chrome-extension://' + evidence.ext.derivedId + '/popup.html' });
  const popId = pop.result.targetId;
  await sleep(3000);
  let popState = {};
  try { const l = await listTargets(bport); const pt = l.find((x) => x.id === popId); if (pt) { const ps = await cdpConnect(pt.webSocketDebuggerUrl); popState = JSON.parse(await evalIn(ps, "JSON.stringify({ status: (document.getElementById('status')||{}).textContent || '', title: document.title })")); ps.close(); } else popState = { error: 'popup target missing' }; } catch (e) { popState = { error: String(e) }; }
  evidence.popup = popState;
  try { await B.send('Target.activateTarget', { targetId: tid }); } catch (e) {}
  await sleep(700);
  evidence.scenarios.after_popup_ready = await rightClickLink('after-popup-ready');
  let menuClick = null, jobsAfterMenu = null, jobWait = null, downloadedFile = null;
  const hit = evidence.scenarios.after_popup_ready.shot ? evidence.scenarios.after_popup_ready.shot.menu : null;
  if (hit) {
    const p = evidence.scenarios.after_popup_ready.clickPoint;
    const cx = Math.round(p.x - 14 + (hit.box.left + hit.box.right) / 2);
    const cy = Math.round(p.y - 14 + (hit.box.top + hit.box.bottom) / 2);
    ui('click', String(cx), String(cy), 'left');
    menuClick = { cx, cy, box: hit.box, clickPoint: p };
    for (let i = 0; i < 40; i++) { await sleep(500); jobsAfterMenu = await jobs(); if (jobsAfterMenu && jobsAfterMenu.some((j) => j.state === 'complete' && j.url === JQ_URL)) break; }
    jobWait = { polls: 40, waitedMs: 20000, jobs: jobsAfterMenu };
    for (const cand of ['Downloads/BloodIDM/Other/jq-windows-amd64.exe', 'Downloads/BloodIDM/Programs/jq-windows-amd64.exe']) {
      const fp = path.join(RUN, cand); if (fs.existsSync(fp)) { downloadedFile = { path: path.relative(ROOT, fp), bytes: fs.statSync(fp).size, sha256: sha256File(fp) }; break; }
    }
  } else { ui('esc'); }
  evidence.scenarios.menu_click = { menuClick, jobWait, downloadedFile };
  const jobsList = (jobWait && jobWait.jobs) || [];
  const job = jobsList.find((j) => j.url === JQ_URL) || null;
  evidence.result = {
    menuVisible: !!(hit && /Download with Blood IDM/i.test(hit.text)),
    menuLuminance: hit ? hit.luminance : null,
    popupConnected: /Connected to engine/i.test(popState.status || ''),
    jobCreated: !!job,
    jobState: job ? job.state : null,
    jobBytesDone: job ? job.bytesDone : null,
    jobBytesTotal: job ? job.bytesTotal : null,
    bytesExpected: EXPECTED_BYTES,
    sha256Expected: EXPECTED_SHA,
    fileSha256: downloadedFile ? downloadedFile.sha256 : null,
    fileBytes: downloadedFile ? downloadedFile.bytes : null,
  };
  evidence.result.pass = !!(evidence.result.menuVisible && evidence.result.popupConnected && job && job.state === 'complete' && job.bytesDone === EXPECTED_BYTES && job.bytesTotal === EXPECTED_BYTES && downloadedFile && downloadedFile.bytes === EXPECTED_BYTES && downloadedFile.sha256 === EXPECTED_SHA);
  evidence.finishedAt = nowIso();
}

try { await main(); } catch (e) { evidence.fatal = String(e && e.stack ? e.stack : e); console.error('FATAL', evidence.fatal); }
finally {
  try { if (pageSock) pageSock.close(); } catch (e) {}
  try { if (B) B.close(); } catch (e) {}
  ui('esc');
  try { edgeWindow('normal'); } catch (e) {}
  killPid(edgePid);
  try { sh('schtasks', ['/Delete', '/TN', TASK, '/F']); } catch (e) {}
  killEngine();
  cleanupOwn();
  try { if (nmBackup) restoreNmKey(); } catch (e) { evidence.nmhRestoreError = String(e); }
  await sleep(800);
  // Best-effort check for leftover processes belonging to this run.
  try { const rem = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'msedge.exe' -and $_.CommandLine -match 'run-edge') -or ($_.Name -in @('BloodIDM.exe','blood-nmh.exe','blood-nmh-v04-start.exe','blood-nmh-v04.exe')) } | Select-Object Name,ProcessId,CommandLine | ConvertTo-Json -Compress"]); evidence.leftoverProcesses = (rem.stdout || '').trim(); } catch (e) { evidence.leftoverProcesses = String(e); }
  try { fs.writeFileSync(EVP, JSON.stringify(JSON.parse(scrub(JSON.stringify(evidence))), null, 2)); } catch (e) { console.error('write evidence failed', e); }
}
process.exit(evidence.fatal || !evidence.result || !evidence.result.pass ? 1 : 0);