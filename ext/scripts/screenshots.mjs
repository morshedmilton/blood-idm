// Captures real extension UI screenshots from the built ext/dist/chrome package in headless Chrome
// (real popup page talking to the real native host + engine). Output: docs/screenshots/ext-*.png.
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const EXT = path.join(ROOT, 'ext', 'dist', 'chrome');
const ENGINE = path.join(ROOT, 'build', 'BloodIDM.exe');
const CHROME = process.env.CHROME_EXE || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const OUT = path.join(ROOT, 'docs', 'screenshots');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const kill = (pid) => { if (pid) try { spawnSync('taskkill', ['/PID', String(pid), '/T', '/F'], { stdio: 'ignore' }); } catch (e) {} };

function cdp(wsUrl) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl); let next = 1; const pending = new Map();
    ws.onmessage = (ev) => { let m; try { m = JSON.parse(ev.data); } catch (e) { return; } if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); p(m); } };
    ws.onerror = () => reject(new Error('ws error ' + wsUrl));
    ws.onopen = () => resolve({ send(method, params) { return new Promise((res) => { const id = next++; pending.set(id, res); ws.send(JSON.stringify({ id, method, params: params || {} })); }); }, close() { try { ws.close(); } catch (e) {} } });
  });
}
async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'bidm-shot-'));
  const iso = path.join(base, 'LocalAppData'); const prof = path.join(base, 'chrome-profile'); const tmp = path.join(base, 'Temp');
  for (const d of [iso, prof, tmp, path.join(base, 'Downloads')]) fs.mkdirSync(d, { recursive: true });
  const env = { ...process.env, LOCALAPPDATA: iso, USERPROFILE: base, TEMP: tmp, TMP: tmp };
  const engine = spawn(ENGINE, ['--ui', path.join(ROOT, 'ui')], { cwd: ROOT, env, stdio: 'ignore' });
  const desc = path.join(iso, 'BloodIDM', 'api.json');
  for (let i = 0; i < 150 && !fs.existsSync(desc); i++) await sleep(100);
  if (!fs.existsSync(desc)) throw new Error('engine descriptor missing');
  const chrome = spawn(CHROME, ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--no-sandbox', '--enable-unsafe-extension-debugging', '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
  const portFile = path.join(prof, 'DevToolsActivePort');
  for (let i = 0; i < 200 && !fs.existsSync(portFile); i++) await sleep(250);
  if (!fs.existsSync(portFile)) throw new Error('Chrome DevToolsActivePort missing');
  const bport = fs.readFileSync(portFile, 'utf8').trim().split(/\r?\n/)[0];
  const ver = await (await fetch('http://127.0.0.1:' + bport + '/json/version')).json();
  const B = await cdp(ver.webSocketDebuggerUrl);
  const loaded = await B.send('Extensions.loadUnpacked', { path: EXT });
  const id = loaded.result && loaded.result.id;
  if (!id) throw new Error('extension load failed: ' + JSON.stringify(loaded));
  const shot = async (url, width, height, file, waitFor, seed) => {
    const t = await B.send('Target.createTarget', { url });
    const tid = t.result.targetId; await sleep(800);
    const list = await (await fetch('http://127.0.0.1:' + bport + '/json/list')).json();
    const page = list.find((x) => x.id === tid) || list.find((x) => x.url === url);
    const P = await cdp(page.webSocketDebuggerUrl);
    await P.send('Page.enable');
    await P.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: false });
    if (seed) await P.send('Runtime.evaluate', { expression: seed, awaitPromise: true, returnByValue: true });
    for (let i = 0; i < 60; i++) {
      const r = await P.send('Runtime.evaluate', { expression: '(document.body && document.body.innerText) || ""', returnByValue: true });
      const txt = r.result && r.result.result && r.result.result.value || '';
      if (!waitFor || txt.includes(waitFor)) break;
      await sleep(250);
    }
    await sleep(400);
    const png = await P.send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.writeFileSync(path.join(OUT, file), Buffer.from(png.result.data, 'base64'));
    console.log('saved', file, width + 'x' + height + '@2x', 'url=' + url.slice(0, 80));
    await P.close();
    try { await B.send('Target.closeTarget', { targetId: tid }); } catch (e) {}
  };
  await shot('chrome-extension://' + id + '/popup.html', 420, 520, 'ext-popup.png', 'Connected');
  await shot('chrome-extension://' + id + '/confirm.html', 560, 520, 'ext-confirm.png', 'Download selected',
    "chrome.storage.session.set({ pendingBatch: { message: 'Found 4 links on this page — showing first 4 of 4.', pageUrl: 'https://example.com/', items: [" +
    "{ name: 'Blood IDM v0.3.0 setup', url: 'https://github.com/morshedmilton/blood-idm/releases/latest' }," +
    "{ name: 'Release checksums', url: 'https://github.com/morshedmilton/blood-idm/releases' }," +
    "{ name: 'Source code archive', url: 'https://github.com/morshedmilton/blood-idm/archive/refs/heads/main.zip' }," +
  "{ name: 'Issue tracker', url: 'https://github.com/morshedmilton/blood-idm/issues' } ] } }).then(() => true)");
  B.close(); kill(chrome.pid); kill(engine.pid);
  await sleep(600);
  try { fs.rmSync(base, { recursive: true, force: true, maxRetries: 3, retryDelay: 300 }); } catch (e) {}
}
main().then(() => process.exit(0)).catch((e) => { console.error('screenshots failed:', e && e.stack ? e.stack : e); process.exit(1); });
