#!/usr/bin/env node
// Blood IDM — live progress viewer for the running workflow.
//
// Why this exists: the workflow card only shows phase-level steps and the
// script's own log() lines. During a long single-subagent step (hours) the
// card looks frozen even though the subagent is actively editing files. This
// script reads the signals that DO update — the agent harness's hook-status /
// hook-state files, repo file mtimes, git and STATE.json — and redraws them.
//
// Usage:
//   node scripts/watch-progress.mjs              # live, refreshes every 3s
//   node scripts/watch-progress.mjs --once       # one snapshot
//   node scripts/watch-progress.mjs --interval 5 --run dwfrun-...
//
// Read-only: never writes or changes anything.

import { execFileSync } from "node:child_process";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const argv = process.argv.slice(2);
const once = argv.includes("--once");
const getArg = (name, fallback) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] !== undefined ? argv[i + 1] : fallback;
};
const RUN = getArg("--run", "dwfrun-4dc57bf2-3f1d-43ca-97ca-0a4cd40b27f7");
const INTERVAL_MS = Math.max(1, Number(getArg("--interval", "3")) || 3) * 1000;
const ROOT = process.cwd();
const HOOK_STATE = join(ROOT, ".mimosa", "hook-state");
const HOOK_STATUS = join(ROOT, ".mimosa", "hook-status");
const SKIP = new Set([".git", ".blood", "node_modules", ".mimosa", ".zcode"]);

const tty = process.stdout.isTTY;
const paint = (code, s) => (tty ? `\x1b[${code}m${s}\x1b[0m` : s);
const dim = (s) => paint("2", s);
const bold = (s) => paint("1", s);
const cyan = (s) => paint("36", s);
const green = (s) => paint("32", s);
const yellow = (s) => paint("33", s);

function ago(ms) {
  if (!ms) return "—";
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000));
  if (s < 60) return `${s}s আগে`;
  const m = Math.round(s / 60);
  if (m < 60) return `${m}m আগে`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m আগে`;
}

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch {
    return null;
  }
}

function safeList(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

// Actor ids are what the session files carry; these labels map the ones this
// run uses so the screen says who is working, not just an opaque id.
const LABELS = [
  [/hole_2a998f3c_actor_1_1/, "Blood কোর ইঞ্জিনিয়ার"],
  [/-actor_1_1(\.|$)/, "সেটআপ ইঞ্জিনিয়ার"],
  [/-actor_2_1(\.|$)/, "লোগো ডিজাইনার"],
  [/-actor_3_\d+/, "IDM বিশ্লেষক দল"],
  [/-actor_4_1/, "Clean-room রিভিউয়ার"],
  [/-actor_5_\d+/, "স্পেক লেখক দল"],
  [/-actor_6_1/, "টেস্ট প্ল্যান লেখক"],
  [/-actor_7_1/, "Blood ইঞ্জিনিয়ার (spike)"],
];
function actorLabel(sessionId) {
  for (const [re, name] of LABELS) {
    if (re.test(sessionId)) return name;
  }
  return sessionId;
}

function activeSessions() {
  const map = new Map();
  for (const f of safeList(HOOK_STATUS)) {
    if (!f.includes(RUN) || !f.endsWith(".json")) continue;
    const j = readJson(join(HOOK_STATUS, f));
    if (!j || !j.sessionId) continue;
    map.set(j.sessionId, {
      sessionId: j.sessionId,
      tool: j.toolName || j.event || "",
      file: j.file || "",
      at: Date.parse(j.recordedAt) || 0,
    });
  }
  for (const f of safeList(HOOK_STATE)) {
    if (!f.includes(RUN) || !f.endsWith(".json") || f.endsWith(".continue.json")) continue;
    const sid = f.slice(0, -".json".length);
    const j = readJson(join(HOOK_STATE, f));
    const at = j && j.updatedAt ? Date.parse(j.updatedAt) : 0;
    const cur = map.get(sid) || { sessionId: sid, tool: "", file: "", at: 0 };
    cur.at = Math.max(cur.at, at);
    map.set(sid, cur);
  }
  return [...map.values()].sort((a, b) => b.at - a.at);
}

function walk(dir, out) {
  let entries = [];
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }
  for (const e of entries) {
    const full = join(dir, e.name);
    if (e.isDirectory()) {
      if (!SKIP.has(e.name)) walk(full, out);
    } else if (e.isFile()) {
      try {
        const st = statSync(full);
        out.push({ path: relative(ROOT, full).replaceAll("\\", "/"), m: st.mtimeMs, s: st.size });
      } catch {
        // file vanished between readdir and stat — ignore
      }
    }
  }
}

function engineStats(files) {
  const blood = files.filter((f) => f.path.startsWith("engine/") && f.path.endsWith(".blood"));
  let lines = 0;
  for (const f of blood) {
    try {
      lines += readFileSync(join(ROOT, f.path), "utf8").split("\n").length;
    } catch {
      // ignore unreadable
    }
  }
  return { count: blood.length, lines };
}

function gitInfo() {
  try {
    // execFileSync (not execSync): Windows would let cmd.exe eat the `%…` placeholders.
    const last = execFileSync("git", ["log", "-1", "--format=%h|%ct|%s"], { encoding: "utf8" }).trim();
    const commits = Number(execFileSync("git", ["rev-list", "--count", "HEAD"], { encoding: "utf8" }).trim());
    const [hash, ct, ...rest] = last.split("|");
    return { hash, when: ago(Number(ct) * 1000), subject: rest.join("|"), commits };
  } catch {
    return null;
  }
}

const firstPaths = new Map();
let prev = null;

function render() {
  const now = Date.now();
  const files = [];
  walk(ROOT, files);

  if (!firstPaths.size) {
    for (const f of files) firstPaths.set(f.path, f.m);
  }
  const touchedNow = new Set();
  if (prev) {
    for (const f of files) if (prev.get(f.path) !== f.m) touchedNow.add(f.path);
  }

  const sessions = activeSessions();
  const recent = files
    .filter((f) => now - f.m < 10 * 60 * 1000 || touchedNow.has(f.path))
    .sort((a, b) => b.m - a.m)
    .slice(0, 12);
  const eng = engineStats(files);
  const git = gitInfo();
  const state = readJson(join(ROOT, "STATE.json"));
  const clock = new Date().toLocaleTimeString("en-GB");

  const out = [];
  out.push(cyan(bold(`━━━ Blood IDM — লাইভ প্রগ্রেস ━━━  ${clock}`)));
  out.push(dim(`run ${RUN}${once ? "" : ` · প্রতি ${INTERVAL_MS / 1000}s রিফ্রেশ · Ctrl+C থামায়`}`));
  out.push("");

  out.push(bold("▶ এখন কে কাজ করছে"));
  if (sessions.length === 0) {
    out.push("  " + yellow("কোনো সেশন-আইডি ফাইল পাওয়া যায়নি (.mimosa/hook-status দেখুন)"));
  } else {
    sessions.slice(0, 4).forEach((s, i) => {
      const mark = i === 0 ? green("●") : dim("○");
      const act = s.tool ? `${s.tool}${s.file ? " → " + s.file : ""}` : "কাজ চলছে";
      const stale = now - s.at > 15 * 60 * 1000 ? yellow(" (১৫+ মিনিট কোনো টুল-ইভেন্ট নেই — মডেল রিপ্লাই/রিট্রাই চলতে পারে)") : "";
      out.push(`  ${mark} ${bold(actorLabel(s.sessionId))} — ${act}  ${dim("(" + ago(s.at) + ")")}${stale}`);
      if (i === 0) out.push(dim(`     ${s.sessionId}`));
    });
  }
  out.push("");

  out.push(bold(`▶ শেষ ১০ মিনিটে বদলানো ফাইল${recent.length ? " (" + recent.length + ")" : ""}`));
  if (recent.length === 0) {
    out.push("  " + dim("কোনো ফাইল বদলায়নি"));
  } else {
    for (const f of recent) {
      const isNew = touchedNow.has(f.path);
      const time = new Date(f.m).toLocaleTimeString("en-GB");
      out.push(`  ${time}  ${isNew ? green("✚") : " "} ${f.path}  ${dim(f.s.toLocaleString() + " B")}`);
    }
  }
  out.push("");

  out.push(bold("▶ Git · STATE · ইঞ্জিন"));
  if (git) out.push(`  HEAD ${git.hash}  “${git.subject}”  ${dim("(" + git.when + ", মোট " + git.commits + " commit)")}`);
  if (state) {
    const gates = state.gates ? Object.entries(state.gates).map(([k, v]) => `${k}=${v}`).join("  ") : "";
    out.push(`  STATE: phase=${state.phase || "?"}  ${gates}`);
  }
  out.push(`  engine/: ${eng.count} টি .blood ফাইল, ${eng.lines.toLocaleString()} লাইন`);

  if (tty) process.stdout.write("\x1b[2J\x1b[H");
  process.stdout.write(out.join("\n") + "\n");

  for (const f of files) firstPaths.set(f.path, f.m);
  prev = new Map(files.map((f) => [f.path, f.m]));
}

render();
if (!once) {
  setInterval(render, INTERVAL_MS);
}
