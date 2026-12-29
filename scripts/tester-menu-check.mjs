// Analyze a saved context-menu screenshot: crop around click, OCR lines, measure text luminance (enabled=dark, grayed=light).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const HELPER = path.join(ROOT, 'scripts', 'tester-win-ui.ps1');
const TESS = 'C:\\Program Files\\Tesseract-OCR\\tesseract.exe';
const args = process.argv.slice(2);
const png = args[0], cx = Number(args[1]), cy = Number(args[2]);
const big = png.replace(/\.png$/, '-big.png');
function ui(...a) { const r = spawnSync('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', HELPER, ...a], { encoding: 'utf8', timeout: 60000 }); return (r.stdout || '').trim(); }
ui('crop', png, String(cx - 14), String(cy - 14), '520', '560', big);
const tsv = spawnSync(TESS, [big, 'stdout', '-l', 'eng', '--psm', '11', 'tsv'], { encoding: 'utf8', maxBuffer: 16 << 20 }).stdout || '';
const rows = tsv.split(/\r?\n/).slice(1).map((r) => r.split('\t')).filter((c) => c.length >= 12 && c[11] && c[11].trim());
const lines = {};
for (const c of rows) { const k = c[2] + '-' + c[3] + '-' + c[4]; (lines[k] = lines[k] || []).push(c); }
const out = [];
for (const cols of Object.values(lines)) {
  const text = cols.map((c) => c[11]).join(' ');
  const left = Math.min(...cols.map((c) => +c[6])); const top = Math.min(...cols.map((c) => +c[7]));
  const right = Math.max(...cols.map((c) => +c[6] + +c[8])); const bottom = Math.max(...cols.map((c) => +c[7] + +c[9]));
  const lumRaw = ui('pixels', big, String(left), String(top), String(right), String(bottom));
  let lum = null; try { lum = JSON.parse(lumRaw); } catch (e) { lum = { raw: lumRaw }; }
  out.push({ text, box: { left, top, right, bottom }, lum });
}
fs.writeFileSync(big.replace(/-big\.png$/, '-analysis.json'), JSON.stringify({ png, cx, cy, items: out }, null, 2));
for (const it of out) console.log(JSON.stringify({ text: it.text, min: it.lum.min, dark: it.lum.dark, n: it.lum.n }));
