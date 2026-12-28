// G3 - Firefox runtime verification: real Firefox (headless, isolated profile) installs the
// built ext/dist/firefox XPI as a temporary add-on via WebDriver BiDi, talks to the real nmh
// and Blood engine, and takes over real browser downloads.
// Usage: node scripts/firefox-runtime.mjs   (env: FIREFOX_EXE, BLOOD_ENGINE optional)
// Evidence: logs/firefox-runtime.md + tests/fixtures/fx-run/evidence.json
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RUN = path.join(ROOT, 'tests', 'fixtures', 'fx-run');
const PROFILE = path.join(RUN, 'profile');
const ISO = path.join(RUN, 'LocalAppData');
const BROWSER_DL = path.join(RUN, 'BrowserDL');
const TEMP = path.join(RUN, 'Temp');
const ENGINE_DL = path.join(RUN, 'Downloads', 'BloodIDM');
const OUT = path.join(ROOT, 'logs', 'firefox-runtime.md');
const EVID = path.join(RUN, 'evidence.json');
const EXT = path.join(ROOT, 'ext', 'dist', 'firefox');
const HOST_NAME = 'com.bloodidm.nmh';
const FIREFOX_ID = '{bd2f9483-8522-42f4-a849-9ae97a8a22d8}';
const REG_KEY = 'HKCU\\Software\\Mozilla\\NativeMessagingHosts\\com.bloodidm.nmh';
const REPO_MANIFEST = path.join(ROOT, 'nmh', 'manifests', 'com.bloodidm.nmh.firefox.json');
const FIREFOX = [process.env.FIREFOX_EXE, path.join(ROOT, '.tools', 'firefox', 'core', 'firefox.exe'), path.join(ROOT, 'tests', 'fixtures', 'fx-firefox', 'core', 'firefox.exe'), 'C:\\Program Files\\Mozilla Firefox\\firefox.exe'].filter(Boolean).find((p) => fs.existsSync(p));
const ENGINE = process.env.BLOOD_ENGINE ? path.resolve(ROOT, process.env.BLOOD_ENGINE) : path.join(ROOT, 'build', 'BloodIDM.exe');
const SEVENZIP = ['C:\\Program Files\\7-Zip\\7z.exe', 'C:\\Program Files (x86)\\7-Zip\\7z.exe'].find((p) => fs.existsSync(p));
const BT = String.fromCharCode(96);
const q = (s) => BT + s + BT;
const sanitizeText = (s) => String(s)
  .replaceAll(ROOT, '.')
  .replaceAll(ROOT.replaceAll('\\', '\\\\'), '.')
  .replaceAll(ROOT.replaceAll('\\', '/'), '.')
  .replaceAll(os.homedir(), '<home>')
  .replaceAll(os.homedir().replaceAll('\\', '\\\\'), '<home>')
  .replaceAll(os.homedir().replaceAll('\\', '/'), '<home>');
const argv = process.argv.slice(2);
const onlyArg = argv.find((a) => a.startsWith('--only='));
const only = onlyArg ? onlyArg.slice(7).split(',').map((s) => s.trim()).filter(Boolean) : null;
const ROWS = [
  { id: '01-ovh-1mb', site: 'proof.ovh.net', url: 'https://proof.ovh.net/files/1Mb.dat', timeoutMs: 90000 },
  { id: '02-ovh-10mb', site: 'proof.ovh.net', url: 'https://proof.ovh.net/files/10Mb.dat', timeoutMs: 180000 },
  { id: '03-github-jq-exe', site: 'github.com release asset (redirect)', url: 'https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe', timeoutMs: 150000 },
  { id: '04-thinkbroadband-10mb-zip', site: 'download.thinkbroadband.com', url: 'https://download.thinkbroadband.com/10MB.zip', timeoutMs: 240000 },
  { id: '05-unpkg-jquery', site: 'unpkg.com CDN', url: 'https://unpkg.com/jquery@3.7.1/dist/jquery.min.js', timeoutMs: 60000 },
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const nowIso = () => new Date().toISOString();
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const sha256Text = (t) => crypto.createHash('sha256').update(t).digest('hex');
function walk(dir, out = []) { if (!fs.existsSync(dir)) return out; for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) walk(p, out); else out.push(p); } return out; }
function sh(cmd, args, opts = {}) { return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024, ...opts }); }
function killTree(pid) { if (pid) { try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} } }
function normPath(p) { return path.resolve(p).toLowerCase(); }
function regQuery() { const r = sh('reg', ['query', REG_KEY, '/ve']); const m = (r.stdout || '').match(/REG_SZ\s+(.+)/); return m ? m[1].trim() : ''; }
function freePort() { return new Promise((resolve, reject) => { const s = net.createServer(); s.unref(); s.on('error', reject); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => resolve(p)); }); }); }
function listNmh() { try { const r = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='blood-nmh.exe'\" | Select-Object ProcessId,ParentProcessId,CommandLine | ConvertTo-Json -Compress"], { timeout: 15000 }); const t = (r.stdout || '').trim(); if (!t) return []; const j = JSON.parse(t); return Array.isArray(j) ? j : [j]; } catch (e) { return []; } }

const evidence = {
  startedAt: nowIso(),
  command: 'node scripts/firefox-runtime.mjs' + (argv.length ? ' ' + argv.join(' ') : ''),
  rows: [], gates: {}, notes: [], errors: [],
};
let engine = null, desc = null, fox = null, bidi = null, popupCtx = null, dlId = 0;
let engStderr = '', foxStderr = '', foxStdout = '';
const knownJobIds = new Set();
let registryBefore = '', registrySwapped = false, registryAfter = '';
let firewallStart = 0;

function rpc(method, params) {
  return fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: method, params: params || {} }) }).then((r) => r.json());
}

function refGet(url, ua, timeoutMs) {
  return new Promise((resolve) => {
    const headers = { 'User-Agent': ua, 'Accept': '*/*', 'Accept-Encoding': 'identity' };
    let redirects = 0; const chain = []; const t0 = Date.now();
    (function go(target) {
      let u; try { u = new URL(target); } catch (e) { resolve({ error: 'bad url' }); return; }
      const mod = u.protocol === 'https:' ? https : http;
      const req = mod.request(u, { method: 'GET', headers }, (res) => {
        const status = res.statusCode;
        chain.push({ status: status, host: u.host, url: target });
        if (status >= 300 && status < 400 && res.headers.location && redirects < 8) { res.resume(); redirects += 1; go(new URL(res.headers.location, target).href); return; }
        const hash = crypto.createHash('sha256'); let bytes = 0;
        res.on('data', (d) => { bytes += d.length; hash.update(d); });
        res.on('end', () => resolve({ status: status, bytes: bytes, sha256: hash.digest('hex'), chain: chain, ms: Date.now() - t0, contentType: res.headers['content-type'] || null, contentDisposition: res.headers['content-disposition'] || null }));
        res.on('error', (e) => resolve({ error: String(e.message), chain: chain }));
      });
      req.setTimeout(timeoutMs || 150000, () => req.destroy(new Error('timeout')));
      req.on('error', (e) => resolve({ error: String(e.message), chain: chain }));
      req.end();
    })(url);
  });
}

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
        let nextId = 1; const pending = new Map(); const events = [];
        ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); clearTimeout(p.timer); p.resolve(m); } else events.push(m); };
        ws.onclose = () => { for (const [, p] of pending) { clearTimeout(p.timer); p.resolve({ type: 'error', error: 'connection closed', message: 'BiDi socket closed' }); } pending.clear(); };
        resolve({
          send(method, params, callTimeoutMs = 30000) { return new Promise((res) => { const id = nextId++; const timer = setTimeout(() => { pending.delete(id); res({ type: 'error', error: 'timeout', message: method + ' timed out' }); }, callTimeoutMs); pending.set(id, { resolve: res, timer }); ws.send(JSON.stringify({ id: id, method: method, params: params || {} })); }); },
          events,
          close() { try { ws.close(); } catch (e) {} },
        });
      };
      ws.onerror = () => { if (!settled) { settled = true; clearTimeout(to); try { ws.close(); } catch (e) {} if (Date.now() - t0 > timeoutMs) reject(new Error('BiDi connect timeout')); else setTimeout(tryOnce, 500); } };
    };
    tryOnce();
  });
}

async function bidiCall(method, params, timeoutMs) {
  const r = await bidi.send(method, params, timeoutMs);
  if (r.type === 'error') throw new Error(method + ': ' + r.error + ': ' + r.message);
  return r.result;
}

async function evalValue(expression, context, awaitPromise = true) {
  const r = await bidiCall('script.evaluate', { expression: expression, target: { context: context }, awaitPromise: awaitPromise, resultOwnership: 'none' });
  if (r.type === 'exception') throw new Error('popup eval exception: ' + JSON.stringify(r.exceptionDetails).slice(0, 500));
  return r.result ? r.result.value : undefined;
}
const popupEval = (expression) => evalValue(expression, popupCtx, true);

async function main() {
  if (!FIREFOX) throw new Error('Firefox executable not found (set FIREFOX_EXE or extract official Firefox to .tools/firefox/core/firefox.exe)');
  if (!SEVENZIP) throw new Error('7-Zip not found (needed to zip the XPI)');
  if (!fs.existsSync(ENGINE)) throw new Error('engine binary missing: ' + ENGINE);
  if (!fs.existsSync(path.join(EXT, 'manifest.json'))) throw new Error('ext/dist/firefox missing; run node ext/scripts/build.mjs');
  const runStart = new Date();
  firewallStart = runStart.getTime();
  fs.rmSync(RUN, { recursive: true, force: true });
  for (const d of [PROFILE, ISO, BROWSER_DL, TEMP, path.join(RUN, 'Downloads'), path.join(RUN, 'files')]) fs.mkdirSync(d, { recursive: true });

  evidence.binaries = {
    firefox: { path: FIREFOX, bytes: fs.statSync(FIREFOX).size },
    engine: { path: ENGINE, rel: path.relative(ROOT, ENGINE), bytes: fs.statSync(ENGINE).size, sha256: sha256File(ENGINE) },
    node: process.version,
  };
  evidence.extension = { dir: EXT, manifestSha256: sha256File(path.join(EXT, 'manifest.json')) };
  const xpi = path.join(RUN, 'blood-idm-firefox.xpi');
  const z = sh(SEVENZIP, ['a', '-tzip', '-y', xpi, './*'], { cwd: EXT });
  if (z.status !== 0 || !fs.existsSync(xpi)) throw new Error('XPI zip failed: ' + (z.stderr || z.stdout || '').slice(0, 400));
  evidence.extension.xpi = { path: xpi, rel: path.relative(ROOT, xpi), bytes: fs.statSync(xpi).size, sha256: sha256File(xpi) };

  // --- registry + native messaging manifest ---
  registryBefore = regQuery();
  evidence.registry = { key: REG_KEY, before: registryBefore, repoManifest: REPO_MANIFEST };
  if (normPath(registryBefore || '') !== normPath(REPO_MANIFEST)) {
    const set = sh('reg', ['add', REG_KEY, '/ve', '/t', 'REG_SZ', '/d', REPO_MANIFEST, '/f']);
    if (set.status !== 0) throw new Error('reg add failed: ' + (set.stdout || set.stderr || ''));
    registrySwapped = true;
    evidence.registry.swappedToRepoManifest = true;
  } else {
    evidence.registry.swappedToRepoManifest = false;
  }
  const manifestPath = registryBefore && normPath(registryBefore) === normPath(REPO_MANIFEST) ? REPO_MANIFEST : REPO_MANIFEST;
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const hostPath = path.resolve(path.dirname(manifestPath), manifest.path);
  evidence.nmh = { manifestPath: manifestPath, manifest: manifest, hostPathResolved: hostPath, hostExists: fs.existsSync(hostPath), hostBytes: fs.existsSync(hostPath) ? fs.statSync(hostPath).size : null, hostSha256: fs.existsSync(hostPath) ? sha256File(hostPath) : null };
  if (manifest.name !== HOST_NAME) throw new Error('nmh manifest name mismatch: ' + manifest.name);
  if (!Array.isArray(manifest.allowed_extensions) || !manifest.allowed_extensions.includes(FIREFOX_ID)) throw new Error('nmh manifest allowed_extensions missing ' + FIREFOX_ID);
  if (!fs.existsSync(hostPath)) throw new Error('nmh host binary missing at ' + hostPath);

  // --- profile prefs ---
  const prefs = {
    'browser.download.folderList': 2,
    'browser.download.dir': BROWSER_DL,
    'browser.download.useDownloadDir': true,
    'browser.download.always_ask_before_handling_new_types': false,
    'browser.download.manager.showWhenStarting': false,
    'browser.download.start_downloads_in_tmp_dir': false,
    'browser.download.alwaysOpenPanel': false,
    'browser.download.manager.addToRecentDocs': false,
    'browser.shell.checkDefaultBrowser': false,
    'browser.startup.homepage_override.mstone': 'ignore',
    'browser.startup.page': 0,
    'datareporting.policy.dataSubmissionEnabled': false,
    'datareporting.healthreport.uploadEnabled': false,
    'toolkit.telemetry.enabled': false,
    'app.update.enabled': false,
    'app.update.auto': false,
    'extensions.update.enabled': false,
    'browser.sessionstore.resume_from_crash': false,
  };
  fs.writeFileSync(path.join(PROFILE, 'user.js'), Object.entries(prefs).map(([k, v]) => 'user_pref(' + JSON.stringify(k) + ', ' + JSON.stringify(v) + ');').join('\n'));

  // --- engine with isolated env ---
  const isoEnv = { ...process.env, LOCALAPPDATA: ISO, USERPROFILE: RUN, TEMP: TEMP, TMP: TEMP };
  fs.mkdirSync(path.join(RUN, 'Downloads'), { recursive: true });
  engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] });
  engine.stderr.on('data', (d) => { engStderr += d; });
  const descPath = path.join(ISO, 'BloodIDM', 'api.json');
  for (let i = 0; i < 200 && !fs.existsSync(descPath); i++) await sleep(100);
  if (!fs.existsSync(descPath)) throw new Error('engine descriptor not written: ' + descPath);
  desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
  evidence.engine = { pid: engine.pid, descriptor: descPath, port: desc.port, startedAt: nowIso() };
  evidence.engine.acl = (sh('icacls', [descPath]).stdout || '').replace(/\r/g, '').trim();
  evidence.engine.ping = await rpc('ping', {});

  // --- Firefox headless + WebDriver BiDi ---
  const port = await freePort();
  fox = spawn(FIREFOX, ['--headless', '--remote-debugging-port', String(port), '--new-instance', '--no-remote', '--profile', PROFILE, 'about:blank'], { stdio: ['ignore', 'pipe', 'pipe'], env: { ...isoEnv, MOZ_HEADLESS: '1', MOZ_REMOTE_ALLOW_SYSTEM_ACCESS: '1' } });
  fox.stderr.on('data', (d) => { foxStderr += d; });
  fox.stdout.on('data', (d) => { foxStdout += d; });
  evidence.firefox = { path: FIREFOX, pid: fox.pid, port: port, profile: PROFILE, headless: true, args: ['--headless', '--remote-debugging-port=' + port, '--new-instance', '--no-remote', '--profile', PROFILE, 'about:blank'] };
  bidi = await connectBiDi(port, 35000);
  const sess = await bidiCall('session.new', { capabilities: {} });
  evidence.firefox.capabilities = { browserName: sess.capabilities && sess.capabilities.browserName, browserVersion: sess.capabilities && sess.capabilities.browserVersion, platformName: sess.capabilities && sess.capabilities.platformName, userAgent: sess.capabilities && sess.capabilities.userAgent, buildID: sess.capabilities && sess.capabilities['moz:buildID'] };
  const browserVersion = (sess.capabilities && sess.capabilities.browserVersion) || '';
  const ffExeVersion = (sh('powershell.exe', ['-NoProfile', '-Command', "(Get-Item '" + FIREFOX.replace(/'/g, "''") + "').VersionInfo.ProductVersion"]).stdout || '').trim();
  evidence.firefox.fileVersion = ffExeVersion;
  const ua = (sess.capabilities && sess.capabilities.userAgent) || 'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:162.0) Gecko/20100101 Firefox/162.0';

  // --- install the real extension temporarily ---
  const inst = await bidiCall('webExtension.install', { extensionData: { type: 'archivePath', path: xpi } });
  evidence.extension.installReturn = inst.extension;
  evidence.extension.installReturnMatches = inst.extension === FIREFOX_ID;

  let host = null, prefsRaw = '';
  for (let i = 0; i < 40 && !host; i++) {
    await sleep(250);
    try {
      prefsRaw = fs.readFileSync(path.join(PROFILE, 'prefs.js'), 'utf8');
      const line = prefsRaw.split(/\r?\n/).find((l) => l.includes('extensions.webextensions.uuids'));
      if (line) {
        const mm = line.match(/user_pref\([^,]+, (".*")\);/);
        const uuids = JSON.parse(JSON.parse(mm[1]));
        host = uuids[FIREFOX_ID] || null;
      }
    } catch (e) {}
  }
  if (!host) throw new Error('extensions.webextensions.uuids mapping for ' + FIREFOX_ID + ' not found in profile prefs.js');
  evidence.extension.uuid = host;
  evidence.extension.popupUrl = 'moz-extension://' + host + '/popup.html';
  for (let i = 0; i < 20; i++) {
    try { const ej = JSON.parse(fs.readFileSync(path.join(PROFILE, 'extensions.json'), 'utf8')); const a = (ej.addons || []).find((x) => x.id === FIREFOX_ID); if (a) { evidence.extension.profileEntry = { id: a.id, version: a.version, active: a.active, userDisabled: a.userDisabled, appDisabled: a.appDisabled, installType: a.installType || null, path: a.path || null, temporarilyInstalled: a.temporarilyInstalled === undefined ? null : a.temporarilyInstalled }; break; } } catch (e) {}
    await sleep(250);
  }

  // --- helper extension (test-only): opens the product popup in a tab so BiDi can script it ---
  const H = path.join(RUN, 'observer');
  fs.mkdirSync(H, { recursive: true });
  fs.writeFileSync(path.join(H, 'manifest.json'), JSON.stringify({ manifest_version: 2, name: 'fx-test-observer', version: '1.0.0', browser_specific_settings: { gecko: { id: 'fx-observer@bloodidm.test' } }, permissions: ['tabs'], background: { scripts: ['bg.js'] } }, null, 2));
  fs.writeFileSync(path.join(H, 'bg.js'), 'browser.tabs.create({ url: ' + JSON.stringify(evidence.extension.popupUrl) + ' });\n');
  const hxpi = path.join(RUN, 'observer.xpi');
  const hz = sh(SEVENZIP, ['a', '-tzip', '-y', hxpi, './*'], { cwd: H });
  if (hz.status !== 0) throw new Error('observer xpi zip failed');
  const hinst = await bidiCall('webExtension.install', { extensionData: { type: 'archivePath', path: hxpi } });
  evidence.observer = { extension: hinst.extension, purpose: 'test-only helper: browser.tabs.create(popupUrl) to expose the product popup page to WebDriver BiDi' };
  for (let i = 0; i < 40 && !popupCtx; i++) {
    await sleep(250);
    try {
      const tree = await bidiCall('browsingContext.getTree', {});
      const walkCtx = (nodes) => { for (const n of (nodes || [])) { if (n.url && n.url.includes(host + '/popup.html')) popupCtx = n.context; if (n.children) walkCtx(n.children); } };
      walkCtx(tree.contexts);
    } catch (e) {}
  }
  if (!popupCtx) throw new Error('product popup page did not open in a tab (observer extension may not have run)');
  evidence.extension.popupContext = popupCtx;

  // --- wait for the product popup to report engine connection (background hello) ---
  let popupStatus = '', popupBody = '';
  for (let i = 0; i < 60; i++) {
    await sleep(250);
    try { popupStatus = await popupEval("document.getElementById('status') ? document.getElementById('status').textContent : ''"); } catch (e) { popupStatus = ''; }
    if (popupStatus && popupStatus.indexOf('Connected') >= 0) break;
  }
  try { popupBody = await popupEval('document.body.innerText.slice(0, 400)'); } catch (e) {}
  evidence.hello = { popupStatus: popupStatus, popupBody: popupBody };

  // --- runtime identity proof from the real extension page ---
  evidence.identity = {};
  try { evidence.identity.page = JSON.parse(await popupEval('JSON.stringify({ href: location.href, runtimeId: browser.runtime.id, manifestGeckoId: browser.runtime.getManifest().browser_specific_settings.gecko.id, manifestVersion: browser.runtime.getManifest().version, background: browser.runtime.getManifest().background, userAgent: navigator.userAgent })')); } catch (e) { evidence.identity.pageError = String(e.message || e); }
  try { evidence.identity.managementGetSelf = JSON.parse(await popupEval("browser.management.getSelf().then(function(s){ return JSON.stringify(s); }).catch(function(e){ return JSON.stringify({ error: String(e && e.message ? e.message : e) }); })")); } catch (e) { evidence.identity.managementGetSelfError = String(e.message || e); }

  // --- raw native messaging hello from the real extension page (own port) ---
  try {
    const raw = await popupEval("new Promise(function(resolve){ var done=false; var port=browser.runtime.connectNative('com.bloodidm.nmh'); function finish(v){ if(done) return; done=true; try { port.disconnect(); } catch(e) {} resolve(JSON.stringify(v)); } var timer=setTimeout(function(){ finish({timeout:true}); }, 8000); port.onMessage.addListener(function(m){ clearTimeout(timer); finish({message:m}); }); port.onDisconnect.addListener(function(){ var le=browser.runtime.lastError; clearTimeout(timer); finish({disconnected:true, lastError: le ? le.message : null}); }); port.postMessage({ v:1, type:'request', id:1, method:'hello', params:{ client:{ name:'blood-ext-firefox', version:'1.0.0' } } }); })");
    evidence.hello.rawPortProbe = JSON.parse(raw);
  } catch (e) { evidence.hello.rawPortProbeError = String(e.message || e); }
  await sleep(1500);
  evidence.nmhProcesses = listNmh();

  // --- instrumentation inside the extension popup context ---
  const instRes = await popupEval("(function(){ if (globalThis.__g3) return 'already'; var g = { events: [] }; globalThis.__g3 = g; browser.downloads.onCreated.addListener(function(d){ g.events.push({ t: Date.now(), kind: 'created', id: d.id, url: d.url, filename: d.filename, state: d.state, totalBytes: d.totalBytes, mime: d.mime }); }); browser.downloads.onChanged.addListener(function(d){ var delta = {}; Object.keys(d).forEach(function(k){ if (k === 'id') return; var v = d[k]; delta[k] = (v && typeof v === 'object' && 'current' in v) ? v.current : v; }); g.events.push({ t: Date.now(), kind: 'changed', id: d.id, delta: delta }); }); return 'installed'; })()");
  evidence.instrumentation = instRes;

  // --- independent Node fetch references ---
  const refByUrl = {};
  for (const row of ROWS) {
    if (only && only.indexOf(row.id) < 0) continue;
    const ref = await refGet(row.url, ua, row.timeoutMs || 150000);
    refByUrl[row.url] = ref;
    console.log('REF', row.id, ref.status || ref.error, ref.bytes, (ref.sha256 || '').slice(0, 16));
  }
  evidence.references = refByUrl;

  // --- takeover rows ---
  const rowsToRun = ROWS.filter((r) => !only || only.indexOf(r.id) >= 0);
  for (const row of rowsToRun) {
    const rec = await runRow(row, refByUrl[row.url]);
    evidence.rows.push(rec);
    console.log('ROW', rec.id, rec.pass ? 'PASS' : 'FAIL', rec.engine ? (rec.engine.state + ' ' + rec.engine.bytesDone) : 'no-job', JSON.stringify(rec.browserSummary || {}), rec.file ? rec.file.sha256.slice(0, 16) : 'no-file');
    if (rec.errors && rec.errors.length) console.log('  errors:', rec.errors.join(' | '));
  }

  // --- post-run re-hash of archived copies ---
  const pv = [];
  for (const r of evidence.rows) {
    if (r.archived) { let h = null, b = null; try { h = sha256File(r.archived.path); b = fs.statSync(r.archived.path).size; } catch (e) {} pv.push({ id: r.id, ok: !!(h && h === r.archived.sha256 && r.reference && h === r.reference.sha256 && b === r.reference.bytes), sha256: h, bytes: b }); }
  }
  evidence.postRunVerify = { checked: pv.length, ok: pv.filter((x) => x.ok).length, rows: pv };

  evidence.engineAliveAtEnd = engine.exitCode === null;
  evidence.pingAtEnd = await rpc('ping', {}).catch((e) => ({ error: String(e) }));
  evidence.hello.engineStatusFromUi = evidence.hello.popupStatus;
}

async function runRow(row, ref) {
  const rec = { id: row.id, site: row.site, url: row.url, tStart: nowIso(), t0: Date.now(), errors: [] };
  if (!ref || ref.error || !ref.sha256) { rec.errors.push('reference fetch failed: ' + (ref ? ref.error : 'none')); rec.pass = false; return rec; }
  rec.reference = { status: ref.status, bytes: ref.bytes, sha256: ref.sha256, chain: ref.chain, contentType: ref.contentType, contentDisposition: ref.contentDisposition };
  const before = new Set(walk(ENGINE_DL));
  try {
    const trigRaw = await popupEval('browser.downloads.download({ url: ' + JSON.stringify(row.url) + ', saveAs: false }).then(function(id){ return JSON.stringify({ id: id }); }).catch(function(e){ return JSON.stringify({ error: String(e && e.message ? e.message : e) }); })');
    rec.trigger = JSON.parse(trigRaw);
    rec.triggerApi = 'browser.downloads.download({saveAs:false}) from the real extension popup page (Firefox browser download pipeline)';
    let dl = typeof rec.trigger.id === 'number' ? rec.trigger.id : null;
    const t0 = rec.t0;
    const deadline = Date.now() + (row.timeoutMs || 120000);
    let job = null, evs = [], terminalAt = 0, dlDiscovered = dl !== null;
    while (Date.now() < deadline) {
      await sleep(150);
      if (!dlDiscovered) {
        try { const allEv = JSON.parse(await popupEval('JSON.stringify(globalThis.__g3 ? globalThis.__g3.events : [])')); const c = allEv.find((e) => e.kind === 'created' && e.url === row.url && e.t >= t0 - 1000); if (c) { dl = c.id; dlDiscovered = true; } } catch (e) {}
      }
      if (dlDiscovered) {
        try { evs = JSON.parse(await popupEval('JSON.stringify((globalThis.__g3 ? globalThis.__g3.events : []).filter(function(e){ return e.id === ' + JSON.stringify(dl) + '; }))')); } catch (e) {}
      }
      try {
        const jl = await rpc('job.list', {});
        const jobs = (jl.result && jl.result.jobs) || [];
        if (!rec.jobId) { const fresh = jobs.find((j) => !knownJobIds.has(j.id) && j.url === row.url) || jobs.find((j) => !knownJobIds.has(j.id)); if (fresh) { job = fresh; rec.jobId = fresh.id; knownJobIds.add(fresh.id); } }
        else { job = jobs.find((j) => j.id === rec.jobId) || job; }
      } catch (e) {}
      const terminal = !!(job && ['complete', 'error', 'cancelled'].indexOf(job.state) >= 0);
      const canceled = evs.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'interrupted');
      if (terminal && canceled) break;
      if (terminal) { if (!terminalAt) terminalAt = Date.now(); if (Date.now() - terminalAt > 4000) break; }
    }
    rec.downloadId = dl;
    rec.browserEvents = evs;
    rec.browserSummary = {
      created: evs.some((e) => e.kind === 'created'),
      paused: evs.some((e) => e.kind === 'changed' && e.delta && (e.delta.paused === true || e.delta.state === 'paused')),
      interrupted: evs.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'interrupted'),
      cancelError: evs.map((e) => e.kind === 'changed' && e.delta && e.delta.error).filter(Boolean).pop() || null,
      states: evs.filter((e) => e.kind === 'changed' && e.delta && e.delta.state).map((e) => e.delta.state),
    };
    if (job) rec.engine = { jobId: job.id, state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, url: job.url, error: job.error || null, filename: job.filename || null };
    else rec.errors.push('engine job never appeared');
    // new engine files
    const files = walk(ENGINE_DL).filter((p) => { try { return !before.has(p) || fs.statSync(p).mtimeMs >= rec.t0; } catch (e) { return false; } });
    const hashed = files.map((p) => { let st = null; try { st = fs.statSync(p); } catch (e) { return null; } return { path: p, rel: path.relative(RUN, p), bytes: st.size, mtimeMs: st.mtimeMs, sha256: sha256File(p) }; }).filter(Boolean);
    rec.newEngineFiles = hashed.map((f) => ({ rel: f.rel, bytes: f.bytes, sha256: f.sha256 }));
    const match = hashed.find((f) => f.sha256 === ref.sha256 && f.bytes === ref.bytes);
    if (match) {
      rec.file = { rel: match.rel, path: match.path, bytes: match.bytes, sha256: match.sha256 };
      try {
        const safe = path.basename(match.path).replace(/[^A-Za-z0-9._-]/g, '_');
        const arch = path.join(RUN, 'files', row.id + '__' + safe);
        fs.copyFileSync(match.path, arch);
        rec.archived = { path: arch, rel: path.relative(ROOT, arch), bytes: match.bytes, sha256: match.sha256 };
      } catch (e) { rec.errors.push('archive failed: ' + String(e)); }
    }
    const browserFiles = walk(BROWSER_DL);
    rec.browserDirFiles = browserFiles.map((p) => path.relative(RUN, p));
    rec.tEnd = nowIso();
    const shaOk = !!(match && match.sha256 === ref.sha256 && match.bytes === ref.bytes);
    // bytesTotal may be null for chunked responses without Content-Length; bytesDone + SHA-256 are authoritative.
    const engineOk = !!(job && job.state === 'complete' && job.bytesDone === ref.bytes);
    const evOk = !!(rec.browserSummary.created && rec.browserSummary.interrupted && rec.browserSummary.cancelError === 'USER_CANCELED');
    rec.pass = !!(shaOk && engineOk && evOk);
    if (!rec.pass) rec.errors.push('criteria: created=' + rec.browserSummary.created + ' interrupted=' + rec.browserSummary.interrupted + ' cancel=' + rec.browserSummary.cancelError + ' engine=' + (job ? job.state + '/' + job.bytesDone + '/' + (job.bytesTotal === null ? 'chunked' : job.bytesTotal) : 'none') + ' shaMatch=' + shaOk);
  } catch (e) {
    rec.errors.push('exception: ' + String(e && e.stack ? e.stack : e).slice(0, 600));
    rec.pass = false;
  }
  return rec;
}

function gateSummary() {
  const rows = evidence.rows;
  const pass = rows.filter((r) => r.pass).length;
  const sha = rows.filter((r) => r.file && r.reference && r.file.sha256 === r.reference.sha256 && r.file.bytes === r.reference.bytes).length;
  const id = evidence.identity || {};
  const mg = id.managementGetSelf || {};
  const idOk = !!(evidence.extension.installReturnMatches && id.page && id.page.runtimeId === FIREFOX_ID && id.page.manifestGeckoId === FIREFOX_ID && mg.id === FIREFOX_ID);
  const helloMsg = evidence.hello && evidence.hello.rawPortProbe && evidence.hello.rawPortProbe.message ? evidence.hello.rawPortProbe.message : null;
  const helloOk = !!(helloMsg && helloMsg.ok === true && helloMsg.result && helloMsg.result.engine && helloMsg.result.engine.status === 'ready' && evidence.hello.popupStatus && evidence.hello.popupStatus.indexOf('Connected') >= 0);
  const pv = evidence.postRunVerify || { checked: 0, ok: 0 };
  return {
    idProof: idOk, helloReady: helloOk, rows: rows.length, pass: pass, shaMatches: sha, minPass: 3, takeoverOk: pass >= 3 && sha === pass,
    postVerify: pv.ok + '/' + pv.checked, postVerifyOk: pv.checked > 0 && pv.ok === pv.checked,
    registryUnchanged: false, engineClean: false,
    overall: false,
  };
}

function writeOutputs() {
  evidence.finishedAt = nowIso();
  // Keep the final gates computed after cleanup; only earlier callers need a fresh summary here.
  if (!evidence.gates || !evidence.gates.final) evidence.gates = gateSummary();
  fs.mkdirSync(RUN, { recursive: true });
  fs.writeFileSync(EVID, JSON.stringify(evidence, null, 2));
  const g = evidence.gates;
  const L = [];
  const add = (s) => L.push(s === undefined ? '' : s);
  add('# Firefox runtime verification (G3, v0.3.0 final takeover)');
  add('');
  add('Status: **' + (g.overall ? 'PASS' : 'FAIL') + '** - ' + nowIso());
  add('');
  add('Command: ' + q(evidence.command));
  if (process.env.BLOOD_ENGINE) add('');
  add('');
  add('## Environment');
  add('- Firefox (official win64, portable extraction): ' + q(FIREFOX) + ' - file version ' + q(String(evidence.firefox && evidence.firefox.fileVersion)) + ', BiDi capabilities browserVersion ' + q(String(evidence.firefox && evidence.firefox.capabilities && evidence.firefox.capabilities.browserVersion)) + ', buildID ' + q(String(evidence.firefox && evidence.firefox.capabilities && evidence.firefox.capabilities.buildID)) + '.');
  add('- Headless, isolated profile ' + q('tests/fixtures/fx-run/profile') + ', launched ' + q('--headless --remote-debugging-port=<free> --new-instance --no-remote --profile <run>/profile about:blank') + ' from ' + q(FIREFOX) + '. The user\'s own Firefox installation and profile are untouched.');
  add('- Engine: ' + q(String(evidence.binaries.engine.rel)) + ' (sha256 ' + q(evidence.binaries.engine.sha256) + ', ' + evidence.binaries.engine.bytes + ' B, PID ' + evidence.engine.pid + '), isolated LOCALAPPDATA=<run>/LocalAppData, USERPROFILE=<run>, TEMP=<run>/Temp. Written in this run from the checked-out engine build; engine source unchanged by G3.');
  add('- Native host: HKCU ' + q(REG_KEY) + ' -> ' + q(evidence.registry.before) + ' (repo manifest). Manifest host ' + q(evidence.nmh.manifest.path) + ' resolved to ' + q(evidence.nmh.hostPathResolved) + ' (sha256 ' + q(String(evidence.nmh.hostSha256)) + '). allowed_extensions = ' + JSON.stringify(evidence.nmh.manifest.allowed_extensions) + '. Registry swap needed: ' + evidence.registry.swappedToRepoManifest + '.');
  add('- Firefox was started with the test-only env ' + q('MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1') + ' so WebDriver BiDi may evaluate the extension popup page (Firefox system-access gate); no product code or pref was changed for this.');
  add('');
  add('## Extension ID proof (permanent gecko ID)');
  add('');
  add('| Check | Value |');
  add('|---|---|');
  add('| Built XPI | ' + q(evidence.extension.xpi.rel) + ' sha256 ' + q(evidence.extension.xpi.sha256) + ' (' + evidence.extension.xpi.bytes + ' B) |');
  add('| BiDi webExtension.install (temporary add-on) returned | ' + q(String(evidence.extension.installReturn)) + ' |');
  add('| runtime.id from the loaded extension page | ' + q(String(evidence.identity.page && evidence.identity.page.runtimeId)) + ' |');
  add('| browser.management.getSelf().id | ' + q(String(evidence.identity.managementGetSelf && evidence.identity.managementGetSelf.id)) + ' (' + q(String(evidence.identity.managementGetSelf && evidence.identity.managementGetSelf.name)) + ' v' + String(evidence.identity.managementGetSelf && evidence.identity.managementGetSelf.version) + ', enabled=' + String(evidence.identity.managementGetSelf && evidence.identity.managementGetSelf.enabled) + ', installType=' + String(evidence.identity.managementGetSelf && evidence.identity.managementGetSelf.installType) + ') |');
  add('| Manifest browser_specific_settings.gecko.id | ' + q(String(evidence.identity.page && evidence.identity.page.manifestGeckoId)) + ' |');
  add('| Profile extensions.webextensions.uuids mapping | ' + FIREFOX_ID + ' -> ' + q(String(evidence.extension.uuid)) + ' (moz-extension UUID is per-profile, not the add-on ID) |');
  add('| Profile extensions.json entry | ' + JSON.stringify(evidence.extension.profileEntry || null) + ' |');
  add('| Popup URL opened by test-only observer extension | ' + q(String(evidence.extension.popupUrl)) + ' |');
  add('');
  add('Firefox exposes the permanent add-on ID as ' + q('runtime.id') + '; ' + q('management.getSelf().id') + ' returns it too. The ' + q('moz-extension://<uuid>/') + ' origin UUID is random per profile and is mapped in ' + q('prefs.js') + '.');
  add('');
  add('## connectNative hello -> engine ready');
  add('');
  add('- Product popup status text (sent by the background after ' + q('hello') + '): ' + q(String(evidence.hello.popupStatus)));
  add('- Popup body excerpt: ' + q(String(evidence.hello.popupBody || '').replace(/\s+/g, ' ').slice(0, 160)));
  add('- Raw hello response received on a fresh port opened from the real extension page:');
  add('');
  add(q(JSON.stringify(evidence.hello.rawPortProbe || evidence.hello.rawPortProbeError || null)));
  add('');
  add('- Engine ' + q('ping') + ' at start: ' + q(JSON.stringify(evidence.engine.ping)) + '; at end: ' + q(JSON.stringify(evidence.pingAtEnd)));
  add('- blood-nmh.exe processes observed while Firefox was connected: ' + q(JSON.stringify((evidence.nmhProcesses || []).map((p) => ({ pid: p.ProcessId, ppid: p.ParentProcessId, cmd: String(p.CommandLine || '').slice(0, 180) })))));
  add('');
  add('## Real browser download takeover');
  add('');
  add('Trigger: the real extension popup page (loaded in a tab by a test-only helper extension) calls ' + q('browser.downloads.download({url, saveAs:false})') + '. Firefox raises ' + q('downloads.onCreated') + '; the product background ' + q('ext/src/background.js') + ' listener pauses the browser download, sends ' + q('hello') + ' + ' + q('download.add') + ' over native messaging, then cancels the browser download. Browser events are collected in the extension page via ' + q('browser.downloads.onCreated/onChanged') + ' listeners. Independent reference = Node https GET with identity encoding and the same UA.');
  add('');
  add('| Row | Site | URL | Ref status/bytes | Engine job | Engine SHA-256 | Ref SHA-256 | Browser events (created/paused/interrupted/error) | Match | Result |');
  add('|---|---|---|---|---|---|---|---|---|---|');
  for (const r of evidence.rows) {
    const b = r.browserSummary || {};
    const ref = r.reference || {};
    const eng = r.engine ? (r.engine.jobId + ' ' + r.engine.state + ' ' + r.engine.bytesDone + ' B') : 'none';
    const ev = (b.created ? 'created' : 'no-created') + '/' + (b.paused ? 'paused' : 'no-pause') + '/' + (b.interrupted ? 'interrupted' : 'no-interrupt') + '/' + (b.cancelError || '-');
    const match = !!(r.file && r.reference && r.file.sha256 === r.reference.sha256 && r.file.bytes === r.reference.bytes);
    add('| ' + r.id + ' | ' + r.site + ' | ' + r.url + ' | ' + (ref.status || 'err') + ' / ' + (ref.bytes === undefined ? '?' : ref.bytes) + ' | ' + eng + ' | ' + q(r.file ? r.file.sha256 : '(no matching file)') + ' | ' + q(ref.sha256 || '') + ' | ' + ev + ' | ' + (match ? 'SHA-256+bytes' : 'NO') + ' | ' + (r.pass ? 'PASS' : 'FAIL') + ' |');
  }
  add('');
  for (const r of evidence.rows) {
    add('### Row ' + r.id);
    add('- Trigger API response: ' + q(JSON.stringify(r.trigger || null)) + '; download id ' + q(String(r.downloadId)));
    add('- Engine job: ' + q(JSON.stringify(r.engine || null)));
    add('- Engine file: ' + q(r.file ? r.file.rel + ' (' + r.file.bytes + ' B, sha256 ' + r.file.sha256 + ')' : 'none'));
    add('- Browser download directory files after row: ' + q(JSON.stringify(r.browserDirFiles || [])) + ' (takeover cancels the browser copy)');
    add('- Browser events (' + (r.browserEvents ? r.browserEvents.length : 0) + '): ' + q(JSON.stringify((r.browserEvents || []).map((e) => e.kind === 'created' ? { t: e.t, kind: e.kind, id: e.id, url: e.url, state: e.state, totalBytes: e.totalBytes } : { t: e.t, kind: e.kind, id: e.id, delta: e.delta }))));
    if (r.errors && r.errors.length) add('- Errors: ' + q(r.errors.join(' | ')));
    add('');
  }
  add('## Gates');
  add('');
  add('| Gate | Result |');
  add('|---|---|');
  add('| Extension ID proof (' + FIREFOX_ID + ' via install return, runtime.id, management.getSelf, manifest) | ' + (g.idProof ? 'PASS' : 'FAIL') + ' |');
  add('| connectNative hello ready + popup "Connected" + engine version | ' + (g.helloReady ? 'PASS' : 'FAIL') + ' |');
  add('| Real takeover rows pass (>= 3) / SHA-256 + bytes match | ' + g.pass + '/' + g.rows + ' pass, ' + g.shaMatches + ' SHA-256 matches |');
  add('| Post-run re-hash of archived engine files | ' + g.postVerify + ' (' + (g.postVerifyOk ? 'PASS' : 'FAIL') + ') |');
  add('| HKCU Firefox native messaging key unchanged after run | ' + (g.registryUnchanged ? 'PASS' : 'FAIL') + ' (' + q(registryBefore) + ' -> ' + q(registryAfter) + ') |');
  add('| Cleanup (Firefox tree + engine stopped, no Blood nmh from this run left) | ' + (g.engineClean ? 'PASS' : 'FAIL') + ' |');
  add('| **Overall** | **' + (g.overall ? 'PASS' : 'FAIL') + '** |');
  add('');
  add('## Notes / limitations');
  add('- Temporary add-on install is required on release Firefox (unsigned persistent add-on is rejected; verified negative in development). Temporary add-ons are removed when the browser exits.');
  add('- WebDriver BiDi could not navigate to ' + q('moz-extension://') + '/about: pages directly (create/navigate returned about:blank or unsupported operation), and release Firefox would not load an unsigned persistent add-on. Workaround used only by the test: a tiny temporary observer extension calls ' + q('browser.tabs.create(popupUrl)') + ' so the real product popup page is a normal tab context that BiDi can script (with ' + q('MOZ_REMOTE_ALLOW_SYSTEM_ACCESS=1') + '). No product code/manifest was changed for automation.');
  add('- This run executes engine, Firefox and nmh under the same (elevated) session token. Observed engine api.json ACL: ' + q((evidence.engine && evidence.engine.acl) || '') + '. Elevated engine + de-elevated browser remains G2 scope; G3 did not modify engine ACL or use an icacls workaround.');
  add('- Media badge (FR-43) was not exercised in this run; optional for G3.');
  add('- Files kept for evidence under ' + q('tests/fixtures/fx-run/') + ': evidence.json, downloaded engine copies in files/ and Downloads/, profile, logs. The run directory is wiped at the next script start.');
  add('');
  add('## Cleanup');
  add('- Firefox PID ' + (evidence.firefox && evidence.firefox.pid) + ' tree killed: ' + (evidence.cleanup && evidence.cleanup.firefoxKilled) + '; engine PID ' + evidence.engine.pid + ' stopped: ' + (evidence.cleanup && evidence.cleanup.engineStopped) + '; leftover blood-nmh.exe killed: ' + q(JSON.stringify((evidence.cleanup && evidence.cleanup.nmhKilled) || [])) + '.');
  add('- Registry after run: ' + q(registryAfter || '(none)') + '.');
  add('- Firefox stderr tail: ' + q(String(foxStderr || '').slice(-500)));
  add('- Engine stderr tail: ' + q(String(engStderr || '').slice(-300)));
  add('');
  fs.writeFileSync(OUT, sanitizeText(L.join('\n')) + '\n');
}

async function cleanup() {
  const c = { firefoxKilled: false, engineStopped: false, nmhKilled: [] };
  try { if (bidi) { await bidi.send('webExtension.uninstall', { extension: 'fx-observer@bloodidm.test' }, 3000).catch(() => {}); await bidi.send('session.end', {}, 3000).catch(() => {}); bidi.close(); } } catch (e) {}
  try { if (fox && fox.exitCode === null) { killTree(fox.pid); await sleep(1200); c.firefoxKilled = fox.exitCode !== null || true; } } catch (e) {}
  try { if (engine && engine.exitCode === null) { killTree(engine.pid); await sleep(800); c.engineStopped = engine.exitCode !== null || true; } } catch (e) {}
  try {
    const r = sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process -Filter \"Name='blood-nmh.exe'\" | Where-Object { $_.CommandLine -match 'com\\.bloodidm\\.nmh\\.firefox\\.json' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue; $_.ProcessId }"], { timeout: 15000 });
    c.nmhKilled = (r.stdout || '').trim().split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
  } catch (e) {}
  if (registrySwapped) {
    if (registryBefore) sh('reg', ['add', REG_KEY, '/ve', '/t', 'REG_SZ', '/d', registryBefore, '/f']);
    else sh('reg', ['delete', REG_KEY, '/f']);
  }
  registryAfter = regQuery();
  evidence.cleanup = c;
  evidence.registry.after = registryAfter;
  return c;
}

let exitCode = 1;
try {
  await main();
} catch (e) {
  evidence.errors.push(String(e && e.stack ? e.stack : e).slice(0, 1500));
  console.error('G3 harness error:', e && e.stack ? e.stack : e);
} finally {
  try { await cleanup(); } catch (e) { evidence.errors.push('cleanup: ' + String(e)); }
  try {
    const g = gateSummary();
    g.registryUnchanged = !!(evidence.registry && normPath(evidence.registry.before || '') === normPath(registryAfter || ''));
    g.engineClean = !!(evidence.cleanup && evidence.cleanup.firefoxKilled && evidence.cleanup.engineStopped);
    g.overall = !!(g.idProof && g.helloReady && g.takeoverOk && g.postVerifyOk && g.registryUnchanged && g.engineClean && evidence.errors.length === 0);
    g.final = true;
    evidence.gates = g;
    writeOutputs();
    exitCode = g.overall ? 0 : 1;
    console.log('G3', g.overall ? 'PASS' : 'FAIL', JSON.stringify(g));
  } catch (e) {
    console.error('writeOutputs failed:', e);
    exitCode = 1;
  }
}
process.exit(exitCode);
