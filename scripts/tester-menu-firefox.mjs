// Independent tester (T1b/v0.4): headed Firefox physical right-click context-menu repro.
// Adapted from tester-menu-edge.mjs + firefox-runtime.mjs. Uses isolated profile, temp add-on via BiDi,
// temp HKCU Firefox NMH key (restored), physical Windows mouse + desktop screenshot + Tesseract OCR.
// Usage: node scripts/tester-menu-firefox.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import os from 'node:os';
import net from 'node:net';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FIX = path.join(ROOT, 'tests', 'fixtures', 'tester-v04');
const MENU = path.join(FIX, 'menu');
const RUN = path.join(MENU, 'run-firefox');
const ISO_DIR = path.join(RUN, 'LocalAppData');
const PROFILE = path.join(RUN, 'profile');
const BROWSER_DL = path.join(RUN, 'BrowserDL');
const EXT = path.join(ROOT, 'ext', 'dist', 'firefox');
const ENGINE = path.join(ROOT, 'build', 'BloodIDM.exe');
const FIREFOX = [process.env.FIREFOX_EXE, path.join(ROOT, '.tools', 'firefox', 'core', 'firefox.exe')].filter(Boolean).find((p) => fs.existsSync(p));
const SEVENZIP = ['C:\\Program Files\\7-Zip\\7z.exe', 'C:\\Program Files (x86)\\7-Zip\\7z.exe'].find((p) => fs.existsSync(p));
const TASK = 'BloodIdmTesterMenuFirefox';
const TESS = 'C:\\Program Files\\Tesseract-OCR\\tesseract.exe';
const HELPER = path.join(ROOT, 'scripts', 'tester-win-ui.ps1');
const SHOTS = path.join(ROOT, 'logs', 'tester-shots-firefox');
const EVP = path.join(ROOT, 'logs', 't6-firefox-menu.json');
const NM_KEY = 'HKCU\\Software\\Mozilla\\NativeMessagingHosts\\com.bloodidm.nmh';
const NM_MANIFEST = path.join(ROOT, 'nmh', 'manifests', 'com.bloodidm.nmh.firefox.json');
const FIREFOX_ID = '{bd2f9483-8522-42f4-a849-9ae97a8a22d8}';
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
const isoEnv = { ...BASE_ENV, LOCALAPPDATA: ISO_DIR, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };
const evidence = { startedAt: nowIso(), command: 'node scripts/tester-menu-firefox.mjs', browser: 'Mozilla Firefox', ext: {}, scenarios: {}, expected: { url: JQ_URL, bytes: EXPECTED_BYTES, sha256: EXPECTED_SHA } };
let engine = null, desc = null, bidi = null, pageCtx = null, popupCtx = null;
function killPid(pid) { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} }
function cleanupOwn() { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('firefox.exe','cmd.exe') -and $_.CommandLine -match 'tester-v04[\\\\/]menu[\\\\/]run-firefox|bloodidm-tester-menu-firefox-launch' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" ]); }
function freePort() { return new Promise((resolve, reject) => { const s = net.createServer(); s.unref(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); }); }
function connectBiDi(port, timeoutMs) {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const tryOnce = () => {
      let ws;
      try { ws = new WebSocket('ws://127.0.0.1:' + port + '/session'); } catch (e) { if (Date.now() - t0 > timeoutMs) reject(new Error('BiDi connect failed: ' + e.message)); else setTimeout(tryOnce, 500); return; }
      let settled = false;
      const to = setTimeout(() => { if (!settled) { settled = true; try { ws.close(); } catch (e) {} if (Date.now() - t0 > timeoutMs) reject(new Error('BiDi connect timeout')); else setTimeout(tryOnce, 500); } }, 3000);
      ws.onopen = () => {
        if (settled) return; settled = true; clearTimeout(to);
        let nextId = 1; const pending = new Map();
        ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.timer); p.resolve(m); } };
        ws.onclose = () => { for (const [, p] of pending) { clearTimeout(p.timer); p.resolve({ type: 'error', error: 'connection closed', message: 'BiDi socket closed' }); } pending.clear(); };
        resolve({ send(method, params, callTimeoutMs = 30000) { return new Promise((res) => { const id = nextId++; const timer = setTimeout(() => { pending.delete(id); res({ type: 'error', error: 'timeout', message: method + ' timed out' }); }, callTimeoutMs); pending.set(id, { resolve: res, timer }); ws.send(JSON.stringify({ id: id, method: method, params: params || {} })); }); }, close() { try { ws.close(); } catch (e) {} } });
      };
      ws.onerror = () => { if (!settled) { settled = true; clearTimeout(to); try { ws.close(); } catch (e) {} if (Date.now() - t0 > timeoutMs) reject(new Error('BiDi connect timeout')); else setTimeout(tryOnce, 500); } };
    };
    tryOnce();
  });
}
async function bidiCall(method, params, timeoutMs) { const r = await bidi.send(method, params, timeoutMs); if (r.type === 'error') throw new Error(method + ': ' + r.error + ': ' + r.message); return r.result; }
async function evalValue(expression, context, awaitPromise = true) { const r = await bidiCall('script.evaluate', { expression: expression, target: { context: context }, awaitPromise: awaitPromise, resultOwnership: 'none' }); if (r.type === 'exception') throw new Error('eval exception: ' + JSON.stringify(r.exceptionDetails).slice(0, 500)); return r.result ? r.result.value : undefined; }
async function rpc(method, params) { const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) }); return r.json(); }
function startServer() { return new Promise((resolve) => { const link = (id, href, text) => '<a id="' + id + '" href="' + href + '" style="display:block;padding:24px;font-size:22px;margin:16px;background:#e8e8e8">' + text + '</a>'; const page = '<!doctype html><meta charset="utf-8"><title>Tester file links</title><h1>Tester file links</h1>' + link('exe-link', JQ_URL, 'Download jq.exe (GitHub redirect)'); const srv = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); res.end(page); }); srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port })); }); }
async function startEngine() { fs.rmSync(path.join(ISO_DIR, 'BloodIDM', 'api.json'), { force: true }); engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] }); const descPath = path.join(ISO_DIR, 'BloodIDM', 'api.json'); for (let i = 0; i < 150 && !fs.existsSync(descPath); i++) await sleep(100); if (!fs.existsSync(descPath)) throw new Error('engine descriptor not written'); desc = JSON.parse(fs.readFileSync(descPath, 'utf8')); evidence.engine = { pid: engine.pid, startedAt: nowIso(), port: desc.port, sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size }; }
function killEngine() { if (engine) { killPid(engine.pid); engine = null; } }
async function jobs() { try { const r = await rpc('job.list', {}); return (r.result && r.result.jobs) || []; } catch (e) { return null; } }
function ocr(png, psm) { const r = spawnSync(TESS, [png, 'stdout', '-l', 'eng', '--psm', (psm || '11'), 'tsv'], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, windowsHide: true }); const lines = {}; for (const row of (r.stdout || '').split(/\r?\n/).slice(1)) { const c = row.split('\t'); if (c.length < 12) continue; const txt = (c[11] || '').trim(); if (!txt) continue; const key = c[2] + '-' + c[3] + '-' + c[4]; const left = Number(c[6]), top = Number(c[7]), w = Number(c[8]), h = Number(c[9]); if (!lines[key]) lines[key] = { words: [], left, top, right: left + w, bottom: top + h }; const L = lines[key]; L.words.push({ text: txt, left, top, right: left + w, bottom: top + h, conf: Number(c[10]) }); L.left = Math.min(L.left, left); L.top = Math.min(L.top, top); L.right = Math.max(L.right, left + w); L.bottom = Math.max(L.bottom, top + h); } return Object.values(lines).map((L) => ({ text: L.words.map((w) => w.text).join(' '), left: L.left, top: L.top, right: L.right, bottom: L.bottom, words: L.words })); }
async function menuShot(label, clickX, clickY) {
  fs.mkdirSync(SHOTS, { recursive: true });
  const png = path.join(SHOTS, 'menu-firefox-' + label + '.png');
  const cap = ui('screenshot', png);
  await sleep(200);
  const crop = path.join(SHOTS, 'menu-firefox-' + label + '-crop.png');
  ui('crop', png, String(clickX - 14), String(clickY - 14), '520', '560', crop);
  const linesCrop = ocr(crop, '6');
  const linesFull = ocr(png, '11');
  const hit = linesCrop.find((L) => /Download/i.test(L.text) && /Blood/i.test(L.text));
  let lum = null;
  if (hit) { const r = ui('pixels', crop, String(hit.left), String(hit.top), String(Math.min(hit.right, hit.left + 380)), String(Math.min(hit.bottom, hit.top + 40))); try { lum = JSON.parse(r.out); } catch (e) { lum = { raw: r.out, err: r.err }; } }
  return { screenshot: path.relative(ROOT, png), crop: path.relative(ROOT, crop), capture: cap.out, cropLines: linesCrop.map((L) => L.text), fullLines: linesFull.map((L) => L.text).slice(0, 60), menu: hit ? { text: hit.text, box: { left: hit.left, top: hit.top, right: hit.right, bottom: hit.bottom }, luminance: lum } : null };
}
function foreground() { try { return JSON.parse(ui('foreground').out); } catch (e) { return { raw: ui('foreground').out }; } }
function firefoxWindow(action) {
  const windowActions = action === 'focus'
    ? "[FirefoxUi]::ShowWindow($p.MainWindowHandle, 9) | Out-Null; [FirefoxUi]::SetWindowPos($p.MainWindowHandle, [IntPtr](-1), 70, 50, 1180, 800, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null; [FirefoxUi]::BringWindowToTop($p.MainWindowHandle) | Out-Null; [FirefoxUi]::SetForegroundWindow($p.MainWindowHandle) | Out-Null; Write-Output ('focused pid=' + $p.Id + ' title=' + $p.MainWindowTitle)"
    : "[FirefoxUi]::SetWindowPos($p.MainWindowHandle, [IntPtr](-2), 70, 50, 1180, 800, 0x0001 -bor 0x0002 -bor 0x0040) | Out-Null; Write-Output ('normal pid=' + $p.Id)";
  const ps = "Add-Type @'\nusing System; using System.Runtime.InteropServices;\npublic class FirefoxUi { [DllImport(\"user32.dll\")] public static extern bool SetForegroundWindow(IntPtr h); [DllImport(\"user32.dll\")] public static extern bool ShowWindow(IntPtr h, int n); [DllImport(\"user32.dll\")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int X, int Y, int cx, int cy, uint flags); [DllImport(\"user32.dll\")] public static extern bool BringWindowToTop(IntPtr h); }\n'@\n$p = Get-Process firefox -ErrorAction SilentlyContinue | Where-Object { $_.MainWindowHandle -ne 0 -and $_.MainWindowTitle -like '*Tester file links*' } | Select-Object -First 1\nif ($p) { " + windowActions + " } else { Write-Output 'no firefox window' }";
  const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-Command', ps], { encoding: 'utf8', timeout: 30000, windowsHide: true });
  return (r.stdout || '').trim() || (r.stderr || '').trim();
}
function readNmKey() { const r = sh('reg', ['query', NM_KEY, '/ve']); if (r.status !== 0) return { existed: false, value: null }; const m = /REG_SZ\s+(.+?)\s*$/m.exec(r.stdout || ''); return { existed: true, value: m ? m[1].trim() : null, raw: (r.stdout || '').trim() }; }
function writeNmKey(value) { if (value === null) return sh('reg', ['delete', NM_KEY, '/ve', '/f']); return sh('reg', ['add', NM_KEY, '/ve', '/t', 'REG_SZ', '/d', value, '/f']); }
let nmBackup = null;
function installNmKey() { nmBackup = readNmKey(); const wr = writeNmKey(NM_MANIFEST); evidence.nmh = { key: NM_KEY, manifest: path.relative(ROOT, NM_MANIFEST), manifestPath: JSON.parse(fs.readFileSync(NM_MANIFEST, 'utf8')).path, previous: nmBackup, setStatus: wr.status, setOut: (wr.stdout || '').trim() }; if (wr.status !== 0) throw new Error('failed to set temp Firefox NMH key: ' + wr.stdout + wr.stderr); }
function restoreNmKey() { if (!nmBackup) return; const wr = nmBackup.value !== null ? writeNmKey(nmBackup.value) : writeNmKey(null); evidence.nmh.restored = { status: wr.status, now: readNmKey(), matchesPrevious: (readNmKey().value || null) === (nmBackup.value || null) }; }
function walk(dir, out = []) { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
async function findTreeContext(pred, timeoutMs) { const t0 = Date.now(); while (Date.now() - t0 < timeoutMs) { try { const tree = await bidiCall('browsingContext.getTree', {}); let found = null; const visit = (nodes) => { for (const n of (nodes || [])) { if (!found && pred(n)) found = n; if (n.children) visit(n.children); } }; visit(tree.contexts); if (found) return found; } catch (e) {} await sleep(250); } return null; }
async function physicalPoint(sel) { const raw = await evalValue('(() => { const el = document.querySelector(' + JSON.stringify(sel) + '); if (!el) return null; const r = el.getBoundingClientRect(); return JSON.stringify({ x: window.screenX + r.x + r.width / 2, y: window.screenY + (window.outerHeight - window.innerHeight) + r.y + r.height / 2, dpr: window.devicePixelRatio, screenX: window.screenX, screenY: window.screenY, outerW: window.outerWidth, outerH: window.outerHeight, innerW: window.innerWidth, innerH: window.innerHeight }); })()', pageCtx); if (!raw) return null; const p = JSON.parse(raw); return { cssX: p.x, cssY: p.y, x: Math.round(p.x * p.dpr), y: Math.round(p.y * p.dpr), meta: p }; }
async function rightClickLink(label) {
  ui('esc'); await sleep(250);
  const focusOut = firefoxWindow('focus'); await sleep(900);
  const fg = foreground();
  await sleep(300);
  const pt = await physicalPoint('#exe-link');
  ui('click', String(pt.x), String(pt.y), 'right');
  await sleep(1300);
  const shot = await menuShot(label, pt.x, pt.y);
  return { clickPoint: { x: pt.x, y: pt.y, meta: pt.meta }, focusOut, foreground: fg, shot };
}

async function main() {
  if (!FIREFOX) throw new Error('Firefox executable not found');
  if (!SEVENZIP) throw new Error('7-Zip not found');
  if (!fs.existsSync(ENGINE)) throw new Error('engine binary missing: ' + ENGINE);
  cleanupOwn();
  fs.rmSync(RUN, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
  for (const d of ['LocalAppData', 'Temp', 'Downloads', 'BrowserDL', 'profile']) fs.mkdirSync(path.join(RUN, d), { recursive: true });
  fs.mkdirSync(SHOTS, { recursive: true });
  cleanupOwn();
  installNmKey();
  evidence.firefoxVersion = (sh('powershell.exe', ['-NoProfile', '-Command', "(Get-Item '" + FIREFOX + "').VersionInfo.ProductVersion"]).stdout || '').trim();
  evidence.binaries = { firefox: path.relative(ROOT, FIREFOX), engine: { sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size } };
  evidence.ext = { manifestSha256: sha256File(path.join(EXT, 'manifest.json')), version: JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8')).version };
  // Build temporary XPI from the built Firefox extension.
  const xpi = path.join(RUN, 'blood-idm-firefox.xpi');
  const z = sh(SEVENZIP, ['a', '-tzip', '-y', xpi, './*'], { cwd: EXT });
  if (z.status !== 0 || !fs.existsSync(xpi)) throw new Error('XPI zip failed: ' + (z.stderr || z.stdout || '').slice(0, 400));
  evidence.ext.xpi = { bytes: fs.statSync(xpi).size, sha256: sha256File(xpi) };
  const site = await startServer(); evidence.sitePort = site.port;
  await startEngine(); await sleep(1500);
  const port = await freePort(); evidence.bidiPort = port;
  // Profile prefs: suppress first-run/default-browser/update UI; isolated download dir.
  const prefs = {
    'browser.download.folderList': 2, 'browser.download.dir': BROWSER_DL, 'browser.download.useDownloadDir': true,
    'browser.download.always_ask_before_handling_new_types': false, 'browser.download.manager.showWhenStarting': false,
    'browser.download.start_downloads_in_tmp_dir': false, 'browser.download.alwaysOpenPanel': false,
    'browser.download.manager.addToRecentDocs': false, 'browser.shell.checkDefaultBrowser': false,
    'browser.startup.homepage_override.mstone': 'ignore', 'browser.startup.page': 0, 'browser.startup.homepage': 'about:blank',
    'browser.aboutwelcome.enabled': false, 'browser.sessionstore.resume_from_crash': false,
    'datareporting.policy.dataSubmissionEnabled': false, 'datareporting.healthreport.uploadEnabled': false,
    'toolkit.telemetry.enabled': false, 'app.update.enabled': false, 'app.update.auto': false,'extensions.update.enabled': false,
    'browser.tabs.warnOnClose': false, 'signon.rememberSignons': false,
  };
  fs.writeFileSync(path.join(PROFILE, 'user.js'), Object.entries(prefs).map(([k, v]) => 'user_pref(' + JSON.stringify(k) + ', ' + JSON.stringify(v) + ');').join('\n'));
  const pageUrl = 'http://127.0.0.1:' + site.port + '/page.html';
  const launcher = path.join(os.tmpdir(), 'bloodidm-tester-menu-firefox-launch-' + process.pid + '.cmd');
  const foxArgs = ['--remote-debugging-port', String(port), '--new-instance', '--no-remote', '--profile', PROFILE, pageUrl];
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + ISO_DIR + '"', 'set "USERPROFILE=' + RUN + '"', 'set "TEMP=' + path.join(RUN, 'Temp') + '"', 'set "TMP=' + path.join(RUN, 'Temp') + '"', 'set "MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1"', '"' + FIREFOX + '" ' + foxArgs.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
  const tc = sh('schtasks', ['/Create', '/TN', TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (tc.status !== 0) throw new Error('schtasks create failed: ' + tc.stdout + tc.stderr);
  const tr = sh('schtasks', ['/Run', '/TN', TASK]);
  if (tr.status !== 0) throw new Error('schtasks run failed: ' + tr.stdout + tr.stderr);
  bidi = await connectBiDi(port, 40000);
  const sess = await bidiCall('session.new', { capabilities: {} });
  evidence.firefox = { path: FIREFOX, port: port, profile: path.relative(ROOT, PROFILE), headless: false, browserName: sess.capabilities && sess.capabilities.browserName, browserVersion: sess.capabilities && sess.capabilities.browserVersion, userAgent: sess.capabilities && sess.capabilities.userAgent, buildID: sess.capabilities && sess.capabilities['moz:buildID'] };
  const inst = await bidiCall('webExtension.install', { extensionData: { type: 'archivePath', path: xpi } });
  evidence.ext.installReturn = inst.extension; evidence.ext.installMatches = inst.extension === FIREFOX_ID;
  let host = null, prefsRaw = '';
  for (let i = 0; i < 40 && !host; i++) { await sleep(250); try { prefsRaw = fs.readFileSync(path.join(PROFILE, 'prefs.js'), 'utf8'); const line = prefsRaw.split(/\r?\n/).find((l) => l.includes('extensions.webextensions.uuids')); if (line) { const mm = line.match(/user_pref\([^,]+, (".*")\);/); const uuids = JSON.parse(JSON.parse(mm[1])); host = uuids[FIREFOX_ID] || null; } } catch (e) {} }
  if (!host) throw new Error('Firefox extension UUID mapping not found in profile prefs.js');
  evidence.ext.uuid = host; evidence.ext.popupUrl = 'moz-extension://' + host + '/popup.html';
  // Locate fixture page context.
  const pageNode = await findTreeContext((n) => n.url && n.url.indexOf(pageUrl) === 0, 15000);
  if (!pageNode) throw new Error('fixture page context not found');
  pageCtx = pageNode.context; evidence.page = { context: pageCtx, url: pageNode.url, title: await evalValue('document.title', pageCtx) };
  // Test-only observer extension opens the real popup in its own window so BiDi can read status while page stays visible.
  const H = path.join(RUN, 'observer'); fs.mkdirSync(H, { recursive: true });
  fs.writeFileSync(path.join(H, 'manifest.json'), JSON.stringify({ manifest_version: 2, name: 'fx-test-observer', version: '1.0.0', browser_specific_settings: { gecko: { id: 'fx-observer@bloodidm.test' } }, permissions: ['tabs', 'windows'], background: { scripts: ['bg.js'] } }, null, 2));
  fs.writeFileSync(path.join(H, 'bg.js'), 'browser.windows.create({ url: ' + JSON.stringify(evidence.ext.popupUrl) + ', type: "popup", width: 420, height: 620, left: 900, top: 100 });\n');
  const hxpi = path.join(RUN, 'observer.xpi');
  const hz = sh(SEVENZIP, ['a', '-tzip', '-y', hxpi, './*'], { cwd: H });
  if (hz.status !== 0) throw new Error('observer xpi zip failed');
  const hinst = await bidiCall('webExtension.install', { extensionData: { type: 'archivePath', path: hxpi } });
  evidence.observer = { extension: hinst.extension, purpose: 'test-only helper: browser.windows.create(popupUrl)' };
  const popNode = await findTreeContext((n) => n.url && n.url.indexOf(host + '/popup.html') >= 0, 15000);
  if (!popNode) throw new Error('popup window context not found');
  popupCtx = popNode.context;
  let popupStatus = '';
  for (let i = 0; i < 60; i++) { await sleep(250); try { popupStatus = await evalValue("document.getElementById('status') ? document.getElementById('status').textContent : ''", popupCtx); } catch (e) { popupStatus = ''; } if (popupStatus && popupStatus.indexOf('Connected') >= 0) break; }
  evidence.popup = { status: popupStatus, context: popupCtx };
  // Focus fixture window, then physical right-click the fixture link.
  evidence.scenarios.after_popup_ready = await rightClickLink('after-popup-ready');
  let menuClick = null, jobsAfterMenu = null, jobWait = null, downloadedFile = null;
  const hit = evidence.scenarios.after_popup_ready.shot ? evidence.scenarios.after_popup_ready.shot.menu : null;
  if (hit) {
    const p = evidence.scenarios.after_popup_ready.clickPoint;
    const cx = Math.round(p.x - 14 + (hit.box.left + hit.box.right) / 2);
    const cy = Math.round(p.y - 14 + (hit.box.top + hit.box.bottom) / 2);
    ui('click', String(cx), String(cy), 'left');
    menuClick = { cx, cy, box: hit.box, clickPoint: p };
    for (let i = 0; i < 50; i++) { await sleep(500); jobsAfterMenu = await jobs(); if (jobsAfterMenu && jobsAfterMenu.some((j) => j.state === 'complete' && j.url === JQ_URL)) break; }
    jobWait = { polls: 50, waitedMs: 25000, jobs: jobsAfterMenu };
    for (const fp of walk(path.join(RUN, 'Downloads'))) { if (path.basename(fp) === 'jq-windows-amd64.exe') { downloadedFile = { path: path.relative(ROOT, fp), bytes: fs.statSync(fp).size, sha256: sha256File(fp) }; break; } }
  } else { ui('esc'); }
  evidence.scenarios.menu_click = { menuClick, jobWait, downloadedFile };
  const jobsList = (jobWait && jobWait.jobs) || [];
  const job = jobsList.find((j) => j.url === JQ_URL) || null;
  evidence.result = {
    menuVisible: !!(hit && /Download with Blood IDM/i.test(hit.text)),
    menuLuminance: hit ? hit.luminance : null,
    popupConnected: /Connected to engine/i.test(popupStatus || ''),
    extensionReady: !!(evidence.ext.installMatches && host),
    jobCreated: !!job, jobState: job ? job.state : null,
    jobBytesDone: job ? job.bytesDone : null, jobBytesTotal: job ? job.bytesTotal : null,
    bytesExpected: EXPECTED_BYTES, sha256Expected: EXPECTED_SHA,
    fileSha256: downloadedFile ? downloadedFile.sha256 : null, fileBytes: downloadedFile ? downloadedFile.bytes : null,
  };
  evidence.result.pass = !!(evidence.result.menuVisible && evidence.result.popupConnected && evidence.result.extensionReady && job && job.state === 'complete' && job.bytesDone === EXPECTED_BYTES && job.bytesTotal === EXPECTED_BYTES && downloadedFile && downloadedFile.bytes === EXPECTED_BYTES && downloadedFile.sha256 === EXPECTED_SHA);
  evidence.finishedAt = nowIso();
}

try { await main(); } catch (e) { evidence.fatal = String(e && e.stack ? e.stack : e); console.error('FATAL', evidence.fatal); }
finally {
  try { if (bidi) bidi.close(); } catch (e) {}
  try { if (engine) killEngine(); } catch (e) {}
  try { cleanupOwn(); } catch (e) {}
  try { sh('schtasks', ['/Delete', '/TN', TASK, '/F']); } catch (e) {}
  try { if (nmBackup) restoreNmKey(); } catch (e) { evidence.nmhRestoreError = String(e); }
  await sleep(1200);
  // Best-effort kill of any surviving process from this run, then report leftovers.
  try { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('firefox.exe','cmd.exe','blood-nmh.exe','BloodIDM.exe') -and $_.CommandLine -match 'run-firefox|tester-menu-firefox|tests\\\\fixtures\\\\fx-run' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" ]); } catch (e) {}
  await sleep(800);
  try { const rem = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('firefox.exe','BloodIDM.exe','blood-nmh.exe','blood-nmh-v04-start.exe','blood-nmh-v04.exe') } | Select-Object Name,ProcessId,CommandLine | ConvertTo-Json -Compress"]); evidence.leftoverProcesses = (rem.stdout || '').trim(); } catch (e) { evidence.leftoverProcesses = String(e); }
  try { fs.writeFileSync(EVP, JSON.stringify(JSON.parse(scrub(JSON.stringify(evidence))), null, 2)); } catch (e) { console.error('write evidence failed', e); }
  try { fs.rmSync(launcher, { force: true }); } catch (e) {}
}
process.exit(evidence.fatal || !evidence.result || !evidence.result.pass ? 1 : 0);
