// Blood IDM shell smoke test: real exe, real engine child, real WebView2 page via CDP.
// Run: node scripts/shell-smoke.mjs   (writes logs/pl-shell-smoke.log, logs/pl-shell-shots/*.png, logs/pl-shell-smoke.json)
import { spawn, spawnSync, execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ROOT = process.cwd();
const EXE = path.join(ROOT, "build", "BloodIDM-Shell.exe");
const LOCAL = "C:\\Users\\morsh\\AppData\\Local";
const DATA_DIR = path.join(LOCAL, "BloodIDM");
const API_JSON = path.join(DATA_DIR, "api.json");
const PREFS_JSON = path.join(DATA_DIR, "ui-prefs.json");
const LOG = path.join(ROOT, "logs", "pl-shell-smoke.log");
const SHOTS = path.join(ROOT, "logs", "pl-shell-shots");
const CDP_PORT = 9333;
const ROUTES = ["dashboard", "active", "completed", "categories", "scheduler", "settings"];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
function check(name, cond, detail = "") { results.push({ name, pass: !!cond, detail: String(detail) }); console.log((cond ? "PASS " : "FAIL ") + name + (detail ? " :: " + detail : "")); }
function readLog() { try { return fs.readFileSync(LOG, "utf8"); } catch { return ""; } }
function resetLog() { try { fs.unlinkSync(LOG); } catch {} }
async function waitFor(fn, timeoutMs = 20000, interval = 150) { const t0 = Date.now(); while (Date.now() - t0 < timeoutMs) { try { if (await fn()) return true; } catch {} await sleep(interval); } return false; }
function killAll() { for (const im of ["BloodIDM-Shell.exe", "BloodIDM.exe"]) { try { execFileSync("taskkill", ["/IM", im, "/F"], { stdio: "ignore" }); } catch {} } }
function pidAlive(pid) { try { process.kill(pid, 0); return true; } catch { return false; } }
function psWin(action, opts = {}) { const args = [path.join(ROOT, "scripts", "shell-smoke-win.ps1"), "-Action", action]; if (opts.pid) args.push("-ProcessId", String(opts.pid)); if (opts.hwnd) args.push("-Hwnd", String(opts.hwnd)); const r = spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", ...args], { encoding: "utf8" }); try { return JSON.parse(r.stdout.trim().split(/\r?\n/).pop()); } catch { return { raw: r.stdout, err: r.stderr }; } }
function launch() { const env = { ...process.env, LOCALAPPDATA: LOCAL, BLOODIDM_WEBVIEW_ARGS: `--remote-debugging-port=${CDP_PORT} --remote-allow-origins=*`, BLOODIDM_SHELL_LOG: LOG }; return spawn(EXE, [], { cwd: ROOT, env, stdio: "ignore" }); }
function waitExit(child, ms = 15000) { return new Promise((resolve) => { let done = false; const t = setTimeout(() => { if (!done) { done = true; resolve(null); } }, ms); child.on("exit", (code) => { if (!done) { done = true; clearTimeout(t); resolve(code); } }); }); }
function connectCDP(wsUrl) { return new Promise((resolve, reject) => { const ws = new WebSocket(wsUrl); let id = 0; const pending = new Map(); ws.onopen = () => resolve({ send(method, params = {}) { return new Promise((res, rej) => { const mid = ++id; pending.set(mid, { res, rej }); ws.send(JSON.stringify({ id: mid, method, params })); }); }, close() { ws.close(); } }); ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.rej(new Error(JSON.stringify(m.error))) : p.res(m.result); } }; ws.onerror = () => reject(new Error("CDP websocket error")); }); }
async function evaluate(cdp, expression) { const r = await cdp.send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text + " " + (r.exceptionDetails.exception?.description || "")); return r.result.value; }

async function run() {
  if (!fs.existsSync(EXE)) throw new Error("missing " + EXE);
  killAll(); await sleep(700);
  for (const f of [API_JSON, PREFS_JSON, LOG]) { try { fs.unlinkSync(f); } catch {} }
  fs.mkdirSync(SHOTS, { recursive: true });

  // ---------- phase A: launch, render 6 screens ----------
  const shellA = launch();
  const ready = await waitFor(() => readLog().includes("navigation-completed success=True") && fs.existsSync(API_JSON), 25000);
  check("shell launched + engine ready + WebView2 navigation completed", ready, readLog().split(/\r?\n/).filter(Boolean).slice(-2).join(" | "));
  const desc = JSON.parse(fs.readFileSync(API_JSON, "utf8"));
  const enginePid = desc.pid;
  const origin = `http://127.0.0.1:${desc.port}`;
  check("engine child is alive and owned (pid in api.json matches engine-ready log)", waitFor(() => readLog().includes(`engine-ready pid=${enginePid}`), 5000), "enginePid=" + enginePid + " port=" + desc.port);
  const winA = psWin("hwnd", { pid: shellA.pid });
  check("main window visible (Win32 MainWindowHandle)", winA.hwnd > 0, JSON.stringify(winA));
  check("tray icon created (shell log)", readLog().includes("tray-icon-created"));

  const targets = await (async () => { let t = []; await waitFor(async () => { try { const r = await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`, { signal: AbortSignal.timeout(2000) }); t = await r.json(); return t.some((x) => x.type === "page" && x.url.includes("/ui/")); } catch { return false; } }, 15000); return t; })();
  const page = targets.find((x) => x.type === "page" && x.url.includes("/ui/"));
  check("WebView2 page target reachable over CDP", !!page, page ? page.url : "none");
  const cdp = await connectCDP(page.webSocketDebuggerUrl);
  await cdp.send("Runtime.enable");
  const info = await evaluate(cdp, `({ origin: location.origin, href: location.href, title: document.title, hasShell: typeof window.bloodShell === "object", tokenLen: (window.bloodShell && window.bloodShell.config && window.bloodShell.config.token || "").length, apiBase: window.bloodShell && window.bloodShell.config && window.bloodShell.config.apiBase, prefs: window.bloodShell && typeof window.bloodShell.getPrefs === "function" ? Object.keys(window.bloodShell.getPrefs() || {}) : null })`);
  check("page origin is engine loopback origin (same origin as /rpc)", info.origin === origin, info.origin + " vs " + origin);
  check("window.bloodShell injected with 64-hex token + apiBase", info.hasShell && info.tokenLen === 64 && info.apiBase === origin, JSON.stringify({ tokenLen: info.tokenLen, apiBase: info.apiBase }));
  check("window.bloodShell.getPrefs() bridge works", Array.isArray(info.prefs), JSON.stringify(info.prefs));
  // shell prefs bridge round-trip
  await evaluate(cdp, `window.bloodShell.setPref("reduceMotion", "always")`);
  const prefWritten = await waitFor(() => { try { return JSON.parse(fs.readFileSync(PREFS_JSON, "utf8")).reduceMotion === "always"; } catch { return false; } }, 5000);
  check("setPref persists to %LOCALAPPDATA%\\BloodIDM\\ui-prefs.json", prefWritten);
  await evaluate(cdp, `window.bloodShell.setPref("reduceMotion", "auto")`);

  const booted = await waitFor(async () => { try { return (await evaluate(cdp, `!!(document.getElementById("screen") && document.getElementById("screen").children.length > 0)`)) === true; } catch { return false; } }, 15000);
  check("UI booted with rendered content", booted);
  for (let i = 0; i < ROUTES.length; i++) {
    const route = ROUTES[i];
    await evaluate(cdp, `location.hash = "#/${route}"`);
    await sleep(900);
    const st = await evaluate(cdp, `(() => { const s = document.getElementById("screen"); const t = document.getElementById("screen-title"); return { hash: location.hash, title: t ? t.textContent : "", children: s ? s.children.length : -1, text: s ? s.innerText.replace(/\s+/g, " ").trim().slice(0, 140) : "" }; })()`);
    const ok = st.hash === `#/${route}` && st.children > 0 && st.title.length > 0 && st.text.length > 10;
    check(`screen ${i + 1}/6 ${route} renders`, ok, JSON.stringify({ title: st.title, children: st.children, text: st.text.slice(0, 80) }));
    try { const shot = await cdp.send("Page.captureScreenshot", { format: "png" }); const file = path.join(SHOTS, `${String(i + 1).padStart(2, "0")}-${route}.png`); fs.writeFileSync(file, Buffer.from(shot.data, "base64")); check(`screenshot ${route}`, fs.statSync(file).size > 5000, file); } catch (e) { check(`screenshot ${route}`, false, e.message); }
  }

  // ---------- phase B: close-to-tray + second-instance focus ----------
  const hwndA = winA.hwnd;
  psWin("close", { hwnd: hwndA });
  const hidden = await waitFor(() => readLog().includes("window-hidden-to-tray"), 8000);
  await sleep(300);
  const stateHidden = psWin("state", { pid: shellA.pid, hwnd: hwndA });
  check("WM_CLOSE with close-to-tray=true hides window to tray (process alive, window hidden)", hidden && stateHidden.alive === true && stateHidden.visible === false, JSON.stringify(stateHidden));
  check("engine child still alive while shell is in tray", pidAlive(enginePid));

  const env2 = { ...process.env, LOCALAPPDATA: LOCAL, BLOODIDM_SHELL_LOG: LOG };
  const t0 = Date.now();
  const second = spawnSync(EXE, [], { cwd: ROOT, env: env2, encoding: "utf8", timeout: 20000 });
  const secondMs = Date.now() - t0;
  check("second shell launch exits with code 3", second.status === 3, "status=" + second.status + " in " + secondMs + " ms");
  const activated = await waitFor(() => readLog().includes("second-instance focused") && readLog().includes("window-activated"), 8000);
  await sleep(500);
  const stateShown = psWin("state", { pid: shellA.pid, hwnd: hwndA });
  check("second launch signals existing shell window to focus (visible again)", activated && stateShown.visible === true, JSON.stringify(stateShown));
  check("second launch reused engine exit-3 (probeExit=3 in log)", readLog().includes("probeExit=3"), readLog().split(/\r?\n/).filter((l) => l.includes("second-instance")).join(" | "));
  cdp.close();

  // ---------- phase C: clean exit with close-to-tray=false ----------
  killAll(); await sleep(700);
  try { fs.unlinkSync(API_JSON); } catch {}
  fs.writeFileSync(PREFS_JSON, JSON.stringify({ reduceMotion: "auto", glassIntensity: "normal", startAfterAdd: true, keepSpeedCap: true, duplicateDefault: "ask", quotaWarn90: true, closeToTray: false }, null, 2));
  const shellC = launch();
  const readyC = await waitFor(() => readLog().includes("navigation-completed success=True") && fs.existsSync(API_JSON), 25000);
  check("relaunch after tray exit works (engine + WebView2 ready)", readyC);
  const descC = JSON.parse(fs.readFileSync(API_JSON, "utf8"));
  const enginePidC = descC.pid;
  const winC = psWin("hwnd", { pid: shellC.pid });
  check("relaunched window visible", winC.hwnd > 0, JSON.stringify(winC));
  const closed = waitExit(shellC, 12000);
  psWin("close", { hwnd: winC.hwnd });
  const exitCode = await closed;
  await sleep(800);
  check("window close with close-to-tray=false exits shell cleanly (code 0)", exitCode === 0, "exitCode=" + exitCode);
  check("engine child stopped on shell exit", !pidAlive(enginePidC), "engine pid " + enginePidC + " alive=" + pidAlive(enginePidC));
  check("stale api.json removed after clean exit", !fs.existsSync(API_JSON));
  const logC = readLog();
  check("lifecycle log shows engine stop + descriptor cleanup + shell exit", logC.includes("engine-stopping") && logC.includes("engine-exited") && logC.includes("stale-descriptor-removed") && logC.includes("shell-exit"), logC.split(/\r?\n/).filter((l) => /engine-|stale-|shell-exit|window-closing/.test(l)).join(" | "));

  killAll();
  const failed = results.filter((r) => !r.pass);
  fs.writeFileSync(path.join(ROOT, "logs", "pl-shell-smoke.json"), JSON.stringify({ when: new Date().toISOString(), total: results.length, failed: failed.length, results }, null, 2));
  console.log(`\nSUMMARY: ${results.length - failed.length}/${results.length} checks passed`);
  if (failed.length) process.exitCode = 1;
}
run().catch((e) => { console.error("SMOKE ERROR", e); killAll(); process.exit(1); });
