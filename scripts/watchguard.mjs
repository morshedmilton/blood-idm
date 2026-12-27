#!/usr/bin/env node
// Blood IDM — Watchguard supervisor (plan: blood-idm-v0.2-workflow-plan.md, Watchguard spec).
// Reads progress signals, emits ALIVE / WAITING / STALLED / DEAD verdicts, enforces hard
// caps in code, appends a heartbeat per check and an hourly summary card. Never commits.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  appendFileSync, existsSync, mkdirSync, openSync, closeSync, readFileSync,
  readdirSync, statSync, unlinkSync, writeFileSync,
} from "node:fs";
import { dirname, join } from "node:path";

const ROOT = process.cwd();
const WATCH_DIRS = ["engine", "ui", "ext", "nmh", "docs", "scripts"];
const HOOK_STATE_DIR = join(ROOT, ".mimosa", "hook-state");
const WORKFLOW_DIR = join(ROOT, ".workflow");
const RUN_STATE = join(WORKFLOW_DIR, "run-state.json");
const WATCH_STATE = join(WORKFLOW_DIR, "watchguard-state.json");
const LOCK_FILE = join(WORKFLOW_DIR, "watchguard.lock");
const LOG_DIR = join(ROOT, "logs");
const JSONL = join(LOG_DIR, "watchguard.jsonl");
const CARD_MD = join(LOG_DIR, "watchguard.md");
const BLOCKED_MD = join(ROOT, "BLOCKED.md");
const STATE_JSON = join(ROOT, "STATE.json");

// Hard caps: loop breakers live here, not in prompts.
const CAPS = {
  perPhaseRecoveries: 3,
  totalRecoveries: 6,
  wallClockHours: 12,
  consecutiveGateFailures: 3,
};
const GRACE_MS = 10 * 60 * 1000;      // recovery step 1: +10 min grace window
const HOURLY_MS = 60 * 60 * 1000;

function parseArgs(argv) {
  const opt = { once: false, loop: false, intervalSeconds: 300, stallMinutes: 30, dryRun: false, noWrite: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const val = () => { if (argv[i + 1] === undefined) throw new Error(`missing value for ${a}`); return argv[++i]; };
    if (a === "--once") opt.once = true;
    else if (a === "--loop") opt.loop = true;
    else if (a === "--dry-run") opt.dryRun = true;
    else if (a === "--no-write") opt.noWrite = true;
    else if (a === "--interval-seconds") opt.intervalSeconds = Math.max(1, Number(val()) || 300);
    else if (a === "--stall-minutes") opt.stallMinutes = Math.max(0, Number(val()) || 0);
    else if (a === "-h" || a === "--help") { opt.help = true; }
    else throw new Error(`unknown option: ${a}`);
  }
  if (!opt.loop) opt.once = true; // --once is the default
  return opt;
}

function iso(ms) { return ms ? new Date(ms).toISOString() : null; }
function readJson(p) { try { return JSON.parse(readFileSync(p, "utf8")); } catch { return null; } }
function readText(p) { try { return readFileSync(p, "utf8"); } catch { return null; } }
function sha(s) { return s == null ? null : createHash("sha256").update(s).digest("hex").slice(0, 16); }
function ensureDir(p) { mkdirSync(p, { recursive: true }); }

function newestUnder(dirAbs) {
  let best = null;
  const stack = [dirAbs];
  while (stack.length) {
    const d = stack.pop();
    let entries;
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { continue; }
    for (const e of entries) {
      const p = join(d, e.name);
      if (e.isDirectory()) stack.push(p);
      else if (e.isFile()) {
        let st; try { st = statSync(p); } catch { continue; }
        if (!best || st.mtimeMs > best.mtimeMs) best = { path: p, mtimeMs: st.mtimeMs };
      }
    }
  }
  return best;
}

function gitSignals() {
  const git = (args) => {
    try { return execFileSync("git", args, { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim(); }
    catch { return null; }
  };
  const head = git(["rev-parse", "HEAD"]);
  const count = git(["rev-list", "--count", "HEAD"]);
  return { head, shortHead: head ? head.slice(0, 7) : null, commitCount: count == null ? null : Number(count) };
}

function collectSignals() {
  const now = Date.now();
  const dirs = {};
  let newest = null;
  for (const d of WATCH_DIRS) {
    const n = newestUnder(join(ROOT, d));
    dirs[d] = n ? { file: n.path.slice(ROOT.length + 1), mtime: iso(n.mtimeMs) } : null;
    if (n && (!newest || n.mtimeMs > newest.mtimeMs)) newest = n;
  }
  let hook = null;
  try {
    for (const f of readdirSync(HOOK_STATE_DIR)) {
      const p = join(HOOK_STATE_DIR, f);
      let st; try { st = statSync(p); } catch { continue; }
      if (st.isFile() && (!hook || st.mtimeMs > hook.mtimeMs)) hook = { file: f, mtimeMs: st.mtimeMs };
    }
  } catch {}

  const stateText = readText(STATE_JSON);
  const state = safeParse(stateText);
  let stateMtime = null; try { stateMtime = statSync(STATE_JSON).mtimeMs; } catch {}

  const runText = readText(RUN_STATE);
  const run = safeParse(runText);
  let runMtime = null; try { runMtime = statSync(RUN_STATE).mtimeMs; } catch {}

  const signals = {
    collectedAt: iso(now),
    newestSource: newest ? { file: newest.path.slice(ROOT.length + 1), mtimeMs: newest.mtimeMs, mtime: iso(newest.mtimeMs) } : null,
    newestByDir: dirs,
    git: gitSignals(),
    hookState: hook ? { file: hook.file, mtimeMs: hook.mtimeMs, mtime: iso(hook.mtimeMs) } : null,
    stateJson: state ? { mtimeMs: stateMtime, mtime: iso(stateMtime), sha: sha(stateText), phase: state.phase, currentTask: state.currentTask, lastGreenCommit: state.lastGreenCommit, gates: state.gates } : { mtimeMs: stateMtime, mtime: iso(stateMtime), sha: sha(stateText), missing: true },
    runState: run ? { mtimeMs: runMtime, mtime: iso(runMtime), phase: run.phase ?? null, status: run.status ?? null, stepRunning: run.stepRunning ?? null, consecutiveFailures: run.consecutiveFailures ?? 0, backoffUntil: run.backoffUntil ?? null } : { mtimeMs: runMtime, mtime: iso(runMtime), missing: true },
  };
  return { signals, state, run, runMtime, stateMtime, hook, newest, gitInfo: signals.git };
}
function safeParse(s) { if (s == null) return null; try { return JSON.parse(s); } catch { return null; } }

// Fingerprint of everything that proves forward movement (not bookkeeping fields).
function fingerprint(sig) {
  return JSON.stringify({
    src: sig.newestSource ? [sig.newestSource.file, sig.newestSource.mtimeMs] : null,
    git: sig.git ? [sig.git.head, sig.git.commitCount] : null,
    hook: sig.hookState ? [sig.hookState.file, sig.hookState.mtimeMs] : null,
    state: [sig.stateJson.mtimeMs, sig.stateJson.sha],
    // run-state mtime/backoff/recovery counters are mutated by watchguard itself -> excluded from movement proof
    run: [sig.runState.phase, sig.runState.status, sig.runState.stepRunning, sig.runState.consecutiveFailures],
  });
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (e) { return e.code === "EPERM"; }
}

function acquireLock(opt) {
  if (opt.dryRun) return { held: false, skipped: true, reason: "dry-run" };
  ensureDir(WORKFLOW_DIR);
  const tryCreate = () => {
    const fd = openSync(LOCK_FILE, "wx");
    try { writeFileSync(fd, JSON.stringify({ pid: process.pid, startedAt: iso(Date.now()) })); } finally { closeSync(fd); }
  };
  try { tryCreate(); return { held: true }; } catch (e) {
    if (e.code !== "EEXIST") throw e;
    const existing = safeParse(readText(LOCK_FILE));
    if (existing && pidAlive(existing.pid)) return { held: false, reason: `another watchguard instance is running (pid ${existing.pid})` };
    // Stale lock from a dead process: replace it once.
    try { unlinkSync(LOCK_FILE); } catch {}
    try { tryCreate(); return { held: true, replacedStale: true }; }
    catch { return { held: false, reason: "lock race lost to another instance" }; }
  }
}
function releaseLock() { try { unlinkSync(LOCK_FILE); } catch {} }

// Evaluate one check. Pure except for returned decisions; callers persist.
function evaluate(ctx, prev, opt, now) {
  const { signals, run } = ctx;
  const fp = fingerprint(signals);
  const firstEver = !prev || !prev.fingerprint;
  const moved = prev && prev.fingerprint ? fp !== prev.fingerprint : null;
  const runState = { ...run, ...(run || {}) };
  if (run) {
    if (runState.pid == null) runState.pid = run.pid ?? null;
    if (runState.waitingForOwner == null) runState.waitingForOwner = run.waitingForOwner ?? false;
  } else { runState.pid = null; runState.waitingForOwner = false; }
  const status = String(runState.status || "unknown").toLowerCase();
  const stepRunning = runState.stepRunning === true;
  const phase = runState.phase || "unknown";
  const stallMs = opt.stallMinutes * 60 * 1000;
  const startedAtMs = Date.parse(runState.startedAt || "") || null;
  const prevMovement = prev && prev.lastMovementAt ? Date.parse(prev.lastMovementAt) : 0;
  let lastMovementAtMs = prevMovement;
  if (!prevMovement) lastMovementAtMs = now;              // first check: baseline starts now
  if (moved) lastMovementAtMs = now;                      // signal moved since last check
  if (firstEver) lastMovementAtMs = Date.parse(runState.startedAt || "") || now;   // baseline: run start counts as last movement
  if (startedAtMs && startedAtMs > lastMovementAtMs) lastMovementAtMs = startedAtMs;
  const idleMs = Math.max(0, now - lastMovementAtMs);
  const backoffUntilMs = Date.parse(runState.backoffUntil || "") || 0;
  const inGrace = backoffUntilMs > now;

  // --- verdict ---
  let verdict, reason;
  const finished = ["done", "complete", "completed", "finished", "succeeded", "stopped", "blocked", "halted"].includes(status);
  const waiting = ["waiting", "waiting_owner", "waiting-owner", "paused", "needs_owner"].includes(status) || runState.waitingForOwner === true;
  const pidDead = runState.pid != null && !pidAlive(runState.pid);
  if (status === "dead") { verdict = "DEAD"; reason = "run-state marks run dead"; }
  else if (pidDead && !finished && !waiting) { verdict = "DEAD"; reason = `run process pid ${runState.pid} is gone without a final report`; }
  else if (finished) { verdict = "WAITING"; reason = `run status is ${status} (no live step; not a stall)`; }
  else if (waiting) { verdict = "WAITING"; reason = "awaiting owner input — not a stall"; }
  else if (!run) { verdict = "WAITING"; reason = ".workflow/run-state.json missing; waiting for run state"; }
  else if (moved === true) { verdict = "ALIVE"; reason = "signal moved since last check"; }
  else if (stepRunning && idleMs < stallMs) { verdict = "ALIVE"; reason = `step claims running; ${Math.round(idleMs / 1000)}s since last movement (< ${opt.stallMinutes}m stall window)`; }
  else if (stepRunning && inGrace) { verdict = "WAITING"; reason = `recovery grace window until ${runState.backoffUntil} (not a new attempt)`; }
  else if (stepRunning && idleMs >= stallMs) { verdict = "STALLED"; reason = `no signal movement for ${Math.round(idleMs / 60000)}m (>= ${opt.stallMinutes}m) while stepRunning=true`; }
  else if (inGrace) { verdict = "WAITING"; reason = `recovery grace window until ${runState.backoffUntil} (not a new attempt)`; }
  else { verdict = "WAITING"; reason = "no step claims running and nothing moved"; }

  // --- hard caps (always evaluated) ---
  const breaches = [];
  if (startedAtMs && now - startedAtMs >= CAPS.wallClockHours * 3600 * 1000) {
    breaches.push({ cap: "wall-clock", detail: `run started ${iso(startedAtMs)}; ${((now - startedAtMs) / 3600000).toFixed(1)}h >= ${CAPS.wallClockHours}h` });
  }
  if (Number(runState.tokenBudgetUsd) > 0 && Number(runState.tokenSpendUsd) >= Number(runState.tokenBudgetUsd)) {
    breaches.push({ cap: "token-budget", detail: `tokenSpendUsd $${runState.tokenSpendUsd} >= tokenBudgetUsd $${runState.tokenBudgetUsd}` });
  }
  if (Number(runState.consecutiveFailures) >= CAPS.consecutiveGateFailures) {
    breaches.push({ cap: "gate-failures", detail: `${runState.consecutiveFailures} consecutive gate failures in phase ${phase} >= ${CAPS.consecutiveGateFailures}` });
  }
  const recoveriesByPhase = (runState.recoveriesByPhase && typeof runState.recoveriesByPhase === "object") ? runState.recoveriesByPhase : {};
  const phaseRecoveries = Number(recoveriesByPhase[phase] || 0);
  const totalRecoveries = Number(runState.totalRecoveries || 0);

  // --- recovery ladder for STALLED ---
  let recovery = null;
  const newRunState = { ...runState };
  if (verdict === "STALLED" && breaches.length === 0) {
    if (phaseRecoveries >= CAPS.perPhaseRecoveries) {
      breaches.push({ cap: "recoveries-per-phase", detail: `phase ${phase} already used ${phaseRecoveries}/${CAPS.perPhaseRecoveries} recoveries` });
    } else if (totalRecoveries >= CAPS.totalRecoveries) {
      breaches.push({ cap: "total-recoveries", detail: `run already used ${totalRecoveries}/${CAPS.totalRecoveries} total recoveries` });
    } else {
      const nextByPhase = { ...recoveriesByPhase, [phase]: phaseRecoveries + 1 };
      const backoffUntil = new Date(now + GRACE_MS).toISOString();
      newRunState.recoveriesByPhase = nextByPhase;
      newRunState.totalRecoveries = totalRecoveries + 1;
      newRunState.backoffUntil = backoffUntil;
      newRunState.lastVerdict = verdict;
      recovery = { attempt: phaseRecoveries + 1, phaseRecoveries: phaseRecoveries + 1, totalRecoveries: totalRecoveries + 1, backoffUntil, step: "grace-window +10m; check provider/backoff logs before inspecting the biggest-context agent" };
    }
  }

  // Autoloop rule: cap breaches never stop the loop; they trigger a strategy change + checkpoint note.
  const shouldHalt = false;
  const strategyChange = breaches.length > 0;
  return { verdict, reason, moved, idleMs, lastMovementAt: iso(lastMovementAtMs), fingerprint: fp, phase, status, stepRunning, phaseRecoveries, totalRecoveries, recovery, breaches, shouldHalt, strategyChange, newRunState };
}

function verdictEmoji(v) { return { ALIVE: "🟢", WAITING: "🟡", STALLED: "🟠", DEAD: "🔴" }[v] || "⚪"; }

function humanCard(now, ctx, ev, opt) {
  const s = ctx.signals;
  const st = ctx.state || {};
  const head = s.git && s.git.shortHead ? s.git.shortHead : "unknown";
  const lines = [
    `## Watchguard card — ${iso(now)}`,
    "",
    `- Verdict: **${ev.verdict}** — ${ev.reason}`,
    `- Phase: ${ev.phase} (status=${ev.status}, stepRunning=${ev.stepRunning}); run started ${ctx.run && ctx.run.startedAt ? ctx.run.startedAt : "unknown"}`,
    `- Newest source mtime: ${s.newestSource ? s.newestSource.mtime + " (" + s.newestSource.file + ")" : "none"}`,
    `- Git: HEAD ${head} (${s.git && s.git.commitCount != null ? s.git.commitCount : "?"} commits)`,
    `- Hook-state: ${s.hookState ? s.hookState.mtime + " (" + s.hookState.file + ")" : "none"}`,
    `- STATE.json: phase=${st.phase ?? "?"}, currentTask=${st.currentTask ?? "?"}, lastGreenCommit=${st.lastGreenCommit ? String(st.lastGreenCommit).slice(0, 7) : "?"}`,
    `- Run-state: phase=${s.runState.phase}, status=${s.runState.status}, stepRunning=${s.runState.stepRunning}, consecutiveFailures=${s.runState.consecutiveFailures}, backoffUntil=${s.runState.backoffUntil ?? "none"}`,
    `- Movement: moved=${ev.moved === null ? "baseline (first check)" : ev.moved}, idle=${Math.round(ev.idleMs / 60000)}m, lastMovementAt=${ev.lastMovementAt}`,
    `- Recoveries: ${ev.totalRecoveries} total; ${ev.phaseRecoveries} in ${ev.phase} (caps: ${CAPS.perPhaseRecoveries}/phase, ${CAPS.totalRecoveries} total)`,
    `- Spend: $${ctx.run && ctx.run.tokenSpendUsd != null ? ctx.run.tokenSpendUsd : "?"} / $${ctx.run && ctx.run.tokenBudgetUsd != null ? ctx.run.tokenBudgetUsd : "?"}`,
    `- Caps: ${CAPS.wallClockHours}h wall clock, ${CAPS.consecutiveGateFailures} consecutive gate failures`,
  ];
  if (ev.recovery) lines.push(`- Recovery: attempt ${ev.recovery.attempt}/${CAPS.perPhaseRecoveries} for ${ev.phase}; total ${ev.recovery.totalRecoveries}/${CAPS.totalRecoveries}; backoffUntil ${ev.recovery.backoffUntil}; ladder step: ${ev.recovery.step}`);
  if (ev.breaches.length) lines.push(`- CAP BREACH: ${ev.breaches.map(b => `${b.cap}: ${b.detail}`).join("; ")}`);
  return lines.join("\n");
}

function blockedEntry(now, ctx, ev) {
  const s = ctx.signals;
  const r = ctx.run || {};
  const breach = ev.breaches.map(b => `${b.cap} — ${b.detail}`).join("; ");
  return [
    "",
    `## ${iso(now).slice(0, 16).replace("T", " ")}Z — watchguard halt (phase ${ev.phase})`,
    `- Phase / task: ${ev.phase} / ${r.status ?? "unknown"} (runId ${r.runId ?? "unknown"})`,
    `- Exact command: \`node scripts/watchguard.mjs --once${ctx.opt.stallMinutes !== 30 ? ` --stall-minutes ${ctx.opt.stallMinutes}` : ""}\``,
    `- Full error: watchguard cap breach — ${breach}; verdict ${ev.verdict} (${ev.reason})`,
    `- Last signals: newest source ${s.newestSource ? s.newestSource.mtime + " " + s.newestSource.file : "none"}; git HEAD ${s.git && s.git.head ? s.git.head.slice(0, 7) : "?"} (${s.git && s.git.commitCount}); hook-state ${s.hookState ? s.hookState.mtime + " " + s.hookState.file : "none"}; STATE.json phase ${ctx.state && ctx.state.phase ? ctx.state.phase : "?"}; consecutiveFailures ${r.consecutiveFailures ?? 0}; recoveries total ${ev.totalRecoveries} (${ev.phase}: ${ev.phaseRecoveries}); spend $${r.tokenSpendUsd ?? 0}/$${r.tokenBudgetUsd ?? 0}; idle ${Math.round(ev.idleMs / 60000)}m`,
    `- Hypothesis: watchguard halted the run to prevent an infinite loop; the cap above was reached. Owner action: inspect logs/watchguard.jsonl + logs/watchguard.md, fix the cause (provider/backoff, context bloat, gate failures), reset the cap counters in .workflow/run-state.json and start a fresh run.`,
    "",
  ].join("\n");
}

function writeCard(now, ctx, ev, opt) {
  if (opt.dryRun) return false;
  ensureDir(LOG_DIR);
  const card = humanCard(now, ctx, ev, opt);
  if (!existsSync(CARD_MD)) {
    writeFileSync(CARD_MD, ["# Watchguard log", "", "Hourly summary cards from scripts/watchguard.mjs (heartbeat JSONL: logs/watchguard.jsonl).", ""].join("\n"));
  }
  appendFileSync(CARD_MD, card + "\n\n");
  return true;
}

function runCheck(opt, state, { loopMode = false } = {}) {
  const now = Date.now();
  const ctx = collectSignals();
  const ev = evaluate(ctx, state, opt, now);
  ctx.opt = opt;
  const heartbeat = {
    ts: iso(now),
    verdict: ev.verdict,
    reason: ev.reason,
    signals: {
      newestSourceMtime: ctx.signals.newestSource ? ctx.signals.newestSource.mtime : null,
      newestSourceFile: ctx.signals.newestSource ? ctx.signals.newestSource.file : null,
      gitHead: ctx.signals.git ? ctx.signals.git.head : null,
      gitCommitCount: ctx.signals.git ? ctx.signals.git.commitCount : null,
      hookStateMtime: ctx.signals.hookState ? ctx.signals.hookState.mtime : null,
      hookStateFile: ctx.signals.hookState ? ctx.signals.hookState.file : null,
      stateJson: ctx.signals.stateJson ? { phase: ctx.signals.stateJson.phase ?? null, lastGreenCommit: ctx.signals.stateJson.lastGreenCommit ?? null, mtime: ctx.signals.stateJson.mtime, sha: ctx.signals.stateJson.sha } : null,
      runState: { phase: ctx.signals.runState.phase ?? null, status: ctx.signals.runState.status ?? null, stepRunning: ctx.signals.runState.stepRunning ?? null, consecutiveFailures: ctx.signals.runState.consecutiveFailures ?? 0, backoffUntil: ctx.signals.runState.backoffUntil ?? null },
    },
    moved: ev.moved,
    idleMinutes: Math.round(ev.idleMs / 60000),
    recovery: ev.recovery,
    breaches: ev.breaches,
  };

  // 1) Heartbeat + persistent watch state.
  if (!opt.dryRun) {
    ensureDir(LOG_DIR); ensureDir(WORKFLOW_DIR);
    appendFileSync(JSONL, JSON.stringify(heartbeat) + "\n");
  }
  const nextState = {
    fingerprint: ev.fingerprint,
    lastMovementAt: ev.lastMovementAt,
    lastCardAt: state.lastCardAt || null,
    lastVerdict: ev.verdict,
    updatedAt: iso(now),
  };

  // 2) Hourly summary card.
  const lastCard = state.lastCardAt ? Date.parse(state.lastCardAt) : 0;
  let cardWritten = false;
  if (now - lastCard >= HOURLY_MS || !state.lastCardAt) {
    cardWritten = writeCard(now, ctx, ev, opt);
    nextState.lastCardAt = iso(now);
  }

  // 3) Recovery + cap breach => strategy-change checkpoint, NEVER a full stop / BLOCKED entry.
  let halted = false;
  if (ev.recovery) {
    if (!opt.dryRun) writeFileSync(RUN_STATE, JSON.stringify(ev.newRunState, null, 2) + "\n");
  }
  if (ev.strategyChange) {
    const lastAdvice = state.lastStrategyAt ? Date.parse(state.lastStrategyAt) : 0;
    if (!opt.noWrite && !opt.dryRun && (now - lastAdvice >= 30 * 60 * 1000)) {
      const advice = [
        "",
        `## Watchguard strategy-change checkpoint — ${iso(now)}`,
        "",
        `- Caps reached: ${ev.breaches.map(b => b.cap + " (" + b.detail + ")").join("; ")}`,
        `- Verdict: ${ev.verdict} (${ev.reason}); phase=${ev.phase}`,
        "- Rule: do NOT full-stop and do NOT add machine-fixable items to BLOCKED.md. Record a checkpoint, switch to a different approach (fresh agent / different tool / different architecture), and keep other eligible work moving.",
        "- Recovery attempts remain counted; if a strategy keeps failing 3 times, replace the approach instead of repeating it.",
        ""
      ].join("\n");
      appendFileSync(CARD_MD, advice);
      nextState.lastStrategyAt = iso(now);
      console.log("   STRATEGY CHANGE: cap reached — checkpoint written to logs/watchguard.md; loop continues with different approach (no full stop)");
    }
  }
  if (!opt.dryRun) writeFileSync(WATCH_STATE, JSON.stringify(nextState, null, 2) + "\n");

  // 4) Human output.
  console.log(`${verdictEmoji(ev.verdict)} [${iso(now)}] ${ev.verdict} — ${ev.reason}`);
  console.log(`   phase=${ev.phase} status=${ev.status} stepRunning=${ev.stepRunning} moved=${ev.moved === null ? "baseline" : ev.moved} idle=${Math.round(ev.idleMs / 60000)}m`);
  console.log(`   newest=${ctx.signals.newestSource ? ctx.signals.newestSource.mtime + " " + ctx.signals.newestSource.file : "none"} git=${ctx.signals.git && ctx.signals.git.shortHead || "?"}/${ctx.signals.git && (ctx.signals.git.commitCount ?? "?")} hook=${ctx.signals.hookState ? ctx.signals.hookState.mtime : "none"}`);
  console.log(`   recoveries total=${ev.totalRecoveries} phase=${ev.phaseRecoveries}/${CAPS.perPhaseRecoveries} failures=${ctx.signals.runState.consecutiveFailures ?? 0} spend=${ctx.run && (ctx.run.tokenSpendUsd ?? "?")}/${ctx.run && (ctx.run.tokenBudgetUsd ?? "?")}${ev.recovery ? " backoffUntil=" + ev.recovery.backoffUntil : ""}`);
  if (cardWritten) console.log(`   hourly card appended to logs/watchguard.md`);
  if (opt.dryRun) console.log(`   (dry-run: no files written)`);
  if (ev.strategyChange) {
    console.log(`   CAP NOTE: ${ev.breaches.map(b => b.cap + " — " + b.detail).join("; ")} (strategy-change required, loop continues)`);
  }
  return { ev, halted, nextState, loopMode };
}

function readWatchState() { return readJson(WATCH_STATE) || {}; }

const HELP = `Usage: node scripts/watchguard.mjs [options]
  --once                   run a single check (default)
  --loop                   keep checking forever; cap breaches write a strategy-change note (never halt)
  --interval-seconds <N>   loop interval in seconds (default 300)
  --stall-minutes <N>      no-movement window before STALLED (default 30)
  --dry-run                print verdict only; write nothing (no lock, no logs, no BLOCKED)
  --no-write               on cap breach do not append the strategy-change note`;

function main() {
  let opt;
  try { opt = parseArgs(process.argv.slice(2)); } catch (e) { console.error(String(e.message || e)); process.exit(2); }
  if (opt.help) { console.log(HELP); return; }
  const lock = acquireLock(opt);
  if (lock.held === false && !lock.skipped) { console.error(`watchguard: ${lock.reason}; exiting`); process.exit(0); }
  const cleanup = () => { if (lock.held) releaseLock(); };
  process.on("exit", cleanup);
  process.on("SIGINT", () => { cleanup(); process.exit(130); });
  process.on("SIGTERM", () => { cleanup(); process.exit(143); });

  const state = readWatchState();
  const first = runCheck(opt, state, { loopMode: opt.loop });
  if (!opt.loop) { cleanup(); process.exit(0); }
  let current = first.nextState;
  const tick = () => {
    try {
      const r = runCheck(opt, current, { loopMode: true });
      current = r.nextState;
    } catch (e) { console.error(`watchguard check failed: ${e && e.stack || e}`); }
  };
  if (!opt.dryRun && !existsSync(WATCH_STATE)) writeFileSync(WATCH_STATE, JSON.stringify(current, null, 2) + "\n");
  setInterval(tick, opt.intervalSeconds * 1000);
}

main();
