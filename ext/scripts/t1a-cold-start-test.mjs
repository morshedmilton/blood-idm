// T1a cold-start test: engine NOT running; real click must auto-start it via NMH engine.start and download.
// Uses build/blood-nmh-v04-start.exe through a temporary HKCU Chrome NMH manifest; restores registry after.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const NMH_NEW = path.join(ROOT, 'build', 'blood-nmh-v04-start.exe');
const REPO_MANIFEST = path.join(ROOT, 'nmh', 'manifests', 'com.bloodidm.nmh.chrome.json');
const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RUN = path.join(ROOT, 'ext', 'fixtures', 't1-cold-start');
const TASK = 'BloodIdmT1Cold';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sh = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const nowIso = () => new Date().toISOString();
const log = (...a) => console.log(nowIso(), a.map((x) => typeof x === 'string' ? x : JSON.stringify(x)).join(' '));
const regChrome = 'HKCU\\Software\\Google\\Chrome\\NativeMessagingHosts\\com.bloodidm.nmh';
const regEdge = 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.bloodidm.nmh';
function pids() { const r = sh('powershell.exe', ['-NoProfile', '-Command', "Get-Process BloodIDM -ErrorAction SilentlyContinue | ForEach-Object { $_.Id }"]); return new Set((r.stdout || '').trim().split(/\r?\n/).map(Number).filter(Boolean)); }
function cdpConnect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let next = 1; const pending = new Map();
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } };
    ws.onerror = () => reject(new Error('ws error'));
    ws.onopen = () => resolve({ send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); }, close() { try { ws.close(); } catch {} } });
  });
}
async function evalIn(S, expr) {
  const r = await S.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result && r.result.result ? r.result.result.value : undefined;
}
function refGet(url, redirects = 0) {
  return new Promise((resolve) => {
    const u = new URL(url);
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request(u, { method: 'GET', headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Encoding': 'identity' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 8) { res.resume(); resolve(refGet(new URL(res.headers.location, url).href, redirects + 1)); return; }
      const h = crypto.createHash('sha256'); let bytes = 0;
      res.on('data', (d) => { bytes += d.length; h.update(d); });
      res.on('end', () => resolve({ status: res.statusCode, bytes, sha256: h.digest('hex') }));
    });
    req.on('error', (e) => resolve({ error: String(e.message) }));
    req.setTimeout(60000, () => req.destroy(new Error('timeout'))); req.end();
  });
}
function walk(dir, out = []) { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }

const evidence = { startedAt: nowIso(), command: 'node ext/scripts/t1a-cold-start-test.mjs', nmhBinary: { path: 'build/blood-nmh-v04-start.exe', bytes: fs.statSync(NMH_NEW).size, sha256: sha256File(NMH_NEW) } };
const beforePids = pids();
const ref = await refGet('https://proof.ovh.net/files/1Mb.dat');
evidence.reference = ref;
log('reference', ref);
fs.rmSync(RUN, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
fs.mkdirSync(path.join(RUN, 'LocalAppData'), { recursive: true });
fs.mkdirSync(path.join(RUN, 'profile'), { recursive: true });
const isoDir = path.join(RUN, 'LocalAppData');
const tempManifest = path.join(RUN, 'nmh-manifest.json');
fs.writeFileSync(tempManifest, JSON.stringify({ name: 'com.bloodidm.nmh', description: 'Blood IDM native messaging host', path: NMH_NEW, type: 'stdio', allowed_origins: ['chrome-extension://caggjiglglibaojhnehgfphmopcmapab/'] }, null, 2));
const setReg = (k) => sh('reg', ['add', k, '/ve', '/d', tempManifest, '/f']);
const restoreReg = () => { const r = sh('reg', ['add', regChrome, '/ve', '/d', REPO_MANIFEST, '/f']); const e = sh('reg', ['add', regEdge, '/ve', '/d', REPO_MANIFEST, '/f']); return r.status === 0 && e.status === 0; };
let B = null;
try {
  // ensure isolated engine is not running: descriptor must not exist yet
  evidence.engineDescriptorBefore = fs.existsSync(path.join(isoDir, 'BloodIDM', 'api.json'));
  setReg(regChrome); setReg(regEdge);
  const prof = path.join(RUN, 'profile');
  const launcher = path.join(os.tmpdir(), 'bloodidm-t1-cold.cmd');
  const args = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--enable-unsafe-extension-debugging', 'about:blank'];
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoDir + '"', '"' + CHROME + '" ' + args.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
  const c = sh('schtasks', ['/Create', '/TN', TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (c.status !== 0) throw new Error('schtasks create ' + c.stdout + c.stderr);
  sh('schtasks', ['/Run', '/TN', TASK]);
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i += 1) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('no DevToolsActivePort');
  const port = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
  evidence.chromeVersion = ver.Browser;
  B = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  evidence.extensionId = loaded.result && loaded.result.id;
  if (evidence.extensionId !== 'caggjiglglibaojhnehgfphmopcmapab') throw new Error('id mismatch');
  await sleep(1500);
  const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const swT = list.find((t) => t.type === 'service_worker' && t.url.includes(evidence.extensionId));
  const S = await cdpConnect(swT.webSocketDebuggerUrl);
  await evalIn(S, "chrome.storage.local.clear().then(() => true)");
  const pg = await B.send('Target.createTarget', { url: 'https://example.com/' });
  const pgId = pg.result && pg.result.targetId;
  await sleep(1500);
  const tabs = await evalIn(S, "chrome.tabs.query({}).then((ts) => JSON.stringify(ts.map((t) => ({ id: t.id, url: t.url }))))");
  evidence.tabsBeforeClick = JSON.parse(tabs || '[]');
  // find page target websocket
  const list2 = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const pgT = list2.find((t) => t.id === pgId) || list2.find((t) => t.type === 'page' && t.url === 'https://example.com/');
  const P = await cdpConnect(pgT.webSocketDebuggerUrl);
  const t0 = Date.now();
  log('clicking link, engine not running; descriptor exists=', evidence.engineDescriptorBefore);
  await evalIn(P, "(() => { const a = document.createElement('a'); a.href = 'https://proof.ovh.net/files/1Mb.dat'; a.textContent = 'download'; document.body.appendChild(a); a.click(); return true; })()");
  const descPath = path.join(isoDir, 'BloodIDM', 'api.json');
  for (let i = 0; i < 100 && !fs.existsSync(descPath); i += 1) await sleep(200);
  evidence.engineAutoStarted = fs.existsSync(descPath);
  log('descriptor after click =', evidence.engineAutoStarted);
  if (!evidence.engineAutoStarted) throw new Error('engine was not auto-started (no api.json)');
  const desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
  let job = null;
  for (let i = 0; i < 200; i += 1) {
    await sleep(250);
    try {
      const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'job.list', params: {} }) });
      const jl = await r.json();
      const jobs = jl && jl.result && jl.result.jobs ? jl.result.jobs : [];
      if (jobs.length) job = jobs[0];
      if (job && ['complete', 'error', 'cancelled'].includes(job.state)) break;
    } catch {}
  }
  evidence.job = job ? { id: job.id, state: job.state, url: job.url, bytesDone: job.bytesDone, error: job.error || null } : null;
  log('job', evidence.job);
  // find downloaded file in RUN or real Downloads (engine launched by NMH inherits Chrome's USERPROFILE)
  const searchDirs = [RUN, path.join(os.homedir(), 'Downloads')];
  let file = null;
  for (const dir of searchDirs) {
    for (const p of walk(dir)) {
      if (p.includes('LocalAppData') || p.includes('profile')) continue;
      try {
        const st = fs.statSync(p);
        if (st.mtimeMs < t0 - 2000 || st.size !== ref.bytes) continue;
        const h = sha256File(p);
        if (h === ref.sha256) { file = { path: p.replaceAll(ROOT, '.').replaceAll(os.homedir(), '<home>'), bytes: st.size, sha256: h }; break; }
      } catch {}
    }
    if (file) break;
  }
  evidence.file = file;
  evidence.pass = !!(evidence.engineAutoStarted && job && job.state === 'complete' && file && file.sha256 === ref.sha256);
  evidence.finishedAt = nowIso();
  log('COLD-START', evidence.pass ? 'PASS' : 'FAIL', evidence);
  fs.writeFileSync(path.join(ROOT, 'ext', 'fixtures', 't1-cold-start-results.json'), JSON.stringify(evidence, null, 2));
  if (!evidence.pass) process.exitCode = 1;
} catch (e) {
  evidence.error = String(e && e.message ? e.message : e);
  log('COLD-START ERROR', evidence.error);
  try { fs.writeFileSync(path.join(ROOT, 'ext', 'fixtures', 't1-cold-start-results.json'), JSON.stringify(evidence, null, 2)); } catch {}
  process.exitCode = 1;
} finally {
  try { sh('schtasks', ['/Delete', '/TN', TASK, '/F']); } catch {}
  try { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { $_.Name -eq 'chrome.exe' -and $_.CommandLine -match 't1-cold-start' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"]); } catch {}
  try { restoreReg(); } catch {}
  try { for (const pid of pids()) if (!beforePids.has(pid)) { sh('powershell.exe', ['-NoProfile', '-Command', 'Stop-Process -Id ' + pid + ' -Force -ErrorAction SilentlyContinue']); } } catch {}
  try { if (B) B.close(); } catch {}
}
