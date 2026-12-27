// PH full test matrix (AGENT.md §3 PH, tests/TEST-PLAN.md): one command runs every
// check and writes logs/full-matrix.md (exact command, exit code, brief output, total time).
// Usage: node scripts/full-matrix.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_DIR = path.join(ROOT, 'logs');
const OUT = path.join(OUT_DIR, 'full-matrix.md');
const TIMEOUT_MS = 600_000;

// `cmd` is the exact command line shown in the log; `.cmd` wrappers go through cmd.exe.
const STEPS = [
  { key: 'check', name: 'blood check', cmd: 'blood check' },
  { key: 'native', name: 'native blood test (cold)', cmd: 'cmd /c scripts\\native.cmd test' },
  { key: 'nmh', name: 'nmh tests', cmd: 'cmd /c scripts\\native.cmd test nmh' },
  { key: 'ui', name: 'ui tests', cmd: 'node --test ui/tests' },
  { key: 'ext', name: 'ext tests', cmd: 'node --test ext/tests' },
  { key: 'extlint', name: 'ext lint', cmd: 'node ext/scripts/lint.mjs' },
  { key: 'extbuild', name: 'ext build', cmd: 'node ext/scripts/build.mjs' },
  { key: 'spike', name: 'spike tests', cmd: 'cmd /c scripts\\native.cmd test spike' },
  { key: 'fuzz', name: 'nmh fuzz (blood test --fuzz 50 nmh)', cmd: 'cmd /c scripts\\native.cmd test --fuzz 50 nmh' },
  { key: 'acl', name: 'api.json ACL regression (elevated engine -> de-elevated reader)', cmd: 'pwsh -NoProfile -File tests/acl_regression.ps1 -Engine build\\BloodIDM.exe', timeoutMs: 300_000 },
  { key: 'firefox', name: 'firefox runtime takeover (5 sites)', cmd: 'node scripts/firefox-runtime.mjs', timeoutMs: 900_000 },
  { key: 'pdgate', name: 'pd-gate (1 GiB HTTP + TLS e2e)', cmd: 'cmd /c scripts\\pd-gate.cmd', timeoutMs: 900_000 },
];

function parseCmd(cmd) {
  if (cmd.startsWith('cmd /c ')) return { file: 'cmd.exe', args: ['/d', '/s', '/c', cmd.slice(7)] };
  const [file, ...args] = cmd.split(' ');
  return { file, args };
}

const ANSI = /\x1b\[[0-9;]*[A-Za-z]/g;
function brief(step, raw) {
  const lines = raw.replace(ANSI, '').replace(/\r/g, '').split('\n').filter((l) => l.trim() !== '');
  let picked;
  if (step.key === 'pdgate') {
    const i = lines.findIndex((l) => l.startsWith('## Summary'));
    picked = i >= 0 ? lines.slice(i) : lines.slice(-20);
  } else if (step.key === 'firefox' || step.key === 'acl') {
    picked = lines.slice(-14);
  } else if (step.key === 'fuzz') {
    picked = lines.filter((l) => /^(bloodidm\.nmh\.fuzz|ok |failed |refused )|\b(pass|gap|fail) cases=/.test(l.trim()));
    if (picked.length === 0) picked = lines.slice(-15);
  } else {
    picked = lines.slice(-20);
  }
  const text = picked.join('\n');
  return text.length > 4000 ? text.slice(0, 4000) + '\n… (truncated)' : text;
}

function metric(step, raw, code) {
  const s = raw.replace(ANSI, '').replace(/\r/g, '');
  if (step.key === 'check') return code === 0 ? 'ok: check' : 'check failed';
  if (step.key === 'ui' || step.key === 'ext') {
    const pass = /ℹ pass (\d+)/.exec(s);
    const fail = /ℹ fail (\d+)/.exec(s);
    const tests = /ℹ tests (\d+)/.exec(s);
    return tests ? `tests ${tests[1]}, pass ${pass ? pass[1] : '?'}, fail ${fail ? fail[1] : '?'}` : `exit ${code}`;
  }
  if (step.key === 'extbuild') return s.split('\n').filter((l) => l.startsWith('built ')).join(', ') || `exit ${code}`;
  if (step.key === 'pdgate') {
    const overall = /\*\*Overall gate: [^\n*]+\*\*/.exec(s);
    const wall = /Total wall time: [^\n]+/.exec(s);
    return [overall ? overall[0] : 'no overall line', wall ? wall[0] : ''].filter(Boolean).join('; ');
  }
  if (step.key === 'firefox') {
    const g3 = /G3 PASS \{[^\n]+/.exec(s);
    return g3 ? g3[0] : (code === 0 ? 'PASS' : 'exit ' + code);
  }
  if (step.key === 'acl') {
    return code === 0 ? 'PASS (regression + negative control)' : 'exit ' + code;
  }
  const ok = /ok listed=\d+ picked=\d+ executed=\d+ passed=\d+ failed=\d+[^\n]*/.exec(s);
  return ok ? ok[0] : `exit ${code}`;
}

const started = Date.now();
const results = [];
for (const step of STEPS) {
  const { file, args } = parseCmd(step.cmd);
  const t0 = Date.now();
  const res = spawnSync(file, args, {
    cwd: ROOT,
    encoding: 'utf8',
    timeout: step.timeoutMs || TIMEOUT_MS,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, MSYS_NO_PATHCONV: '1' },
  });
  const duration = (Date.now() - t0) / 1000;
  const code = res.error ? 124 : res.status === null ? 1 : res.status;
  const raw = `${res.stdout || ''}${res.stderr || ''}`;
  const rec = {
    step,
    code,
    duration,
    output: res.error ? `spawn error: ${res.error.message}\n${raw}` : raw,
  };
  results.push(rec);
  const status = code === 0 ? 'PASS' : 'FAIL';
  console.log(`[${status}] ${step.name} (exit ${code}, ${duration.toFixed(1)} s) — ${metric(step, raw, code)}`);
}

const total = (Date.now() - started) / 1000;
const failed = results.filter((r) => r.code !== 0);
const lines = [];
lines.push('# Blood IDM — Full Test Matrix (PH)');
lines.push('');
lines.push(`- Generated: ${new Date().toISOString()}`);
lines.push(`- Host: ${process.platform} ${process.arch}, node ${process.version}`);
lines.push(`- Command: \`node scripts/full-matrix.mjs\``);
lines.push(`- Total time: ${total.toFixed(1)} s`);
lines.push(`- Result: ${failed.length === 0 ? 'PASS' : 'FAIL'} (${results.length - failed.length}/${results.length} steps exit 0)`);
lines.push('');
lines.push('| # | Step | Exact command | Exit | Time | Result |');
lines.push('|---|---|---|---|---|---|');
results.forEach((r, i) => {
  lines.push(`| ${i + 1} | ${r.step.name} | \`${r.step.cmd}\` | ${r.code} | ${r.duration.toFixed(1)} s | ${metric(r.step, r.output, r.code)} |`);
});
lines.push('');
results.forEach((r, i) => {
  lines.push(`## ${i + 1}. ${r.step.name}`);
  lines.push('');
  lines.push(`- Command: \`${r.step.cmd}\``);
  lines.push(`- Exit code: ${r.code}`);
  lines.push(`- Time: ${r.duration.toFixed(1)} s`);
  lines.push(`- Result: ${metric(r.step, r.output, r.code)}`);
  lines.push('');
  lines.push('```text');
  lines.push(brief(r.step, r.output));
  lines.push('```');
  lines.push('');
});
lines.push('## Notes');
lines.push('');
lines.push('- NMH fuzz tests live in `nmh/nmh_fuzz_tests.blood` (`std.Tape`, 8 seeds each by default; `--fuzz 50` runs the candidate search).');
lines.push('- pd-gate writes its full report to `logs/pd-gate.md`; the block above is its Summary section (1 GiB fixture over loopback HTTP + TLS 1.3 fixture, speed-cap scenarios).');
lines.push('- Native tests run through `scripts/native.cmd` (vendored CRT shim, `BLOOD_TEST_COHORT=0`, `BLOOD_NO_VERDICT_CACHE=1`).');
lines.push('- ACL regression runs elevated; Firefox runtime uses `.tools/firefox/core/firefox.exe` and `build/BloodIDM.exe` by default.');
lines.push('');

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT, lines.join('\n'), 'utf8');
console.log(`\nWrote ${OUT}`);
console.log(`Total: ${total.toFixed(1)} s, ${failed.length === 0 ? 'PASS' : 'FAIL'}`);
process.exit(failed.length === 0 ? 0 : 1);
