// v0.3 Edge sideload check: real Microsoft Edge loads ext/dist/chrome unpacked by keyboard-free CDP
// (Extensions.loadUnpacked), verifies the pinned extension ID from manifest key, connects the real
// native messaging host via the Edge registry key, and takes over one real download end to end.
// Usage: node tests/browser_matrix_edge.mjs
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import https from 'node:https';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUN = path.join(ROOT, 'tests', 'fixtures', 'edge-sideload');
const OUT = path.join(RUN, 'evidence.json');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = process.env.BLOODIDM_ENGINE ? path.resolve(ROOT, process.env.BLOODIDM_ENGINE) : path.join(ROOT, 'build', 'BloodIDM.exe');
const CHROME_MANIFEST = path.join(ROOT, 'nmh', 'manifests', 'com.bloodidm.nmh.chrome.json');
const REG_KEY = 'HKCU\\Software\\Microsoft\\Edge\\NativeMessagingHosts\\com.bloodidm.nmh';
const EDGE = process.env.EDGE_EXE || 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const TASK = 'BloodIdmEdgeSideload';
const URL_TO_TAKE = 'https://cdn.jsdelivr.net/npm/jquery@3.7.1/package.json';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const q = (s) => String.fromCharCode(96) + s + String.fromCharCode(96);
const rel = (p) => { const r = path.relative(ROOT, p); return r && !r.startsWith('..') ? r : p; };
const scrub = (v) => JSON.parse(JSON.stringify(v).replaceAll(ROOT, '.').replaceAll(ROOT.replaceAll('\\', '/'), '.').replaceAll(os.homedir(), '<home>').replaceAll(os.homedir().replaceAll('\\', '/'), '<home>'));
const sh = (cmd, args, opts = {}) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts });
const killPid = (pid) => { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} };
function regValue() { const r = sh('reg', ['query', REG_KEY, '/ve']); const m = (r.stdout || '').match(/REG_SZ\s+(.+)/); return m ? m[1].trim() : ''; }
function walk(dir, out = []) { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
function refGet(url) {
  return new Promise((resolve) => {
    const headers = { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0.0.0 Safari/537.36', 'Accept': '*/*', 'Accept-Encoding': 'identity' };
    let redirects = 0; const chain = [];
    (function go(target) {
      const u = new URL(target);
      if (u.protocol !== 'https:') { resolve({ error: 'https only' }); return; }
      const req = https.request(u, { method: 'GET', headers }, (res) => {
        chain.push({ status: res.statusCode, host: u.host });
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 8) { res.resume(); redirects += 1; go(new URL(res.headers.location, target).href); return; }
        const h = crypto.createHash('sha256'); let bytes = 0;
        res.on('data', (d) => { bytes += d.length; h.update(d); });
        res.on('end', () => resolve({ status: res.statusCode, bytes, sha256: h.digest('hex'), chain }));
      });
      req.setTimeout(60000, () => req.destroy(new Error('timeout')));
      req.on('error', (e) => resolve({ error: String(e.message), chain }));
      req.end();
    })(url);
  });
}
function cdpConnect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let next = 1; const pending = new Map();
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } };
    ws.onerror = () => reject(new Error('ws error ' + wsUrl));
    ws.onopen = () => resolve({ send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); }, close() { try { ws.close(); } catch (e) {} } });
  });
}

const evidence = { startedAt: nowIso(), command: 'node tests/browser_matrix_edge.mjs', errors: [] };
let engine = null, edgeProc = null, B = null, S = null, desc = null, isoDir = '', prof = '', launcher = '';
let regBefore = '', regSwapped = false;

async function rpc(method, params) {
  const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) });
  return r.json();
}
async function evalIn(expr) {
  const r = await S.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) throw new Error('SW eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 400));
  return r.result && r.result.result ? r.result.result.value : undefined;
}

async function main() {
  if (!fs.existsSync(EDGE)) throw new Error('Edge executable not found: ' + EDGE);
  if (!fs.existsSync(ENGINE)) throw new Error('engine binary missing: ' + ENGINE);
  fs.rmSync(RUN, { recursive: true, force: true });
  isoDir = path.join(RUN, 'LocalAppData'); prof = path.join(RUN, 'edge-profile');
  for (const d of [isoDir, prof, path.join(RUN, 'Temp'), path.join(RUN, 'Downloads'), path.join(RUN, 'BrowserDL')]) fs.mkdirSync(d, { recursive: true });
  const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
  const der = Buffer.from(manifest.key, 'base64'); const hsh = crypto.createHash('sha256').update(der).digest();
  let derivedId = ''; for (let i = 0; i < 16; i++) derivedId += String.fromCharCode(97 + ((hsh[i] >> 4) & 15)) + String.fromCharCode(97 + (hsh[i] & 15));
  evidence.extension = { dir: rel(EXT), manifestSha256: sha256File(path.join(EXT, 'manifest.json')), version: manifest.version, derivedId };
  evidence.binaries = { edge: { path: EDGE, version: (sh('powershell.exe', ['-NoProfile', '-Command', "(Get-Item '" + EDGE + "').VersionInfo.ProductVersion"]).stdout || '').trim() }, engine: { path: rel(ENGINE), sha256: sha256File(ENGINE), bytes: fs.statSync(ENGINE).size } };
  regBefore = regValue();
  evidence.registry = { key: REG_KEY, before: regBefore, manifest: rel(CHROME_MANIFEST) };
  if (!regBefore || path.resolve(regBefore).toLowerCase() !== path.resolve(CHROME_MANIFEST).toLowerCase()) {
    const set = sh('reg', ['add', REG_KEY, '/ve', '/t', 'REG_SZ', '/d', CHROME_MANIFEST, '/f']);
    if (set.status !== 0) throw new Error('reg add edge key failed: ' + (set.stdout || set.stderr || ''));
    regSwapped = true;
  }
  evidence.registry.swappedForTest = regSwapped;

  const isoEnv = { ...process.env, LOCALAPPDATA: isoDir, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };
  engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  const descPath = path.join(isoDir, 'BloodIDM', 'api.json');
  for (let i = 0; i < 150 && !fs.existsSync(descPath); i++) await sleep(100);
  if (!fs.existsSync(descPath)) throw new Error('engine descriptor not written');
  desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
  evidence.engine = { pid: engine.pid, port: desc.port };

  launcher = path.join(os.tmpdir(), 'bloodidm-edge-sideload-' + process.pid + '.cmd');
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  const edgeArgs = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--enable-unsafe-extension-debugging', 'about:blank'];
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoDir + '"', '"' + EDGE + '" ' + edgeArgs.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
  const tc = sh('schtasks', ['/Create', '/TN', TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (tc.status !== 0) throw new Error('schtasks create failed: ' + (tc.stdout || '') + (tc.stderr || ''));
  const tr = sh('schtasks', ['/Run', '/TN', TASK]);
  if (tr.status !== 0) throw new Error('schtasks run failed: ' + (tr.stdout || '') + (tr.stderr || ''));
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('Edge DevToolsActivePort not written');
  const bport = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  evidence.edge = { browser: ver.Browser, userAgent: ver['User-Agent'] };
  B = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  evidence.edge.loadUnpacked = loaded.result || loaded;
  evidence.edge.extensionIdReturned = loaded.result && loaded.result.id;
  if (!loaded.result || loaded.result.id !== derivedId) throw new Error('Edge extension id mismatch: ' + JSON.stringify(loaded.result));
  await B.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(RUN, 'BrowserDL') });
  await sleep(1200);
  const list = await (await fetch('http://127.0.0.1:' + bport + '/json/list')).json();
  const swT = list.find((t) => t.type === 'service_worker' && t.url.indexOf(derivedId) >= 0 && t.url.endsWith('/background.js'));
  if (!swT) throw new Error('Edge extension service worker not found');
  S = await cdpConnect(swT.webSocketDebuggerUrl);
  evidence.edge.runtime = JSON.parse(await evalIn("JSON.stringify({ id: chrome.runtime.id, name: chrome.runtime.getManifest().name, version: chrome.runtime.getManifest().version })"));
  await evalIn("(() => { if (globalThis.__ed) return 'already'; globalThis.__ed = { events: [] }; chrome.downloads.onCreated.addListener((d) => globalThis.__ed.events.push({ kind: 'created', id: d.id, url: d.url })); chrome.downloads.onChanged.addListener((d) => { const delta = {}; for (const k of Object.keys(d)) { if (k === 'id') continue; const v = d[k]; delta[k] = (v && typeof v === 'object' && 'current' in v) ? v.current : v; } globalThis.__ed.events.push({ kind: 'changed', id: d.id, delta }); }); return 'installed'; })()");
  const popup = await B.send('Target.createTarget', { url: 'chrome-extension://' + derivedId + '/popup.html' });
  evidence.edge.popupTab = (popup.result && popup.result.targetId) || popup;
  await sleep(1200);
  const helloRaw = await evalIn("new Promise((resolve) => { const port = chrome.runtime.connectNative('com.bloodidm.nmh'); let done = false; let timer = null; const finish = (o) => { if (done) return; done = true; clearTimeout(timer); try { port.disconnect(); } catch (e) {} resolve(JSON.stringify(o)); }; timer = setTimeout(() => finish({ timeout: true }), 8000); port.onMessage.addListener((m) => { if (m && m.id === 'edge-hello') finish(m); }); port.onDisconnect.addListener(() => { if (!done) finish({ disconnected: true, error: chrome.runtime.lastError ? chrome.runtime.lastError.message : null }); }); port.postMessage({ v: 1, id: 'edge-hello', type: 'request', method: 'hello', params: { client: { name: 'blood-ext-chrome', version: '0.3.0' } } }); })");
  evidence.nativeHello = JSON.parse(helloRaw || 'null');
  const helloOk = !!(evidence.nativeHello && evidence.nativeHello.ok && evidence.nativeHello.result && evidence.nativeHello.result.engine && evidence.nativeHello.result.engine.status === 'ready');

  const ref = await refGet(URL_TO_TAKE);
  evidence.takeover = { url: URL_TO_TAKE, reference: ref };
  const knownBefore = new Set(((await rpc('job.list', {})).result.jobs || []).map((j) => j.id));
  const t0 = Date.now();
  const dlId = await evalIn('chrome.downloads.download({ url: ' + JSON.stringify(URL_TO_TAKE) + ', saveAs: false }).then((id) => id)');
  let job = null; const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    await sleep(150);
    const jobs = ((await rpc('job.list', {})).result.jobs || []);
    const fresh = jobs.find((j) => !knownBefore.has(j.id));
    if (fresh) { job = fresh; if (['complete', 'error', 'cancelled'].indexOf(fresh.state) >= 0) break; }
  }
  const evs = JSON.parse(await evalIn('JSON.stringify((globalThis.__ed.events || []).filter((e) => e.id === ' + JSON.stringify(dlId) + '))') || '[]');
  let files = walk(path.join(RUN, 'Downloads')).map((p) => ({ path: rel(p), bytes: fs.statSync(p).size, sha256: sha256File(p) }));
  const match = files.find((f) => ref.sha256 && f.sha256 === ref.sha256 && f.bytes === ref.bytes);
  const b = { created: evs.some((e) => e.kind === 'created'), paused: evs.some((e) => e.kind === 'changed' && e.delta && (e.delta.paused === true || e.delta.state === 'paused')), interrupted: evs.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'interrupted' && e.delta.error === 'USER_CANCELED') };
  evidence.takeover.events = b;
  evidence.takeover.engine = job ? { id: job.id, state: job.state, bytesDone: job.bytesDone, error: job.error || null, ms: Date.now() - t0 } : null;
  evidence.takeover.file = match || null;
  evidence.takeover.pass = !!(ref.sha256 && job && job.state === 'complete' && job.bytesDone === ref.bytes && match && b.created && b.paused && b.interrupted);
  evidence.gates = { edgeSideloadId: evidence.edge.extensionIdReturned === derivedId && evidence.edge.runtime && evidence.edge.runtime.id === derivedId, nativeHelloReady: helloOk, takeover: evidence.takeover.pass };
  evidence.gates.overall = evidence.gates.edgeSideloadId && evidence.gates.nativeHelloReady && evidence.gates.takeover;
  evidence.finishedAt = nowIso();
  evidence.ok = evidence.gates.overall;
  fs.writeFileSync(OUT, JSON.stringify(scrub(evidence), null, 2));
  console.log('EDGE', evidence.ok ? 'PASS' : 'FAIL', JSON.stringify({ browser: evidence.edge.browser, version: manifest.version, id: derivedId, helloReady: helloOk, takeover: evidence.takeover.pass, job: job ? job.state : null, bytes: job ? job.bytesDone : null }));
}

async function cleanup() {
  try { if (S) S.close(); } catch (e) {}
  try { if (B) B.close(); } catch (e) {}
  try { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'msedge.exe' -and $_.CommandLine -match 'edge-profile') -or ($_.Name -eq 'blood-nmh.exe' -and $_.CommandLine -match 'caggjiglglibaojhnehgfphmopcmapab') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"], { timeout: 20000 }); } catch (e) {}
  killPid(engine && engine.pid);
  try { sh('schtasks', ['/Delete', '/TN', TASK, '/F']); } catch (e) {}
  if (launcher) { try { fs.rmSync(launcher, { force: true }); } catch (e) {} }
  if (regSwapped) { if (regBefore) sh('reg', ['add', REG_KEY, '/ve', '/t', 'REG_SZ', '/d', regBefore, '/f']); else sh('reg', ['delete', REG_KEY, '/f']); }
  try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); } catch (e) {}
  // Keep only the scrubbed evidence.json; run data (engine state, downloads, temp) must not stay in the repo.
  for (const d of ['LocalAppData', 'Downloads', 'BrowserDL', 'Temp']) {
    try { fs.rmSync(path.join(RUN, d), { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); } catch (e) {}
  }
}
let code = 1;
try { await main(); code = evidence.ok ? 0 : 1; } catch (e) { evidence.errors.push(String(e && e.stack ? e.stack : e).slice(0, 800)); console.error('EDGE error:', e && e.message ? e.message : e); try { fs.mkdirSync(RUN, { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(scrub(evidence), null, 2)); } catch (e2) {} } finally { await cleanup(); }
process.exit(code);
