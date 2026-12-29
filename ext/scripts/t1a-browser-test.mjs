// T1a/T1b real-browser evidence (Chrome + live engine + real NMH). Scoped harness.
// Usage: node ext/scripts/t1a-browser-test.mjs
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = path.join(ROOT, 'build', 'BloodIDM.exe');
const CHROME = process.env.BROWSER_EXE || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const RUN = path.join(ROOT, 'ext', 'fixtures', 't1-browser');
const CHROME_TASK = 'BloodIdmT1Browser';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const PROGRESS = path.join(ROOT, 'ext', 'fixtures', 't1-browser-progress.log');
try { fs.rmSync(PROGRESS, { force: true }); } catch {}
function log(...args) { const line = nowIso() + ' ' + args.map((a) => typeof a === 'string' ? a : JSON.stringify(a)).join(' '); console.log(line); try { fs.appendFileSync(PROGRESS, line + '\n'); } catch {} }
const sh = (cmd, args) => spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
const sha256File = (p) => crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
const nowIso = () => new Date().toISOString();

function cdpConnect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let next = 1; const pending = new Map();
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } };
    ws.onerror = () => reject(new Error('ws error ' + wsUrl));
    ws.onopen = () => resolve({
      send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); },
      close() { try { ws.close(); } catch {} },
    });
  });
}
async function evalIn(S, expr) {
  const r = await S.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.result && r.result.exceptionDetails) throw new Error('eval exception: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 500));
  return r.result && r.result.result ? r.result.result.value : undefined;
}
function refGet(url, redirects = 0) {
  return new Promise((resolve) => {
    let u; try { u = new URL(url); } catch { resolve({ error: 'bad url' }); return; }
    const mod = u.protocol === 'https:' ? https : http;
    const req = mod.request(u, { method: 'GET', headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Encoding': 'identity', Accept: '*/*' } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 8) { res.resume(); resolve(refGet(new URL(res.headers.location, url).href, redirects + 1)); return; }
      const hash = crypto.createHash('sha256'); let bytes = 0;
      res.on('data', (d) => { bytes += d.length; hash.update(d); });
      res.on('end', () => resolve({ status: res.statusCode, bytes, sha256: hash.digest('hex') }));
      res.on('error', (e) => resolve({ error: String(e.message) }));
    });
    req.setTimeout(30000, () => req.destroy(new Error('timeout')));
    req.on('error', (e) => resolve({ error: String(e.message) }));
    req.end();
  });
}
function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function sanitize(s) { return String(s).replaceAll(ROOT, '.').replaceAll(os.homedir(), '<home>'); }

const rows = [
  { id: '01-direct-dat-click', net: 'click', trait: 'direct file link (.dat)', url: 'https://proof.ovh.net/files/1Mb.dat' },
  { id: '02-zip-click', net: 'click', trait: 'direct ZIP link (GitHub release)', url: 'https://github.com/cli/cli/releases/download/v2.62.0/gh_2.62.0_windows_amd64.zip' },
  { id: '03-github-redirect-exe', net: 'click', trait: 'redirect chain + exe', url: 'https://github.com/jqlang/jq/releases/download/jq-1.7.1/jq-windows-amd64.exe' },
  { id: '04-mp4-click', net: 'click', trait: 'direct mp4', url: 'https://www.w3schools.com/html/mov_bbb.mp4' },
  { id: '05-mp3-click', net: 'click', trait: 'direct mp3', url: 'https://www.w3schools.com/html/horse.mp3' },
  { id: '06-pdf-click', net: 'click', trait: 'direct pdf', url: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf' },
  { id: '07-noext-disposition', net: 'browser', trait: 'Content-Disposition, no extension (browser event + finalUrl)', url: 'https://httpbingo.org/response-headers?Content-Disposition=attachment%3B%20filename%3D%22bingo.txt%22&Content-Type=text%2Fplain' },
  { id: '08-noext-cloudflare', net: 'browser', trait: 'query-only URL, no extension', url: 'https://speed.cloudflare.com/__down?bytes=1000000' },
  { id: '09-cookie-referer-echo', net: 'click', trait: 'cookie + Referer forwarded to engine (echoed by endpoint)', url: 'https://httpbingo.org/headers', cookiePage: 'https://httpbingo.org/cookies/set?token=t1proof', downloadAttr: 'headers.json', verifyHeaders: true },
];

const evidence = { startedAt: nowIso(), browserExe: CHROME, command: 'node ext/scripts/t1a-browser-test.mjs', rows: [], toggleOff: null, siteExclusion: null, menu: null, files: {} };
let engine = null, B = null, S = null, P = null, desc = null, port = 0;
const cleanup = () => {
  try { sh('schtasks', ['/Delete', '/TN', CHROME_TASK, '/F']); } catch {}
  try { sh('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -and $_.CommandLine -match 't1-browser') -or ($_.Name -eq 'blood-nmh.exe' -and $_.CommandLine -match 'caggjiglglibaojhnehgfphmopcmapab') } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"]); } catch {}
  try { if (engine) engine.kill(); } catch {}
  try { if (B) B.close(); } catch {}
  try { if (S) S.close(); } catch {}
  try { if (P) P.close(); } catch {}
};
async function rpc(method, params) {
  try {
    const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', { method: 'POST', headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }) });
    return await r.json();
  } catch { return null; }
}
async function jobList() {
  const r = await rpc('job.list', {});
  return r && r.result && Array.isArray(r.result.jobs) ? r.result.jobs : [];
}
async function waitForNewJob(known, url, timeoutMs = 30000) {
  const deadline = Date.now() + timeoutMs;
  let job = null;
  while (Date.now() < deadline) {
    await sleep(150);
    const jobs = await jobList();
    if (!job) job = jobs.find((j) => !known.has(j.id) && j.url === url) || jobs.find((j) => !known.has(j.id));
    if (job) {
      const cur = jobs.find((j) => j.id === job.id);
      if (cur) job = cur;
      if (job && ['complete', 'error', 'cancelled'].includes(job.state)) return job;
    }
  }
  return job;
}
async function setSettings(s) {
  await evalIn(S, 'chrome.storage.local.set({ bloodSettings: ' + JSON.stringify(s) + ' }).then(() => true)');
  await sleep(120);
}
async function armDownloads() {
  await evalIn(S, "(() => { if (!globalThis.__t1Armed) { globalThis.__t1Armed = true; chrome.downloads.onCreated.addListener((d) => globalThis.__t1.events.push({ kind: 'created', id: d.id, url: d.url })); chrome.downloads.onChanged.addListener((d) => { const delta = {}; for (const k of Object.keys(d)) { if (k === 'id') continue; const v = d[k]; delta[k] = v && typeof v === 'object' && 'current' in v ? v.current : v; } globalThis.__t1.events.push({ kind: 'changed', id: d.id, delta }); }); } globalThis.__t1 = { events: [] }; return true; })()");
}
async function downloadEvents() { return JSON.parse(await evalIn(S, 'JSON.stringify(globalThis.__t1 ? globalThis.__t1.events : [])') || '[]'); }
async function findFileAfter(t0, ref) {
  const files = walk(RUN).filter((p) => !p.includes('LocalAppData') && !p.includes('profile') && !p.includes('BrowserDL'));
  for (const p of files) {
    try {
      const st = fs.statSync(p);
      if (st.mtimeMs < t0 - 2000) continue;
      if (ref && st.size !== ref.bytes) continue;
      const h = sha256File(p);
      if (!ref || h === ref.sha256) return { path: path.relative(ROOT, p), bytes: st.size, sha256: h };
    } catch {}
  }
  return null;
}
function findAnyFileAfter(t0) {
  const files = walk(RUN).filter((p) => !p.includes('LocalAppData') && !p.includes('profile') && !p.includes('BrowserDL'));
  let best = null;
  for (const p of files) {
    try {
      const st = fs.statSync(p);
      if (st.mtimeMs < t0 - 2000) continue;
      if (!best || st.mtimeMs > best.mtimeMs) best = { path: p, bytes: st.size, mtimeMs: st.mtimeMs };
    } catch {}
  }
  if (!best) return null;
  return { path: path.relative(ROOT, best.path), bytes: best.bytes, sha256: sha256File(best.path) };
}
async function runRow(row) {
  const rec = { id: row.id, trait: row.trait, net: row.net, url: row.url, pass: false, errors: [] };
  const t0 = Date.now();
  log('BEGIN', row.id, row.net, row.url);
  const known = new Set((await jobList()).map((j) => j.id));
  await armDownloads();
  if (row.cookiePage) {
    await P.send('Page.navigate', { url: row.cookiePage });
    await sleep(1500);
  }
  if (row.net === 'click') {
    // Load the host page, then inject an anchor and left-click it (content-script net).
    await P.send('Page.navigate', { url: 'https://example.com/' });
    await sleep(1200);
    const attrJs = row.downloadAttr ? "a.setAttribute('download', " + JSON.stringify(row.downloadAttr) + ");" : "a.removeAttribute('download');";
    const clicked = await evalIn(P, "(() => { let a = document.getElementById('t1dl'); if (!a) { a = document.createElement('a'); a.id = 't1dl'; a.textContent = 'download'; document.body.appendChild(a); } a.href = " + JSON.stringify(row.url) + "; " + attrJs + " a.click(); return true; })()");
    rec.clickPrevented = clicked;
  } else {
    await evalIn(S, 'chrome.downloads.download({ url: ' + JSON.stringify(row.url) + ', saveAs: false }).then((id) => id)');
  }
  const ref = await refGet(row.url);
  log('REF', row.id, ref.status || ref.error, ref.bytes, (ref.sha256 || '').slice(0, 12));
  rec.reference = ref;
  const job = await waitForNewJob(known, row.url);
  log('JOB', row.id, job ? job.state + ' ' + job.id : 'none');
  const ev = await downloadEvents();
  rec.browserEvents = ev.map((e) => e.kind === 'created' ? { kind: 'created', url: e.url } : { kind: 'changed', delta: e.delta });
  const cancelled = ev.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'interrupted' && e.delta.error === 'USER_CANCELED');
  let file = job && job.state === 'complete' ? await findFileAfter(t0, ref) : null;
  rec.engine = job ? { id: job.id, state: job.state, bytesDone: job.bytesDone, error: job.error || null } : null;
  rec.browserCancelled = cancelled;
  if (row.verifyHeaders) {
    const any = findAnyFileAfter(t0);
    let text = '';
    try { text = any ? fs.readFileSync(path.join(ROOT, any.path), 'utf8') : ''; } catch {}
    rec.headersEcho = { file: any ? any.path : null, hasCookie: text.includes('token=t1proof'), hasReferer: text.includes('https://example.com/') };
    file = any;
  }
  rec.file = file;
  rec.pass = row.verifyHeaders
    ? !!(job && job.state === 'complete' && rec.headersEcho && rec.headersEcho.hasCookie && rec.headersEcho.hasReferer)
    : !!(job && job.state === 'complete' && file && ref && file.sha256 === ref.sha256 && file.bytes === ref.bytes && (cancelled || row.net === 'click'));
  if (!rec.pass) rec.errors.push(JSON.stringify({ engine: rec.engine, file, ref, cancelled, headersEcho: rec.headersEcho || null }));
  log('ROW', row.id, rec.pass ? 'PASS' : 'FAIL', rec.engine, file ? 'shaMatch=' + (file.sha256 === ref.sha256) : 'no-file');
  return rec;
}

fs.rmSync(RUN, { recursive: true, force: true, maxRetries: 5, retryDelay: 300 });
fs.mkdirSync(path.join(RUN, 'LocalAppData'), { recursive: true });
fs.mkdirSync(path.join(RUN, 'profile'), { recursive: true });
fs.mkdirSync(path.join(RUN, 'BrowserDL'), { recursive: true });
const isoDir = path.join(RUN, 'LocalAppData');
const isoEnv = { ...process.env, LOCALAPPDATA: isoDir, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') };
fs.mkdirSync(path.join(RUN, 'Temp'), { recursive: true });
fs.mkdirSync(path.join(RUN, 'Downloads'), { recursive: true });
const manifest = JSON.parse(fs.readFileSync(path.join(EXT, 'manifest.json'), 'utf8'));
const derivedId = (() => { const h = crypto.createHash('sha256').update(Buffer.from(manifest.key, 'base64')).digest(); let id = ''; for (let i = 0; i < 16; i += 1) id += String.fromCharCode(97 + ((h[i] >> 4) & 15)) + String.fromCharCode(97 + (h[i] & 15)); return id; })();
engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env: isoEnv, stdio: ['ignore', 'pipe', 'pipe'] });
const descPath = path.join(isoDir, 'BloodIDM', 'api.json');
for (let i = 0; i < 200 && !fs.existsSync(descPath); i += 1) await sleep(100);
if (!fs.existsSync(descPath)) throw new Error('engine descriptor not written');
desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
const prof = path.join(RUN, 'profile');
const launcher = path.join(os.tmpdir(), 'bloodidm-t1-browser.cmd');
const args = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--enable-unsafe-extension-debugging', 'about:blank'];
const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoDir + '"', '"' + CHROME + '" ' + args.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
try {
  const c = sh('schtasks', ['/Create', '/TN', CHROME_TASK, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F']);
  if (c.status !== 0) throw new Error('schtasks create: ' + c.stdout + c.stderr);
  const rr = sh('schtasks', ['/Run', '/TN', CHROME_TASK]);
  if (rr.status !== 0) throw new Error('schtasks run: ' + rr.stdout + rr.stderr);
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i += 1) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('DevToolsActivePort not written');
  port = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + port + '/json/version')).json();
  evidence.chromeVersion = ver.Browser;
  B = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  evidence.extensionId = loaded.result && loaded.result.id;
  if (evidence.extensionId !== derivedId) throw new Error('extension id mismatch ' + JSON.stringify(loaded.result));
  await sleep(1500);
  const list = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const swT = list.find((t) => t.type === 'service_worker' && t.url.includes(derivedId) && t.url.endsWith('/background.js'));
  if (!swT) throw new Error('extension service worker not found');
  S = await cdpConnect(swT.webSocketDebuggerUrl);
  evidence.serviceWorker = { url: swT.url, listeners: JSON.parse(await evalIn(S, "JSON.stringify({ onDeterminingFilename: chrome.downloads.onDeterminingFilename.hasListeners(), onCreated: chrome.downloads.onCreated.hasListeners(), onSendHeaders: chrome.webRequest.onSendHeaders.hasListeners(), onBeforeRedirect: chrome.webRequest.onBeforeRedirect.hasListeners(), menusClicked: chrome.contextMenus.onClicked.hasListeners() })")) };
  // Menu existence check: update() resolves only when the menu id exists.
  evidence.menu = JSON.parse(await evalIn(S, "(async () => { const out = {}; for (const id of ['blood-download', 'blood-all-links']) { try { await chrome.contextMenus.update(id, { enabled: true }); out[id] = 'present-enabled'; } catch (e) { out[id] = 'error: ' + e.message; } } return JSON.stringify(out); })()"));
  // Open host page target for content-script click tests.
  const pg = await B.send('Target.createTarget', { url: 'https://example.com/' });
  await sleep(1200);
  const list2 = await (await fetch('http://127.0.0.1:' + port + '/json/list')).json();
  const pgT = list2.find((t) => t.type === 'page' && t.url === 'https://example.com/') || list2.find((t) => t.id === (pg.result && pg.result.targetId));
  P = await cdpConnect(pgT.webSocketDebuggerUrl);
  const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7).split(',').filter(Boolean);
  for (const row of rows) { if (only && !only.includes(row.id) && !only.includes(row.id.split('-')[0])) continue; evidence.rows.push(await runRow(row)); }

  // CDP download-behavior override is set only after extension-event rows: it makes headless Chrome bypass extension download decisions (observed).
  await B.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.join(RUN, 'BrowserDL') });
  // Toggle OFF: browser download proceeds normally, engine gets no new job.
  await setSettings({ enabled: false, excludedSites: [] });
  await armDownloads();
  const knownOff = new Set((await jobList()).map((j) => j.id));
  await evalIn(S, "chrome.downloads.download({ url: 'https://proof.ovh.net/files/1Mb.dat', saveAs: false }).then((id) => id)");
  const offRef = await refGet('https://proof.ovh.net/files/1Mb.dat');
  await sleep(4000);
  const offJobs = (await jobList()).filter((j) => !knownOff.has(j.id));
  const offEv = await downloadEvents();
  const offFile = walk(path.join(RUN, 'BrowserDL')).map((p) => ({ name: path.basename(p), bytes: fs.statSync(p).size, sha256: sha256File(p) })).find((f) => f.sha256 === offRef.sha256) || null;
  evidence.toggleOff = {
    engineJobsCreated: offJobs.length,
    browserStates: offEv.filter((e) => e.kind === 'changed' && e.delta && e.delta.state).map((e) => e.delta.state),
    browserFile: offFile,
    pass: offJobs.length === 0 && offEv.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'complete') && !!offFile,
  };
  log('TOGGLE-OFF', evidence.toggleOff.pass ? 'PASS' : 'FAIL', evidence.toggleOff);

  // Site exclusion: proof.ovh.net excluded -> browser handles, no engine job.
  await setSettings({ enabled: true, excludedSites: ['proof.ovh.net'] });
  await armDownloads();
  const knownEx = new Set((await jobList()).map((j) => j.id));
  await P.send('Page.navigate', { url: 'https://example.com/' });
  await sleep(1200);
  await evalIn(P, "(async () => { let a = document.getElementById('t1dl'); if (!a) { a = document.createElement('a'); a.id = 't1dl'; a.textContent = 'download'; document.body.appendChild(a); } a.href = 'https://proof.ovh.net/files/1Mb.dat'; a.removeAttribute('download'); a.click(); return true; })()");
  await sleep(4000);
  const exJobs = (await jobList()).filter((j) => !knownEx.has(j.id));
  const exEv = await downloadEvents();
  evidence.siteExclusion = {
    engineJobsCreated: exJobs.length,
    browserStates: exEv.filter((e) => e.kind === 'changed' && e.delta && e.delta.state).map((e) => e.delta.state),
    pass: exJobs.length === 0 && exEv.some((e) => e.kind === 'changed' && e.delta && e.delta.state === 'complete'),
  };
  log('SITE-EXCLUSION', evidence.siteExclusion.pass ? 'PASS' : 'FAIL', evidence.siteExclusion);

  // Toggle back ON (leave browser in default state).
  await setSettings({ enabled: true, excludedSites: [] });
  log('SUMMARY-READY');
  const summary = { rows: evidence.rows.length, pass: evidence.rows.filter((r) => r.pass).length, toggleOff: evidence.toggleOff.pass, siteExclusion: evidence.siteExclusion.pass, menu: evidence.menu, listeners: evidence.serviceWorker.listeners };
  evidence.summary = summary;
  evidence.finishedAt = nowIso();
  fs.mkdirSync(path.join(ROOT, 'ext', 'fixtures'), { recursive: true });
  fs.writeFileSync(path.join(RUN, '..', 't1-browser-results.json'), JSON.stringify(evidence, null, 2));
  log('SUMMARY', summary);
  if (summary.pass !== summary.rows || !summary.toggleOff || !summary.siteExclusion) process.exitCode = 1;
} finally {
  cleanup();
  fs.rmSync(launcher, { force: true });
}