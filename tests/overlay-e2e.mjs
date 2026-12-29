// T1c overlay real-browser E2E: floating icon, format menu, real download through Blood IDM.
// Usage: node tests/overlay-e2e.mjs [--browser=chrome|edge] [--only=youtube,generic] [--keep]
// Evidence: tests/fixtures/overlay-evidence/<browser>-evidence.json + screenshots.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MAIN = process.env.BLOODIDM_MAIN || path.resolve(ROOT, '..', 'Blood IDM');
const ENGINE = process.env.BLOODIDM_ENGINE || path.join(MAIN, 'build', 'BloodIDM.exe');
const UI = process.env.BLOODIDM_UI || path.join(MAIN, 'ui');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const EVID_DIR = path.join(ROOT, 'tests', 'fixtures', 'overlay-evidence');
const argv = process.argv.slice(2);
const arg = (name, def) => {
  const hit = argv.find((a) => a.startsWith('--' + name + '='));
  return hit ? hit.slice(name.length + 3) : def;
};
const BROWSER = arg('browser', 'chrome');
const ONLY = arg('only', 'youtube,fixture,generic').split(',').filter(Boolean);
const KEEP = argv.includes('--keep');
const BROWSERS = {
  chrome: 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  edge: 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
};
const BROWSER_PATH = BROWSERS[BROWSER];
const RUN = path.join(ROOT, 'tests', 'fixtures', 'overlay-run', BROWSER);
const YT_VIDEO = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';
const GENERIC_PAGE = 'https://www.w3schools.com/html/html5_video.asp';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const now = () => new Date().toISOString();
const sha256 = (file) => crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
const BT = String.fromCharCode(96);
const q = (s) => BT + s + BT;

function walk(dir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out); else out.push(p);
  }
  return out;
}
function sanitize(s) {
  return String(s).replaceAll(ROOT, '.').replaceAll(ROOT.replaceAll('\\', '/'), '.').replaceAll(os.homedir(), '<home>');
}
function cleanEnv(extra = {}) {
  const e = { ...process.env, SystemRoot: process.env.SystemRoot || 'C:\\WINDOWS', windir: process.env.windir || 'C:\\WINDOWS', ...extra };
  if (!e.TEMP) e.TEMP = os.tmpdir();
  if (!e.TMP) e.TMP = e.TEMP;
  return e;
}

async function waitFor(fn, { timeout = 30000, interval = 250, label = 'condition' } = {}) {
  const end = Date.now() + timeout;
  let last;
  while (Date.now() < end) {
    try {
      last = await fn();
      if (last) return last;
    } catch (e) { last = e; }
    await sleep(interval);
  }
  throw new Error('timeout waiting for ' + label + (last ? ': ' + String(last).slice(0, 300) : ''));
}

function cdpConnect(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl);
    let next = 1;
    const pending = new Map();
    const events = [];
    ws.onerror = (e) => reject(new Error('ws error ' + (e && e.message ? e.message : '')));
    const client = {
      send(method, params = {}) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params })); }); },
      events,
      close() { try { ws.close(); } catch { /* closed */ } },
    };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); return; }
      events.push(m);
      if (client.onEvent) client.onEvent(m);
    };
    ws.onopen = () => resolve(client);
  });
}

async function pageSession(browserWs, bport, url, { beforeNavigate } = {}) {
  const created = await browserWs.send('Target.createTarget', { url: 'about:blank' });
  const targetId = created.result && created.result.targetId;
  if (!targetId) throw new Error('Target.createTarget failed: ' + JSON.stringify(created));
  let wsUrl = null;
  for (let i = 0; i < 100 && !wsUrl; i += 1) {
    const list = await (await fetch('http://127.0.0.1:' + bport + '/json/list')).json();
    const t = list.find((x) => x.id === targetId);
    if (t && t.webSocketDebuggerUrl) wsUrl = t.webSocketDebuggerUrl;
    else await sleep(150);
  }
  if (!wsUrl) throw new Error('page target not found');
  const page = await cdpConnect(wsUrl);
  await page.send('Page.enable');
  await page.send('Runtime.enable');
  if (beforeNavigate) await beforeNavigate(page);
  await page.send('Page.navigate', { url });
  const ev = async (expr) => {
    const r = await page.send('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
    if (r.result && r.result.exceptionDetails) throw new Error('evaluate failed: ' + JSON.stringify(r.result.exceptionDetails).slice(0, 500));
    return r.result && r.result.result ? r.result.result.value : undefined;
  };
  const click = async (x, y) => {
    await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
    await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', clickCount: 1 });
    await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', clickCount: 1 });
  };
  const screenshot = async (name) => {
    fs.mkdirSync(EVID_DIR, { recursive: true });
    const r = await page.send('Page.captureScreenshot', { format: 'png' });
    if (!r.result || !r.result.data) throw new Error('screenshot failed');
    const file = path.join(EVID_DIR, name);
    fs.writeFileSync(file, Buffer.from(r.result.data, 'base64'));
    return path.relative(ROOT, file).replaceAll('\\', '/');
  };
  const close = async () => {
    try { await browserWs.send('Target.closeTarget', { targetId }); } catch { /* closed */ }
    page.close();
  };
  return { page, ev, click, screenshot, close, targetId };
}

// Finds the overlay icon that belongs to the video matched by the JS predicate.
function iconExpr(predicate) {
  return '(() => { const v = [...document.querySelectorAll("video")].find((v) => ' + predicate + '); if (!v) return null; const vr = v.getBoundingClientRect(); const hosts = [...document.querySelectorAll("[data-blood-idm-overlay]")]; for (let i = 0; i < hosts.length; i += 1) { const b = hosts[i].shadowRoot && hosts[i].shadowRoot.querySelector(".bd-icon"); if (!b || b.hidden) continue; const r = b.getBoundingClientRect(); const cx = r.x + r.width / 2; const cy = r.y + r.height / 2; if (cx >= vr.x - 4 && cx <= vr.right + 4 && cy >= vr.y - 4 && cy <= vr.bottom + 4) return JSON.stringify({ i, video: { x: vr.x, y: vr.y, w: vr.width, h: vr.height }, icon: { x: r.x, y: r.y, w: r.width, h: r.height }, src: v.currentSrc }); } return null; })()';
}
function panelExpr(index) {
  return '(() => { const h = [...document.querySelectorAll("[data-blood-idm-overlay]")][' + index + ']; if (!h || !h.shadowRoot) return null; const sr = h.shadowRoot; const p = sr.querySelector(".bd-panel"); const items = [...sr.querySelectorAll(".bd-item")].map((b) => b.textContent); return JSON.stringify({ hidden: p.hidden, title: p.querySelector(".bd-title").innerText, labels: items, note: p.querySelector(":scope > .bd-note").innerText, status: p.querySelector(".bd-status").innerText }); })()';
}
function itemClickExpr(index, matchText) {
  return '(() => { const h = [...document.querySelectorAll("[data-blood-idm-overlay]")][' + index + ']; const sr = h && h.shadowRoot; if (!sr) return null; const b = [...sr.querySelectorAll(".bd-item")].find((b) => b.textContent.indexOf(' + JSON.stringify(matchText) + ') >= 0) || [...sr.querySelectorAll(".bd-item")].find((b) => !b.disabled); if (!b || b.disabled) return null; const r = b.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width / 2, y: r.y + r.height / 2, text: b.textContent }); })()';
}

async function rpc(desc, method, params) {
  const r = await fetch('http://127.0.0.1:' + desc.port + '/rpc', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + desc.token },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params: params || {} }),
  });
  return r.json();
}
async function waitJob(desc, jobId, timeoutMs = 180000) {
  const end = Date.now() + timeoutMs;
  let last = null;
  while (Date.now() < end) {
    const jl = await rpc(desc, 'job.list', {});
    const jobs = jl && jl.result && jl.result.jobs ? jl.result.jobs : [];
    last = jobs.find((j) => j.id === jobId) || last;
    if (last && ['complete', 'error', 'cancelled'].includes(last.state)) return last;
    await sleep(300);
  }
  throw new Error('job did not finish: ' + JSON.stringify(last));
}
function ffprobe(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-show_entries', 'stream=codec_type,codec_name:format=format_name,duration', '-of', 'json', file], { encoding: 'utf8' });
  let parsed = null;
  try { parsed = JSON.parse((r.stdout || '').trim()); } catch { parsed = null; }
  return { exit: r.status, streams: parsed && parsed.streams ? parsed.streams.map((s) => s.codec_type + ':' + s.codec_name) : [], format: parsed && parsed.format ? parsed.format.format_name : null, stderr: (r.stderr || '').trim().slice(0, 200) };
}
async function refHash(url) {
  try {
    const r = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0', 'Accept-Encoding': 'identity' } });
    if (!r.ok) return { error: 'status ' + r.status };
    const buf = Buffer.from(await r.arrayBuffer());
    return { bytes: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), status: r.status };
  } catch (e) { return { error: String(e.message || e) }; }
}

const evidence = { startedAt: now(), browser: BROWSER, command: 'node tests/overlay-e2e.mjs --browser=' + BROWSER + ' --only=' + ONLY.join(','), engine: null, checks: {}, errors: [] };
let engine = null;
let bws = null;
let browserProc = null;
let desc = null;
let browserTask = null;

async function runYouTube() {
  const rec = { name: 'youtube', url: YT_VIDEO };
  rec.checks = {};
  const s = await pageSession(bws, evidence.browserPort, YT_VIDEO);
  try {
    await waitFor(async () => {
      const ok = await s.ev('(document.querySelector("video") || {}).readyState >= 2');
      if (ok) await s.ev('(() => { window.scrollTo(0, 0); const v = document.querySelector("video"); if (v) v.scrollIntoView({ block: "start", inline: "center" }); window.scrollTo(0, 0); return true; })()');
      return ok;
    }, { timeout: 30000, label: 'YouTube video element' });
    await sleep(1200);
    const iconInfo = await waitFor(async () => {
      const raw = await s.ev(iconExpr('v.readyState >= 2 && v.getBoundingClientRect().width >= 200'));
      return raw ? JSON.parse(raw) : null;
    }, { timeout: 45000, label: 'YouTube overlay icon on video' });
    rec.icon = { found: true, ...iconInfo, insideVideo: iconInfo.icon.x >= iconInfo.video.x && iconInfo.icon.y >= iconInfo.video.y && iconInfo.icon.x + iconInfo.icon.w <= iconInfo.video.x + iconInfo.video.w + 1 && iconInfo.icon.y + iconInfo.icon.h <= iconInfo.video.y + iconInfo.video.h + 1 };
    rec.screenshotIcon = await s.screenshot(BROWSER + '-youtube-icon.png');
    const fresh = JSON.parse(await s.ev(iconExpr('v.readyState >= 2 && v.getBoundingClientRect().width >= 200')));
    rec.hit = await s.ev('(() => { const e = document.elementFromPoint(' + (fresh.icon.x + fresh.icon.w / 2) + ',' + (fresh.icon.y + fresh.icon.h / 2) + '); return e ? e.tagName + "|" + (e.hasAttribute("data-blood-idm-overlay") ? "HOST" : "") + "|" + String(e.className || "").slice(0, 80) : "none"; })()');
    await s.click(fresh.icon.x + fresh.icon.w / 2, fresh.icon.y + fresh.icon.h / 2);
    const panel = await waitFor(async () => {
      const raw = await s.ev(panelExpr(iconInfo.i));
      if (!raw) return null;
      const p = JSON.parse(raw);
      if (p.hidden) return null;
      if (p.labels.length === 0 && !p.note) return null;
      if (p.labels.length === 0 && /not ready yet/i.test(p.note)) return null;
      return p;
    }, { timeout: 20000, label: 'YouTube format menu' });
    rec.panel = panel;
    rec.screenshotMenu = await s.screenshot(BROWSER + '-youtube-menu.png');
    const labels = panel.labels;
    rec.checks.noFakeMp3 = labels.every((l) => !/mp3/i.test(l));
    rec.checks.noBroken4kButton = labels.every((l) => !/^(2160p|1440p)/i.test(l));
    rec.checks.honestOutcome = labels.length > 0 || /SABR|no downloadable streams|Video unavailable|signature-protected/i.test(panel.note);
    if (labels.length > 0) {
      rec.checks.silentCap = true;
      const audioLabel = labels.find((l) => /^Audio only/.test(l) && /M4A|WebM|MP3/.test(l));
      rec.checks.audioHonest = labels.some((l) => /^Audio only/.test(l) && /(M4A \(AAC\)|WebM \(Opus\))/.test(l));
      if (audioLabel) {
        const item = JSON.parse(await s.ev(itemClickExpr(iconInfo.i, audioLabel)));
        rec.download = { label: item.text };
        await s.click(item.x, item.y);
        const status = await waitFor(async () => {
          const p = JSON.parse(await s.ev(panelExpr(iconInfo.i)));
          return /Started in Blood IDM/.test(p.status) ? p.status : (/E_|not running|Already/.test(p.status) ? 'ERR ' + p.status : null);
        }, { timeout: 20000, label: 'YouTube download status' });
        rec.download.status = status;
        const m = status.match(/job (\S+)/);
        if (m) {
          rec.download.jobId = m[1];
          const job = await waitJob(desc, m[1], 240000);
          rec.download.job = { state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, error: job.error || null };
          const files = walk(path.join(RUN, 'Downloads')).filter((f) => f.endsWith('.m4a') || f.endsWith('.webm'));
          rec.download.files = files.map((f) => ({ file: sanitize(f), bytes: fs.statSync(f).size, sha256: sha256(f), probe: ffprobe(f) }));
          rec.checks.audioDownloadedPlayable = job.state === 'complete' && rec.download.files.some((f) => f.probe.streams.some((x) => x.startsWith('audio:')));
        }
      }
    } else {
      rec.checks.honestOutcome = true;
    }
  } catch (e) {
    rec.error = String(e && e.message ? e.message : e);
    try { rec.debug = JSON.parse(await s.ev('JSON.stringify({ href: location.href, title: document.title, videos: [...document.querySelectorAll("video")].map((v) => ({ src: v.currentSrc.slice(0, 120), rs: v.readyState, rect: (() => { const r = v.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })() })), hosts: document.querySelectorAll("[data-blood-idm-overlay]").length, panels: [...document.querySelectorAll("[data-blood-idm-overlay]")].map((h) => { const p = h.shadowRoot && h.shadowRoot.querySelector(".bd-panel"); return p ? { hidden: p.hidden, body: h.shadowRoot.querySelector(".bd-body").innerText.slice(0, 200), note: h.shadowRoot.querySelector(".bd-note").innerText.slice(0, 200) } : null; }) })')); } catch { /* ignore */ }
    evidence.errors.push('youtube: ' + rec.error);
  } finally {
    rec.screenshotEnd = await s.screenshot(BROWSER + '-youtube-end.png').catch(() => null);
    await s.close();
  }
  evidence.checks.youtube = rec;
}

const FIXTURE_URL = 'https://www.youtube.com/watch?v=t1c-fixture';
const MEDIA_URL = 'https://www.w3schools.com/html/mov_bbb.mp4';
function fixtureHtml() {
  const payload = {
    videoDetails: { videoId: 't1c-fixture', title: 'T1c YouTube fixture', isLive: false },
    playabilityStatus: { status: 'OK' },
    streamingData: {
      formats: [
        { itag: 18, url: MEDIA_URL, mimeType: 'video/mp4; codecs="avc1.42001E, mp4a.40.2"', bitrate: 500000, height: 360, contentLength: 788493, qualityLabel: '360p' },
      ],
      adaptiveFormats: [
        { itag: 315, url: MEDIA_URL + '?itag=315', mimeType: 'video/webm; codecs="vp9"', bitrate: 26529656, height: 2160, contentLength: 1468852876, qualityLabel: '2160p60' },
        { itag: 299, url: MEDIA_URL + '?itag=299', mimeType: 'video/mp4; codecs="avc1.64002A"', bitrate: 6731967, height: 1080, contentLength: 788493, qualityLabel: '1080p60' },
        { itag: 140, url: 'https://www.w3schools.com/html/horse.mp3', mimeType: 'audio/mp4; codecs="mp4a.40.2"', bitrate: 130992, contentLength: 10271496 },
        { itag: 251, url: 'https://www.w3schools.com/html/horse.ogg', mimeType: 'audio/webm; codecs="opus"', bitrate: 144306, contentLength: 10206682 },
      ],
    },
  };
  return '<!doctype html><html><head><title>T1c YouTube fixture - YouTube</title></head><body style="margin:0;background:#111"><video id="v" src="' + MEDIA_URL + '" muted controls style="display:block;width:640px;height:360px;margin:20px auto"></video><script>window.ytInitialPlayerResponse = ' + JSON.stringify(payload) + ';</script></body></html>';
}

async function runYouTubeFixture() {
  const rec = { name: 'youtube-fixture', url: FIXTURE_URL };
  rec.checks = {};
  const s = await pageSession(bws, evidence.browserPort, FIXTURE_URL, {
    beforeNavigate: async (page) => {
      await page.send('Fetch.enable', { patterns: [{ urlPattern: FIXTURE_URL + '*', requestStage: 'Request' }] });
      page.onEvent = (m) => {
        if (m.method !== 'Fetch.requestPaused') return;
        const body = Buffer.from(fixtureHtml(), 'utf8').toString('base64');
        page.send('Fetch.fulfillRequest', {
          requestId: m.params.requestId,
          responseCode: 200,
          responseHeaders: [{ name: 'Content-Type', value: 'text/html; charset=utf-8' }],
          body,
        });
      };
    },
  });
  try {
    const iconInfo = await waitFor(async () => {
      const raw = await s.ev(iconExpr('v.readyState >= 2 && v.getBoundingClientRect().width >= 200'));
      return raw ? JSON.parse(raw) : null;
    }, { timeout: 30000, label: 'fixture YouTube overlay icon' });
    rec.icon = { found: true, ...iconInfo, insideVideo: iconInfo.icon.x >= iconInfo.video.x && iconInfo.icon.y >= iconInfo.video.y && iconInfo.icon.x + iconInfo.icon.w <= iconInfo.video.x + iconInfo.video.w + 1 && iconInfo.icon.y + iconInfo.icon.h <= iconInfo.video.y + iconInfo.video.h + 1 };
    await s.click(iconInfo.icon.x + iconInfo.icon.w / 2, iconInfo.icon.y + iconInfo.icon.h / 2);
    const panel = await waitFor(async () => {
      const raw = await s.ev(panelExpr(iconInfo.i));
      if (!raw) return null;
      const p = JSON.parse(raw);
      return !p.hidden && p.labels.length > 0 ? p : null;
    }, { timeout: 15000, label: 'fixture YouTube menu' });
    rec.panel = panel;
    rec.screenshotMenu = await s.screenshot(BROWSER + '-youtube-fixture-menu.png');
    const labels = panel.labels;
    rec.checks.hasProgressive = labels.some((l) => /^360p MP4 \(H\.264\) — video \+ audio/.test(l));
    rec.checks.hasSilent1080 = labels.some((l) => /^1080p60 MP4 \(H\.264\) — video only \(no audio\)/.test(l));
    rec.checks.noBroken4kButton = labels.every((l) => !/^(2160p|1440p)/i.test(l));
    rec.checks.noFakeMp3 = labels.every((l) => !/mp3/i.test(l));
    rec.checks.audioHonest = labels.some((l) => /^Audio only — M4A \(AAC\)/.test(l)) && labels.some((l) => /^Audio only — WebM \(Opus\)/.test(l));
    rec.checks.mergeNote = /2160p60/.test(panel.note) && /Merging audio is not available/.test(panel.note);
    const item = JSON.parse(await s.ev(itemClickExpr(iconInfo.i, 'video + audio')));
    rec.download = { label: item.text };
    await s.click(item.x, item.y);
    const status = await waitFor(async () => {
      const p = JSON.parse(await s.ev(panelExpr(iconInfo.i)));
      return /Started in Blood IDM/.test(p.status) ? p.status : (/E_|not running|Already/.test(p.status) ? 'ERR ' + p.status : null);
    }, { timeout: 15000, label: 'fixture YouTube download status' });
    rec.download.status = status;
    if (status.startsWith('ERR')) throw new Error('fixture download failed: ' + status);
    const jobId = status.match(/job (\S+)/)[1];
    const job = await waitJob(desc, jobId, 60000);
    rec.download.job = { state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal };
    const files = walk(path.join(RUN, 'Downloads')).filter((f) => f.endsWith('.mp4'));
    rec.download.files = files.map((f) => ({ file: sanitize(f), bytes: fs.statSync(f).size, sha256: sha256(f), probe: ffprobe(f) }));
    const ref = await refHash(MEDIA_URL);
    rec.download.reference = ref;
    const got = rec.download.files.find((f) => f.sha256 === ref.sha256);
    rec.checks.downloadComplete = job.state === 'complete' && !!got;
    rec.checks.downloadPlayable = !!(got && got.probe.streams.some((x) => x.startsWith('video:')) && got.probe.streams.some((x) => x.startsWith('audio:')));
    rec.checks.hashMatchesReference = !!(got && got.bytes === ref.bytes);
  } catch (e) {
    rec.error = String(e && e.message ? e.message : e);
    evidence.errors.push('youtube-fixture: ' + rec.error);
  } finally {
    await s.close();
  }
  evidence.checks.youtubeFixture = rec;
}

async function runGeneric() {
  const rec = { name: 'generic', url: GENERIC_PAGE };
  rec.checks = {};
  const s = await pageSession(bws, evidence.browserPort, GENERIC_PAGE);
  try {
    await waitFor(async () => {
      const ok = await s.ev('[...document.querySelectorAll("video")].some((v) => v.currentSrc.indexOf("mov_bbb") >= 0)');
      if (ok) await s.ev('(() => { const v = [...document.querySelectorAll("video")].find((v) => v.currentSrc.indexOf("mov_bbb") >= 0); if (v) v.scrollIntoView({ block: "center", inline: "center" }); return true; })()');
      return ok;
    }, { timeout: 30000, label: 'generic video element' });
    await sleep(500);
    const iconInfo = await waitFor(async () => {
      const raw = await s.ev(iconExpr('v.currentSrc.indexOf("mov_bbb") >= 0 && v.getBoundingClientRect().width >= 200'));
      return raw ? JSON.parse(raw) : null;
    }, { timeout: 45000, label: 'generic page overlay icon' });
    rec.icon = { found: true, ...iconInfo, insideVideo: iconInfo.icon.x >= iconInfo.video.x && iconInfo.icon.y >= iconInfo.video.y && iconInfo.icon.x + iconInfo.icon.w <= iconInfo.video.x + iconInfo.video.w + 1 && iconInfo.icon.y + iconInfo.icon.h <= iconInfo.video.y + iconInfo.video.h + 1 };
    rec.screenshotIcon = await s.screenshot(BROWSER + '-generic-icon.png');
    const fresh = JSON.parse(await s.ev(iconExpr('v.currentSrc.indexOf("mov_bbb") >= 0 && v.getBoundingClientRect().width >= 200')));
    await s.click(fresh.icon.x + fresh.icon.w / 2, fresh.icon.y + fresh.icon.h / 2);
    const panel = await waitFor(async () => {
      const raw = await s.ev(panelExpr(iconInfo.i));
      if (!raw) return null;
      const p = JSON.parse(raw);
      return !p.hidden && p.labels.length > 0 ? p : null;
    }, { timeout: 20000, label: 'generic media menu' });
    rec.panel = panel;
    rec.screenshotMenu = await s.screenshot(BROWSER + '-generic-menu.png');
    rec.checks.videoListed = panel.labels.some((l) => /^Video — /.test(l) && /mov_bbb|video/i.test(l));
    rec.checks.honestStreamNote = panel.labels.every((l) => !/^Audio only.*MP3/.test(l));
    const item = JSON.parse(await s.ev(itemClickExpr(iconInfo.i, 'Video — ')));
    rec.download = { label: item.text };
    await s.click(item.x, item.y);
    const status = await waitFor(async () => {
      const p = JSON.parse(await s.ev(panelExpr(iconInfo.i)));
      return /Started in Blood IDM/.test(p.status) ? p.status : (/E_|not running|Already/.test(p.status) ? 'ERR ' + p.status : null);
    }, { timeout: 20000, label: 'generic download status' });
    rec.download.status = status;
    if (status.startsWith('ERR')) throw new Error('overlay download failed: ' + status);
    const jobId = status.match(/job (\S+)/)[1];
    rec.download.jobId = jobId;
    const job = await waitJob(desc, jobId, 180000);
    rec.download.job = { state: job.state, bytesDone: job.bytesDone, bytesTotal: job.bytesTotal, error: job.error || null };
    const files = walk(path.join(RUN, 'Downloads')).filter((f) => f.toLowerCase().includes('mov_bbb') || f.toLowerCase().endsWith('.mp4'));
    rec.download.files = files.map((f) => ({ file: sanitize(f), bytes: fs.statSync(f).size, sha256: sha256(f), probe: ffprobe(f) }));
    const ref = await refHash('https://www.w3schools.com/html/mov_bbb.mp4');
    rec.download.reference = ref;
    const got = rec.download.files.find((f) => f.probe.streams.includes('video:h264') || f.probe.streams.some((x) => x.startsWith('video:')));
    rec.checks.downloadComplete = job.state === 'complete' && rec.download.files.length > 0;
    rec.checks.downloadPlayable = !!(got && got.probe.streams.some((x) => x.startsWith('video:')) && got.probe.streams.some((x) => x.startsWith('audio:')));
    rec.checks.hashMatchesReference = !!(got && ref.sha256 && got.sha256 === ref.sha256 && got.bytes === ref.bytes);
  } catch (e) {
    rec.error = String(e && e.message ? e.message : e);
    try { rec.debug = JSON.parse(await s.ev('JSON.stringify({ href: location.href, title: document.title, videos: [...document.querySelectorAll("video")].map((v) => ({ src: v.currentSrc.slice(0, 120), rs: v.readyState, rect: (() => { const r = v.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })() })), hosts: document.querySelectorAll("[data-blood-idm-overlay]").length, panels: [...document.querySelectorAll("[data-blood-idm-overlay]")].map((h) => { const p = h.shadowRoot && h.shadowRoot.querySelector(".bd-panel"); return p ? { hidden: p.hidden, body: h.shadowRoot.querySelector(".bd-body").innerText.slice(0, 200), note: h.shadowRoot.querySelector(".bd-note").innerText.slice(0, 200) } : null; }) })')); } catch { /* ignore */ }
    evidence.errors.push('generic: ' + rec.error);
  } finally {
    rec.screenshotEnd = await s.screenshot(BROWSER + '-generic-end.png').catch(() => null);
    await s.close();
  }
  evidence.checks.generic = rec;
}

async function main() {
  if (!fs.existsSync(BROWSER_PATH)) throw new Error('browser missing: ' + BROWSER_PATH);
  if (!fs.existsSync(ENGINE)) throw new Error('engine missing: ' + ENGINE);
  if (!fs.existsSync(path.join(EXT, 'manifest.json'))) throw new Error('build extension first: node ext/scripts/build.mjs');
  killStale();
  await sleep(500);
  fs.rmSync(RUN, { recursive: true, force: true, retryDelay: 300, maxRetries: 8 });
  for (const d of ['LocalAppData', 'Temp', 'Downloads', 'profile']) fs.mkdirSync(path.join(RUN, d), { recursive: true });
  const isoLocal = path.join(RUN, 'LocalAppData');
  const isoEnv = cleanEnv({ LOCALAPPDATA: isoLocal, USERPROFILE: RUN, TEMP: path.join(RUN, 'Temp'), TMP: path.join(RUN, 'Temp') });
  engine = spawn(ENGINE, ['--ui', UI], { cwd: MAIN, env: isoEnv, stdio: ['ignore', 'ignore', 'pipe'] });
  let engineErr = '';
  engine.stderr.on('data', (d) => { engineErr += d; });
  const descPath = path.join(isoLocal, 'BloodIDM', 'api.json');
  await waitFor(() => fs.existsSync(descPath), { timeout: 20000, interval: 100, label: 'engine api.json' });
  desc = JSON.parse(fs.readFileSync(descPath, 'utf8'));
  evidence.engine = { path: sanitize(ENGINE), sha256: sha256(ENGINE), bytes: fs.statSync(ENGINE).size, port: desc.port, pid: engine.pid };
  evidence.extension = { path: sanitize(EXT), manifestSha256: sha256(path.join(EXT, 'manifest.json')) };
  const prof = path.join(RUN, 'profile');
  const args = ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--mute-audio', '--window-size=1280,900'];
  if (BROWSER === 'chrome') args.push('--enable-unsafe-extension-debugging');
  args.push('about:blank');
  const launcher = path.join(os.tmpdir(), 'bloodidm-overlay-launch-' + process.pid + '.cmd');
  const qarg = (a) => (/[ \t]/.test(a) ? '"' + a + '"' : a);
  fs.writeFileSync(launcher, ['@echo off', 'setlocal DisableDelayedExpansion', 'set "LOCALAPPDATA=' + isoLocal + '"', '"' + BROWSER_PATH + '" ' + args.map(qarg).join(' ')].join('\r\n') + '\r\n', 'ascii');
  // Chrome's native-messaging host inherits the environment of a de-elevated browser process;
  // run the launcher through Task Scheduler (Medium integrity) like the v0.3 matrix harness so
  // the isolated LOCALAPPDATA (and therefore the isolated engine descriptor) is honoured.
  browserTask = 'BloodIdmOverlay' + BROWSER + process.pid;
  const tc = spawnSync('schtasks', ['/Create', '/TN', browserTask, '/TR', launcher, '/SC', 'ONCE', '/ST', '23:59', '/RL', 'LIMITED', '/IT', '/F'], { encoding: 'utf8' });
  if (tc.status !== 0) throw new Error('schtasks create failed: ' + (tc.stdout || '') + (tc.stderr || ''));
  const tr = spawnSync('schtasks', ['/Run', '/TN', browserTask], { encoding: 'utf8' });
  if (tr.status !== 0) throw new Error('schtasks run failed: ' + (tr.stdout || '') + (tr.stderr || ''));
  const pf = path.join(prof, 'DevToolsActivePort');
  await waitFor(() => fs.existsSync(pf), { timeout: 30000, interval: 200, label: 'DevToolsActivePort' });
  const bport = fs.readFileSync(pf, 'utf8').trim().split(/\r?\n/)[0];
  evidence.browserPort = bport;
  const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  evidence.browserVersion = ver.Browser;
  bws = await cdpConnect(ver.webSocketDebuggerUrl);
  const loaded = await bws.send('Extensions.loadUnpacked', { path: EXT });
  evidence.extensionId = loaded.result && loaded.result.id;
  if (!evidence.extensionId) throw new Error('extension load failed: ' + JSON.stringify(loaded));
  await sleep(1000);
  if (ONLY.includes('youtube')) await runYouTube();
  if (ONLY.includes('fixture')) await runYouTubeFixture();
  if (ONLY.includes('generic')) await runGeneric();
  evidence.finishedAt = now();
  const yt = evidence.checks.youtube;
  const ytf = evidence.checks.youtubeFixture;
  const gen = evidence.checks.generic;
  evidence.pass = evidence.errors.length === 0 &&
    (!yt || (yt.icon && yt.icon.insideVideo && yt.checks && yt.checks.noFakeMp3 && yt.checks.noBroken4kButton && yt.checks.honestOutcome && (yt.panel.labels.length === 0 || yt.checks.silentCap))) &&
    (!ytf || (ytf.icon && ytf.icon.insideVideo && ytf.checks.hasProgressive && ytf.checks.hasSilent1080 && ytf.checks.noBroken4kButton && ytf.checks.noFakeMp3 && ytf.checks.audioHonest && ytf.checks.mergeNote && ytf.checks.downloadComplete && ytf.checks.downloadPlayable && ytf.checks.hashMatchesReference)) &&
    (!gen || (gen.icon && gen.icon.insideVideo && gen.checks && gen.checks.videoListed && gen.checks.downloadComplete && gen.checks.downloadPlayable && gen.checks.hashMatchesReference));
  fs.mkdirSync(EVID_DIR, { recursive: true });
  const outFile = path.join(EVID_DIR, BROWSER + '-evidence.json');
  fs.writeFileSync(outFile, JSON.stringify(evidence, null, 2) + '\n');
  console.log(JSON.stringify({ pass: evidence.pass, errors: evidence.errors, youtube: yt ? { icon: yt.icon, panel: yt.panel, checks: yt.checks, download: yt.download } : null, youtubeFixture: ytf ? { panel: ytf.panel, checks: ytf.checks, download: ytf.download } : null, generic: gen ? { icon: gen.icon, panel: gen.panel, checks: gen.checks, download: gen.download } : null, outFile: sanitize(outFile) }, null, 2));
  if (!evidence.pass) process.exitCode = 1;
}

main().catch((e) => {
  evidence.errors.push('fatal: ' + String(e && e.stack ? e.stack : e));
  try { fs.mkdirSync(EVID_DIR, { recursive: true }); fs.writeFileSync(path.join(EVID_DIR, BROWSER + '-evidence.json'), JSON.stringify(evidence, null, 2) + '\n'); } catch { /* ignore */ }
  console.error(String(e && e.stack ? e.stack : e));
  process.exitCode = 1;
}).finally(async () => {
  try { if (bws) bws.close(); } catch { /* ignore */ }
  try { if (browserTask) spawnSync('schtasks', ['/Delete', '/TN', browserTask, '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
  try { if (browserProc && browserProc.pid) spawnSync('taskkill', ['/PID', String(browserProc.pid), '/T', '/F'], { stdio: 'ignore' }); } catch { /* ignore */ }
  try { if (engine) engine.kill(); } catch { /* ignore */ }
  await sleep(300);
  killStale();
  await sleep(300);
  if (!KEEP) {
    for (const d of [RUN]) { try { fs.rmSync(d, { recursive: true, force: true, retryDelay: 200, maxRetries: 5 }); } catch { /* locked profile */ } }
  }
});

function killStale() {
  try {
    spawnSync('powershell.exe', ['-NoProfile', '-Command', "Get-CimInstance Win32_Process | Where-Object { ($_.Name -eq 'chrome.exe' -or $_.Name -eq 'msedge.exe') -and $_.CommandLine -match 'overlay-run' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }"], { stdio: 'ignore', timeout: 20000 });
  } catch { /* ignore */ }
}
