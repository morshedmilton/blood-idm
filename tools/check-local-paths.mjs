// Fail if tracked files contain machine-specific local paths (T3 gate).
// Usage: node tools/check-local-paths.mjs
import { execFileSync } from "node:child_process";
import fs from "node:fs";
const patterns = [
  /! ?Don'?t Sleep/i,
  /\/e\/!/i,
  /[A-Za-z]:[\\/]{1,2}Users[\\/]{1,2}morsh/i,
  /\/c\/Users\/morsh/i,
  /[A-Za-z]:[\\/]Softwares/i,
  /\bDESKTOP-[A-Z0-9]{8,}\b/,
];
const skip = [/^tests\/fixtures\//];
const files = execFileSync("git", ["ls-files", "-z"], { encoding: "utf8" }).split("\0").filter(Boolean);
let bad = 0;
for (const f of files) {
  if (skip.some((r) => r.test(f))) continue;
  let buf; try { buf = fs.readFileSync(f); } catch { continue; }
  if (buf.includes(0)) continue;
  const lines = buf.toString("utf8").split(/\r?\n/);
  lines.forEach((line, i) => {
    if (patterns.some((r) => r.test(line))) { bad++; console.log(f + ":" + (i + 1) + ": " + line.trim().slice(0, 160)); }
  });
}
console.log(bad === 0 ? "OK: no local machine paths in tracked files (tests/fixtures excluded)" : "FAIL: " + bad + " local-path hits");
process.exit(bad === 0 ? 0 : 1);