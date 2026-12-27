#!/usr/bin/env node
// Bench: 1 GiB download through BloodIDM.exe with N connections against the local HTTP Range fixture
// and (by default) a public HTTPS 1 GiB URL. Usage: node scripts/bench.mjs
// env: BENCH_EXE, BENCH_BYTES, BENCH_CONNS, BENCH_TIMEOUT_MS, BENCH_HTTPS=0, BENCH_HTTPS_URL
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import https from "node:https";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXE = process.env.BENCH_EXE || path.join(ROOT, "build", "BloodIDM.exe");
const TOTAL = Number(process.env.BENCH_BYTES || (1 << 30));
const CONNS = (process.env.BENCH_CONNS || "16,1").split(",").map((s) => Number(s.trim()));
const TIMEOUT_MS = Number(process.env.BENCH_TIMEOUT_MS || 900000);
const HTTPS_URL = process.env.BENCH_HTTPS_URL || "https://download.thinkbroadband.com/1GB.zip";
const RUN_HTTPS = process.env.BENCH_HTTPS !== "0";
const PYTHON = process.env.BENCH_PYTHON || "python";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fail(msg) { throw new Error(msg); }

function httpsContentLength(url, redirects = 0) {
  return new Promise((resolve, reject) => {
    const req = https.request(url, { method: "HEAD", timeout: 30000, headers: { "User-Agent": "curl/8.5.0" } }, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location && redirects < 3) {
        res.resume();
        resolve(httpsContentLength(new URL(res.headers.location, url).toString(), redirects + 1));
        return;
      }
      res.resume();
      const n = Number(res.headers["content-length"]);
      if (res.statusCode !== 200 || !Number.isFinite(n) || n <= 0) reject(new Error(`HTTPS HEAD ${url}: http=${res.statusCode} length=${res.headers["content-length"]}`));
      else resolve(n);
    });
    req.on("timeout", () => req.destroy(new Error("HTTPS HEAD timeout")));
    req.on("error", reject);
    req.end();
  });
}

// Start the Range fixture from tests/pd_gate.py in a child Python process; it prints "<port> <sha256>".
async function startFixture() {
  const fixtureCode = [
    "import sys, time",
    `sys.path.insert(0, ${JSON.stringify(path.join(ROOT, "tests"))})`,
    "import pd_gate",
    `s = pd_gate.FixtureServer(${TOTAL}, 0)`,
    `print(s.port, pd_gate.expected_sha256(${TOTAL}), flush=True)`,
    "time.sleep(86400)",
  ].join("\n");
  const proc = spawn(PYTHON, ["-c", fixtureCode], { stdio: ["ignore", "pipe", "pipe"] });
  let err = "";
  proc.stderr.on("data", (d) => { err += d; });
  const line = await new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => reject(new Error("fixture start timeout: " + err)), 15000);
    proc.stdout.on("data", (d) => {
      buf += d.toString();
      const i = buf.indexOf("\n");
      if (i >= 0) { clearTimeout(timer); resolve(buf.slice(0, i).trim()); }
    });
    proc.on("exit", (c) => { clearTimeout(timer); reject(new Error(`fixture exited ${c}: ${err}`)); });
  });
  const [port, sha] = line.split(" ");
  return { proc, port: Number(port), sha };
}

function rpc(port, token, method, params, timeout = 30000) {
  const body = JSON.stringify({ jsonrpc: "2.0", id: 1, method, params: params || {} });
  return new Promise((resolve, reject) => {
    const req = http.request({
      host: "127.0.0.1", port, method: "POST", path: "/rpc", timeout,
      headers: {
        "Content-Type": "application/json",
        "Content-Length": Buffer.byteLength(body),
        "Origin": `http://127.0.0.1:${port}`,
        "Authorization": `Bearer ${token}`,
      },
    }, (res) => {
      let raw = "";
      res.on("data", (d) => { raw += d; });
      res.on("end", () => {
        try {
          const obj = JSON.parse(raw);
          if (res.statusCode !== 200 || obj.error) reject(new Error(`rpc ${method}: http=${res.statusCode} ${raw.slice(0, 300)}`));
          else resolve(obj.result);
        } catch (e) { reject(new Error(`rpc ${method}: bad body${res.statusCode} ${raw.slice(0, 200)}`)); }
      });
    });
    req.on("timeout", () => req.destroy(new Error(`rpc ${method} timeout`)));
    req.on("error", reject);
    req.end(body);
  });
}

function walkFiles(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = statSync(p);
    if (st.isDirectory()) walkFiles(p, out);
    else out.push(p);
  }
  return out;
}

function sha256File(file) {
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    const s = createReadStream(file);
    s.on("data", (d) => h.update(d));
    s.on("error", reject);
    s.on("end", () => resolve(h.digest("hex")));
  });
}

function peakWorkingSet(pid) {
  const r = spawnSync("powershell", ["-NoProfile", "-Command", `(Get-Process -Id ${pid}).PeakWorkingSet64`], { encoding: "utf8" });
  const n = Number((r.stdout || "").trim());
  if (!Number.isFinite(n) || n <= 0) throw new Error("could not read PeakWorkingSet64: " + (r.stderr || r.stdout));
  return n;
}

async function runLeg(conns, fixture, url, scheme, expectedBytes) {
  const sandbox = mkdtempSync(path.join(os.tmpdir(), "blood-bench-"));
  const localAppData = path.join(sandbox, "LocalAppData");
  const userProfile = path.join(sandbox, "UserProfile");
  mkdirSync(localAppData, { recursive: true });
  mkdirSync(userProfile, { recursive: true });
  const dataDir = path.join(localAppData, "BloodIDM");
  const env = { ...process.env, LOCALAPPDATA: localAppData, USERPROFILE: userProfile };
  const eng = spawn(EXE, ["--ui", path.join(ROOT, "ui")], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  let engErr = "";
  eng.stderr.on("data", (d) => { engErr += d; });
  eng.stdout.on("data", () => {});
  try {
    // Wait for the engine descriptor + authenticated ping (same readiness rule as tests/pd_gate.py).
    let desc = null;
    const readyDeadline = Date.now() + 20000;
    while (Date.now() < readyDeadline) {
      if (eng.exitCode !== null) fail(`engine exited ${eng.exitCode}: ${engErr}`);
      try {
        const d = JSON.parse(readFileSync(path.join(dataDir, "api.json"), "utf8"));
        if (d.pid === eng.pid && Number.isInteger(d.port) && String(d.token || "").length === 64) {
          const pong = await rpc(d.port, d.token, "ping", {});
          if (pong && pong.ok === true) { desc = d; break; }
        }
      } catch { /* not ready yet */ }
      await sleep(25);
    }
    if (!desc) fail("engine did not become ready: " + engErr);
    const { port, token } = desc;
    await rpc(port, token, "settings.set", { values: { "general.max_connections": conns } });
    const t0 = performance.now();
    const add = await rpc(port, token, "download.add", { url, start: true });
    let job = null;
    const deadline = Date.now() + TIMEOUT_MS;
    while (Date.now() < deadline) {
      const res = await rpc(port, token, "job.status", { jobId: add.jobId });
      job = res.job;
      if (job.state === "complete" || job.state === "error" || job.state === "cancelled") break;
      if (eng.exitCode !== null) fail(`engine exited mid-download: ${engErr}`);
      await sleep(20);
    }
    const elapsedMs = performance.now() - t0;
    if (!job || job.state !== "complete") fail(`job not complete: ${JSON.stringify(job)} ${engErr}`);
    const peak = peakWorkingSet(eng.pid);
    const files = walkFiles(userProfile).filter((p) => !p.includes(`${path.sep}.`));
    const dest = files.find((p) => statSync(p).size === expectedBytes);
    if (!dest) fail("downloaded file not found; files: " + files.join(", "));
    const sha = await sha256File(dest);
    if (fixture && sha !== fixture.sha) fail(`sha mismatch: got ${sha} want ${fixture.sha}`);
    const elapsedS = elapsedMs / 1000;
    return {
      conns,
      scheme,
      url,
      bytes: expectedBytes,
      seconds: elapsedS,
      mibPerSec: expectedBytes / (1024 * 1024) / elapsedS,
      peakMiB: peak / (1024 * 1024),
      maxConnections: job.maxConnections ?? conns,
      state: job.state,
      sha256: sha,
    };
  } finally {
    try { eng.kill(); } catch { /* already gone */ }
    await sleep(100);
    try { rmSync(sandbox, { recursive: true, force: true }); } catch { /* best effort */ }
  }
}

async function main() {
  if (!existsSync(EXE)) fail("missing engine binary: " + EXE);
  if (!(TOTAL > 0)) fail("bad BENCH_BYTES");
  const fixture = await startFixture();
  const rows = [];
  try {
    for (const conns of CONNS) {
      process.stderr.write(`running ${TOTAL} bytes with ${conns} connection(s) over HTTP...\n`);
      const row = await runLeg(conns, fixture, `http://127.0.0.1:${fixture.port}/gate.bin`, "HTTP", TOTAL);
      rows.push(row);
      process.stderr.write(`  done ${row.seconds.toFixed(2)}s ${row.mibPerSec.toFixed(1)} MiB/s peak ${row.peakMiB.toFixed(1)} MiB\n`);
    }
  } finally {
    try { fixture.proc.kill(); } catch { /* already gone */ }
  }
  if (RUN_HTTPS) {
    const httpsBytes = Number(process.env.BENCH_HTTPS_BYTES || await httpsContentLength(HTTPS_URL));
    process.stderr.write(`HTTPS payload content-length=${httpsBytes} bytes\n`);
    for (const conns of CONNS) {
      process.stderr.write(`running ${httpsBytes} bytes with ${conns} connection(s) over HTTPS (${HTTPS_URL})...\n`);
      const row = await runLeg(conns, null, HTTPS_URL, "HTTPS", httpsBytes);
      rows.push(row);
      process.stderr.write(`  done ${row.seconds.toFixed(2)}s ${row.mibPerSec.toFixed(1)} MiB/s peak ${row.peakMiB.toFixed(1)} MiB\n`);
    }
    const httpsRows = rows.filter((r) => r.scheme === "HTTPS");
    if (httpsRows.length > 1 && new Set(httpsRows.map((r) => r.sha256)).size !== 1) fail("HTTPS legs produced different sha256 for the same URL");
  }
  const now = new Date().toISOString();
  const sizeLabel = TOTAL % (1 << 30) === 0 ? `${TOTAL / (1 << 30)} GiB` : `${(TOTAL / (1024 * 1024)).toFixed(1)} MiB`;
  const md = [];
  md.push("# Blood IDM — download benchmark (PM triage)");
  md.push("");
  md.push(`- Date (UTC): ${now}`);
  md.push(`- Engine: \`${path.relative(ROOT, EXE)}\` (launched with \`--ui ui\`, fresh sandboxed LOCALAPPDATA/USERPROFILE)`);
  md.push(`- HTTP fixture: in-memory Range server from \`tests/pd_gate.py\` (\`FixtureServer\`, plain HTTP, 127.0.0.1, no rate cap)`);
  if (RUN_HTTPS) md.push(`- HTTPS leg: public \`${HTTPS_URL}\` (system trust store; public internet, not loopback; the 1GB.zip is 1,073,725,334 bytes, ~1 GiB)`);
  md.push(`- Payload: ${sizeLabel} (${TOTAL} bytes), sha256 verified (fixture pattern for HTTP; both HTTPS runs must agree)`);
  md.push("- Throughput = payload bytes / wall time from `download.add` until terminal `job.status`; engine peak RAM = OS `PeakWorkingSet64` of BloodIDM.exe.");
  md.push("");
  md.push("| Protocol | Connections | Payload | Time (s) | Throughput (MiB/s) | Engine peak RAM (MiB) | State |");
  md.push("|---|---:|---:|---:|---:|---:|---|");
  for (const r of rows) {
    const payload = r.bytes === TOTAL ? sizeLabel : `${(r.bytes / (1 << 30)).toFixed(4)} GiB (${r.bytes} B)`;
    md.push(`| ${r.scheme} | ${r.conns} | ${payload} | ${r.seconds.toFixed(2)} | ${r.mibPerSec.toFixed(1)} | ${r.peakMiB.toFixed(1)} | ${r.state} |`);
  }
  md.push("");
  for (const scheme of ["HTTP", "HTTPS"]) {
    const fast = rows.find((r) => r.scheme === scheme && r.conns === Math.max(...CONNS));
    const slow = rows.find((r) => r.scheme === scheme && r.conns === Math.min(...CONNS));
    if (fast && slow && fast !== slow) md.push(`${scheme} speedup (${fast.conns} vs ${slow.conns} connection(s)): ${(fast.mibPerSec / slow.mibPerSec).toFixed(2)}x`);
  }
  md.push("");
  md.push("## Notes / gaps");
  if (RUN_HTTPS) md.push("- The local TLS fixture (`tests/fixtures/tls/`) is trusted only by `build/pd_gate.exe` via `BLOODIDM_TLS_ROOT_PEM`; `build/BloodIDM.exe` uses the system trust store, so the HTTPS leg here uses a public certificate (ThinkBroadband) instead of installing a test CA into the Windows store.");
  md.push("- The fixture is one Python process on loopback; at this payload size it (not the network) limits parallelism, so 16 vs 1 connections can show little/no speedup. Use these numbers for engine overhead/peak RAM, not WAN expectations.");
  md.push("- `build/BloodIDM.exe` was rebuilt from current source with the local CRT shim (sha256 in `logs/p2-triage.md` / report).");
  md.push("- HTTPS numbers depend on the public internet path to ThinkBroadband and may vary between runs. OVH (proof.ovh.net) was tried first: 10 MiB succeeded, 1 GiB made the engine exit (16 conns exit 1, 1 conn exit 4294967295) and the host later timed out; not used for numbers.");
  md.push("- Single run per configuration on this machine; loopback HTTP numbers are not a CDN measurement.");
  md.push("- Reproduce: `node scripts/bench.mjs` (defaults to build/BloodIDM.exe, 1 GiB, connections 16,1).");
  md.push("");
  writeFileSync(path.join(ROOT, "logs", "bench.md"), md.join("\n"));
  process.stdout.write(JSON.stringify({ rows, size: TOTAL, exe: EXE, fixture: "tests/pd_gate.py FixtureServer", date: now }, null, 2) + "\n");
}

main().catch((e) => { console.error("bench failed:", e && e.stack || e); process.exit(1); });
