#!/usr/bin/env node
// Bench: 1 GiB download through BloodIDM.exe with N connections against the local Range fixture.
// Usage: node scripts/bench.mjs   (env: BENCH_EXE, BENCH_BYTES, BENCH_CONNS, BENCH_TIMEOUT_MS)
import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const EXE = process.env.BENCH_EXE || path.join(ROOT, "build", "BloodIDM.exe");
const TOTAL = Number(process.env.BENCH_BYTES || (1 << 30));
const CONNS = (process.env.BENCH_CONNS || "16,1").split(",").map((s) => Number(s.trim()));
const TIMEOUT_MS = Number(process.env.BENCH_TIMEOUT_MS || 600000);
const PYTHON = process.env.BENCH_PYTHON || "python";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function fail(msg) { throw new Error(msg); }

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

async function runLeg(conns, fixture) {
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
    const url = `http://127.0.0.1:${fixture.port}/gate.bin`;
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
    const dest = files.find((p) => statSync(p).size === TOTAL);
    if (!dest) fail("downloaded file not found; files: " + files.join(", "));
    const sha = await sha256File(dest);
    if (sha !== fixture.sha) fail(`sha mismatch: got ${sha} want ${fixture.sha}`);
    const elapsedS = elapsedMs / 1000;
    return {
      conns,
      bytes: TOTAL,
      seconds: elapsedS,
      mibPerSec: TOTAL / (1024 * 1024) / elapsedS,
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
      process.stderr.write(`running ${TOTAL} bytes with ${conns} connection(s)...\n`);
      const row = await runLeg(conns, fixture);
      rows.push(row);
      process.stderr.write(`  done ${row.seconds.toFixed(2)}s ${row.mibPerSec.toFixed(1)} MiB/s peak ${row.peakMiB.toFixed(1)} MiB\n`);
    }
  } finally {
    try { fixture.proc.kill(); } catch { /* already gone */ }
  }
  const now = new Date().toISOString();
  const sizeLabel = TOTAL % (1 << 30) === 0 ? `${TOTAL / (1 << 30)} GiB` : `${(TOTAL / (1024 * 1024)).toFixed(1)} MiB`;
  const md = [];
  md.push("# Blood IDM — download benchmark (PM triage)");
  md.push("");
  md.push(`- Date (UTC): ${now}`);
  md.push(`- Engine: \`${path.relative(ROOT, EXE)}\` (launched with \`--ui ui\`, fresh sandboxed LOCALAPPDATA/USERPROFILE)`);
  md.push(`- Fixture: in-memory Range server from \`tests/pd_gate.py\` (\`FixtureServer\`, plain HTTP, 127.0.0.1, no rate cap)`);
  md.push(`- Payload: ${sizeLabel} (${TOTAL} bytes), sha256 verified against fixture pattern after each run`);
  md.push("- Throughput = payload bytes / wall time from `download.add` until terminal `job.status`; engine peak RAM = OS `PeakWorkingSet64` of BloodIDM.exe.");
  md.push("");
  md.push("| Connections | Payload | Time (s) | Throughput (MiB/s) | Engine peak RAM (MiB) | State |");
  md.push("|---:|---:|---:|---:|---:|---|");
  for (const r of rows) {
    md.push(`| ${r.conns} | ${sizeLabel} | ${r.seconds.toFixed(2)} | ${r.mibPerSec.toFixed(1)} | ${r.peakMiB.toFixed(1)} | ${r.state} |`);
  }
  md.push("");
  const fast = rows.find((r) => r.conns === Math.max(...CONNS));
  const slow = rows.find((r) => r.conns === Math.min(...CONNS));
  if (fast && slow && fast !== slow) md.push(`Speedup (${fast.conns} vs ${slow.conns} connection(s)): ${(fast.mibPerSec / slow.mibPerSec).toFixed(2)}x`);
  md.push("");
  md.push("## Notes / gaps");
  md.push("- Loopback plain HTTP only; the TLS/HTTPS leg is a documented engine gap (HTTPS downloads stay in `connecting`), so it is deferred until TLS is wired.");
  md.push("- The fixture is one Python process on loopback; at this payload size it (not the network) limits parallelism, so 16 vs 1 connections can show little/no speedup. Use these numbers for engine overhead/peak RAM, not WAN expectations.");
  md.push("- `build/BloodIDM.exe` is the pre-existing prebuilt engine binary; relinking current source failed in this environment because MSVC CRT libs (`msvcrt.lib`, `vcruntime.lib`, `legacy_stdio_definitions.lib`) are missing (see `logs/p2-triage.md`).");
  md.push("- Single run per configuration on this machine; numbers are machine/loopback-specific, not a CDN measurement.");
  md.push("- Reproduce: `node scripts/bench.mjs` (defaults to build/BloodIDM.exe, 1 GiB, connections 16,1).");
  md.push("");
  writeFileSync(path.join(ROOT, "logs", "bench.md"), md.join("\n"));
  process.stdout.write(JSON.stringify({ rows, size: TOTAL, exe: EXE, fixture: "tests/pd_gate.py FixtureServer", date: now }, null, 2) + "\n");
}

main().catch((e) => { console.error("bench failed:", e && e.stack || e); process.exit(1); });
