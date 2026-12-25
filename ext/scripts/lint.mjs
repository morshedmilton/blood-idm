// Static checks for the extension (FR-43 AC4, FR-44 AC4, FR-45 AC1/AC4).
// Usage: node scripts/lint.mjs   (exit 0 = clean, 1 = findings)
import { readdir, readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BROWSERS, EXT_ROOT, manifestFor, validateManifest } from './build.mjs';

async function exists(p) {
  try { await stat(p); return true; } catch { return false; }
}

async function listFiles(dir) {
  const out = [];
  if (!(await exists(dir))) return out;
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await listFiles(full)));
    else out.push(full);
  }
  return out;
}

const SOURCE_SCAN = [
  [/\beval\s*\(/, 'eval( is forbidden (FR-44 AC4)'],
  [/\bnew\s+Function\s*\(/, 'new Function( is forbidden (FR-44 AC4)'],
  [/\bBearer\b/, 'Bearer token handling is forbidden in the extension (FR-45)'],
  [/api\.json/i, 'engine descriptor reference is forbidden in the extension (FR-45)'],
  [/127\.0\.0\.1/, 'loopback engine address literal is forbidden in the extension (FR-45)'],
  [/localhost:\d+/, 'loopback engine address literal is forbidden in the extension (FR-45)'],
  [/\b[0-9a-fA-F]{64}\b/, '64-hex token-like literal found (FR-44 AC4 / FR-45)'],
  [/world\s*:\s*["']MAIN["']/i, 'MAIN-world content script is forbidden (FR-43 AC4)'],
  [/createElement\s*\(\s*["']script["']\s*\)/, 'script element injection is forbidden (FR-43 AC4)'],
  [/["']blocking["']/, 'webRequest blocking is forbidden (FR-45 AC4)'],
  [/onBeforeSendHeaders/, 'request-header modification listener is forbidden (FR-45 AC4)'],
  [/\bfetch\s*\(/, 'the extension must not make network requests itself (ADR 0001)'],
  [/\bXMLHttpRequest\b/, 'the extension must not make network requests itself (ADR 0001)'],
  [/\bWebSocket\b/, 'the extension must not open sockets itself (ADR 0001)'],
];

export async function runLint(root = EXT_ROOT) {
  const errors = [];
  const src = path.join(root, 'src');
  const dist = path.join(root, 'dist');

  // 1) src manifest is valid for both browsers, and dist manifests match when built.
  let base = null;
  try {
    base = JSON.parse(await readFile(path.join(src, 'manifest.json'), 'utf8'));
  } catch (err) {
    errors.push(`src/manifest.json: ${err.message}`);
  }
  if (base) {
    for (const browser of BROWSERS) {
      const derived = manifestFor(base, browser);
      for (const e of validateManifest(derived, browser)) errors.push(`src/manifest.json: ${e}`);
      const distManifest = path.join(dist, browser, 'manifest.json');
      if (await exists(distManifest)) {
        try {
          const got = JSON.parse(await readFile(distManifest, 'utf8'));
          if (JSON.stringify(got) !== JSON.stringify(derived)) errors.push(`dist/${browser}/manifest.json differs from build output (run npm run build)`);
        } catch (err) {
          errors.push(`dist/${browser}/manifest.json: ${err.message}`);
        }
      }
    }
  }

  // 2) text scans over src and dist (if present)
  const files = [
    ...(await listFiles(src)),
    ...(await listFiles(dist)),
  ].filter((f) => /\.(js|mjs|html|css|json)$/.test(f));

  for (const file of files) {
    const rel = path.relative(root, file).replaceAll('\\', '/');
    let text;
    try { text = await readFile(file, 'utf8'); } catch { continue; }
    for (const [re, msg] of SOURCE_SCAN) {
      if (re.test(text)) errors.push(`${rel}: ${msg}`);
    }
    if (rel.endsWith('.html')) {
      if (/<script(?![^>]*\bsrc\s*=)[^>]*>/i.test(text)) errors.push(`${rel}: inline <script> without src (CSP script-src 'self')`);
      if (/<script[^>]*\bsrc\s*=\s*["'](?:https?:)?\/\//i.test(text)) errors.push(`${rel}: remote script source (CSP script-src 'self')`);
      if (/\son[a-z]+\s*=\s*["']/i.test(text)) errors.push(`${rel}: inline event handler (CSP)`)
      if (/javascript:/i.test(text)) errors.push(`${rel}: javascript: URL`);
    }
    if (rel.includes('/content/')) {
      if (/connectNative/.test(text)) errors.push(`${rel}: content script must not call connectNative (FR-45 AC1)`);
      if (/nativeMessaging/.test(text)) errors.push(`${rel}: content script must not reference nativeMessaging (FR-45 AC1)`);
      if (/^\s*import\s/m.test(text)) errors.push(`${rel}: content script must be a classic script (no static imports)`);
    }
  }
  return errors;
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  runLint()
    .then((errors) => {
      if (errors.length > 0) {
        for (const e of errors) console.error(`lint: ${e}`);
        process.exitCode = 1;
      } else {
        console.log('lint: clean');
      }
    })
    .catch((err) => {
      console.error(`lint: ${err.stack || err.message}`);
      process.exitCode = 1;
    });
}
