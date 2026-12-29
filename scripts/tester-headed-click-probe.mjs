// Headed Chrome physical left-click probe (real human flow): engine running, click a public file link on a local link page.
// Usage: node scripts/tester-headed-click-probe.mjs [--ext=dir] [--nmh=build/blood-nmh-v04-start.exe]
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import http from 'node:http'; import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const argv = process.argv.slice(2); const argOf = (n) => { const a = argv.find((x) => x.startsWith('--' + n + '=')); return a ? a.slice(n.length + 3) : null; };
const FIX = path.join(ROOT, 'tests', 'fixtures', 'tester-v04'); const RUN = path.join(FIX, 'headed');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = path.join(ROOT, 'build', 'BloodIDM.exe');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'; const TASK = 'BloodIdmTesterHeadedClick';
const HELPER = path.join(ROOT, 'scripts', 'tester-win-ui.ps1'); const SHOTS = path.join(ROOT, 'logs', 'tester-shots');
const EVP = path.join(ROOT, 'logs', 't6-headed-click-probe.json');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)); const nowIso = () => new Date().toISOString();
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const scrub = (s) => String(s).replaceAll(ROOT, '.').replaceAll(ROOT.replaceAll('\\', '/'), '.').replaceAll(os.homedir(), '<home>');
function sh(c, a, o = {}) { return spawnSync(c, a, { encoding: 'utf8', maxBuffer: 64 << 20, timeout: 60000, ...o }); }
function ui(...a) { return (sh('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', HELPER, ...a]).stdout || '').trim(); }
const BASE_ENV = { ...process.env, SystemRoot: process.env.SystemRoot || 'C:\\WINDOWS' }; BASE_ENV.windir = BASE_ENV.windir || BASE_ENV.SystemRoot; BASE_ENV.USERPROFILE = BASE_ENV.USERPROFILE || os.homedir(); BASE_ENV.LOCALAPPDATA = BASE_ENV.LOCALAPPDATA || path.join(BASE_ENV.USERPROFILE, 'AppData', 'Local'); BASE_ENV.APPDATA = BASE_ENV.APPDATA || path.join(BASE_ENV.USERPROFILE, 'AppData', 'Roaming'); BASE_ENV.TEMP = BASE_ENV.TEMP || path.join(BASE_ENV.LOCALAPPDATA, 'Temp'); BASE_ENV.TMP = BASE_ENV.TMP || BASE_ENV.TEMP; BASE_ENV.PATH = BASE_ENV.PATH || BASE_ENV.Path || (BASE_ENV.SystemRoot + '\\System32;' + BASE_ENV.SystemRoot);
const isoDir = path.join(RUN, 'LocalAppData'); const isoEnv = { ...BASE_ENV, LOCALAPPDATA: isoDir, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };
const evidence = { startedAt: nowIso(), command: 'node scripts/tester-headed-click-probe.mjs ' + argv.join(' '), ext: {}, scenarios: {} };
let engine = null, desc = null, B = null, S = null, pageSock = null, chromePid = null;
function killPid(pid) { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} }
function cleanupOwn() { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -in @('chrome.exe','cmd.exe') -and $_.CommandLine -match 'tester-v04[\\\\/]headed' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }" ]); }
function cdpConnect(wsUrl) { return new Promise((resolve, reject) => { const ws = new WebSocket(wsUrl); let next = 1; const pending = new Map(); ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } }; ws.onerror = () => reject(new Error('ws error')); ws.onopen = () => resolve({ send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); }, close() { try { ws.close(); } catch (e) {} } }); }); }
async function evalIn(sock, expr) { const r = await sock.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result && r.result.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 300)); return r.result && r.result.result ? r.result.result.value : undefined; }
async function listTargets(port) { return (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()); }
async function rpc(method, params) { const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) }); return r.json(); }
const URLS = { zip: 'https://github.com/cli/cli/releases/download/v2.63.2/gh_2.63.2_windows_amd64.zip', exe: 'https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe' };
async function main() {
  for (const d of ['LocalAppData', 'Temp', 'Downloads', 'BrowserDL']) { fs.rmSync(path.join(RUN, d), { recursive: true, force: true, maxRetries: 5 }); fs.mkdirSync(path.join(RUN, d), { recursive: true }); }
  fs.rmSync(path.join(RUN, 'chrome-profile'), { recursive: true, force: true, maxRetries: 5 });
  evidence.ext = { manifestSha256: sha256File(path.join(EXT, 'manifest.json')), backgroundSha256: sha256File(path.join(EXT, 'background.js')), contentSha256: sha256File(path.join(EXT, 'content', 'content.js')) };
  const srv = http.createServer((req, res) => { const page = '<!doctype html><meta charset="utf-8"><title>Tester headed links</title><h1>Tester headed links</h1><a id="exe-link" href="' + URLS.exe + '" style="display:block;padding:24px;font-size:22px;margin:16px;background:#e8e8e8">Download jq.exe</a><a id="zip-link" href="' + URLS.zip + '" style="display:block;padding:24px;font-size:22px;margin:16px;background:#e8e8e8">Download gh zip</a>'; res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(page); });
  await new Promise((r) => srv.listen(0, '127.0.0.1', r)); const sport = srv.address().port;
  engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: 'ignore' });
  const dp = path.join(isoDir, 'BloodIDM', 'api.json'); for (let i = 0; i < 150 && !fs.existsSync(dp); i++) await sleep(100); desc = JSON.parse(fs.readFileSync(dp, 'utf8'));
  const prof = path.join(RUN, 'chrome-profile'); const launcher = path.join(os.tmpdir(), 'bloodidm-headed-launch-' + process.pid + '.cmd');
  const args = ['--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--window-position=60,40', '--window-size=1150,780', '--enable-unsafe-extension-debugging', 'about:blank'];
  const q = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoDir + '"', '"' + CHROME + '" ' + args.map(q).join(' ')].join('\r\n') + '\r\n', 'ascii');
  sh('schtasks', ['/Create', '/TN', TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']); sh('schtasks', ['/Run', '/TN', TASK]);
  const pf = path.join(prof, 'DevToolsActivePort'); for (let i = 0; i < 200 && !fs.existsSync(pf); i++) await sleep(250);
  const bport = fs.readFileSync(pf, 'utf8').trim().split(/\r?\n/)[0]; const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  try { const po = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' -and $_.CommandLine -match 'tester-v04[\\\\/]headed' -and $_.CommandLine -notmatch '--type=' } | Select-Object -ExpandProperty ProcessId"]); chromePid = Number((po.stdout || '').trim().split(/\r?\n/)[0]) || null; } catch (e) {}
  B = await cdpConnect(ver.webSocketDebuggerUrl); const loaded = await B.send('Extensions.loadUnpacked', { path: EXT }); evidence.ext.id = loaded.result && loaded.result.id;
  await B.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(RUN, 'BrowserDL') }); await sleep(1800);
  const created = await B.send('Target.createTarget', { url: 'http://127.0.0.1:' + sport + '/page.html' }); const tid = created.result.targetId;
  let t = null; for (let i = 0; i < 60; i++) { await sleep(250); const l = await listTargets(bport); t = l.find((x) => x.id === tid); if (t && t.webSocketDebuggerUrl) break; }
  pageSock = await cdpConnect(t.webSocketDebuggerUrl); await sleep(1500); try { await pageSock.send('Page.bringToFront', {}); } catch (e) {}
  ui('topmost', 'Tester headed'); await sleep(800); evidence.foreground = JSON.parse(ui('foreground') || '{}');
  // physical left-click on the zip link
  const raw = await evalIn(pageSock, '(() => { const el = document.querySelector("#zip-link"); const r = el.getBoundingClientRect(); return JSON.stringify({ x: (window.screenX + r.x + r.width / 2) * window.devicePixelRatio, y: (window.screenY + (window.outerHeight - window.innerHeight) + r.y + r.height / 2) * window.devicePixelRatio }); })()');
  const pt = JSON.parse(raw); evidence.click = pt; ui('click', String(Math.round(pt.x)), String(Math.round(pt.y)), 'left');
  let job = null, snapshots = []; for (let i = 0; i < 40; i++) { await sleep(1000); const jl = await rpc('job.list', {}); const jobs = (jl.result && jl.result.jobs) || []; if (jobs.length) { job = jobs[jobs.length - 1]; if (['complete', 'error', 'cancelled'].indexOf(job.state) >= 0) break; } if (i % 5 === 0) snapshots.push({ t: i + 1, jobs: jobs.length }); }
  await sleep(1000);
  const shots = ['click-first', 'click-final'];
  evidence.tshot = path.join(SHOTS, 'headed-click-page.png'); ui('screenshot', evidence.tshot);
  let bd = null; try { const l = await listTargets(bport); const sw = l.find((x) => x.type === 'service_worker' && x.url.indexOf(loaded.result.id) >= 0); if (sw) { S = await cdpConnect(sw.webSocketDebuggerUrl); bd = JSON.parse(await evalIn(S, "chrome.downloads.search({}).then((ds) => JSON.stringify(ds.map((d) => ({ id: d.id, url: d.url, state: d.state, error: d.error || null, bytes: d.bytesReceived, total: d.totalBytes }))))") ); } } catch (e) { bd = 'err:' + e.message; }
  const dlRoot = path.join(RUN, 'Downloads'); const walk = (d, o = []) => { if (!fs.existsSync(d)) return o; for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p, o); else o.push(p); } return o; };
  const files = walk(dlRoot).map((p) => ({ rel: path.relative(RUN, p), bytes: fs.statSync(p).size, sha256: sha256File(p) }));
  const bfiles = walk(path.join(RUN, 'BrowserDL')).map((p) => ({ rel: path.relative(RUN, p), bytes: fs.statSync(p).size, sha256: sha256File(p) }));
  evidence.scenarios.headed_click_zip = { job: job ? { id: job.id, state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, error: job.error || null } : null, engineFiles: files, browserFiles: bfiles, browserDownloads: bd };
  evidence.finishedAt = nowIso();
}
try { await main(); } catch (e) { evidence.fatal = String(e && e.stack ? e.stack : e); console.error('FATAL', evidence.fatal); }
finally { try { if (S) S.close(); } catch (e) {} try { if (pageSock) pageSock.close(); } catch (e) {} try { if (B) B.close(); } catch (e) {} ui('esc'); ui('untopmost', 'Tester headed'); killPid(chromePid); sh('schtasks', ['/Delete', '/TN', TASK, '/F']); if (engine) killPid(engine.pid); cleanupOwn(); try { fs.writeFileSync(EVP, JSON.stringify(JSON.parse(scrub(JSON.stringify(evidence))), null, 2)); } catch (e) {} }
process.exit(evidence.fatal ? 1 : 0);
