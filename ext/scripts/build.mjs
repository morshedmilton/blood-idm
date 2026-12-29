// Builds ext/dist/chrome and ext/dist/firefox from the shared src/ tree.
// The only per-browser difference is manifest.json (background key + Firefox gecko id).
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const EXT_ROOT = path.resolve(HERE, '..');
export const BROWSERS = ['chrome', 'firefox'];
export const HOST_NAME = 'com.bloodidm.nmh';
// Permanent Firefox add-on ID (AMO identity, PK-1). Mirrors nmh/caller.blood FIREFOX_ADDON_ID.
export const FIREFOX_ADDON_ID = '{bd2f9483-8522-42f4-a849-9ae97a8a22d8}';
// Public-key manifest "key" (PK-1): pins the unpacked Chrome extension ID to the same
// chrome-extension://<id> that nmh/manifests/com.bloodidm.nmh.chrome.json allows, no matter
// where the checkout lives. Only the public key lives here; the matching private key is not
// needed for unpacked installs and is not committed.
export const CHROME_EXTENSION_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEAsSiTozZePS9AdNP3sCyiEXNy/ch3SpvoWvzV/OsKNU5EfpbkLatGqyZFLfVQrAwkmdZJX/EIgePpI4bnYi9uMurznhW7PnroG4owYfJHxkGx7vpcSpRjkOidapzqS2lzAplDsIYmNwTUYKdmFTQS3xHIAOLV7gBZgLuLEuLCyexTFpg9VSaIwX9/bH8Y5oNMNecDaQfupqAot2CfU8kQIKxYPhSbBaMPc13Aofpnp6twW0aDvXQmrmMusqmWnB171tRv2/bI/oOnVxY0TcyBLFl+6V3MeMa1oJFWkQbDNEWBPvtagmf0OU0dBin37ndTej9Cerqigk9VOlCqrdyQ4QIDAQAB';
export const CHROME_EXTENSION_ID = 'caggjiglglibaojhnehgfphmopcmapab';
// Kept in the case-sensitive sorted order of `[...permissions].sort()`.
export const EXPECTED_PERMISSIONS = ['contextMenus', 'cookies', 'downloads', 'nativeMessaging', 'storage', 'tabs', 'webRequest'];
export const REQUIRED_CSP = "script-src 'self'; object-src 'self'";

export function manifestFor(base, browser) {
  const m = structuredClone(base);
  if (browser === 'chrome') {
    m.background = { service_worker: 'background.js', type: 'module' };
    m.key = CHROME_EXTENSION_KEY;
  } else if (browser === 'firefox') {
    // Firefox MV3 uses an event page (background.scripts); service_worker is not supported there.
    m.background = { scripts: ['background.js'], type: 'module' };
    // AMO requires the data collection declaration on new extensions; this build sends no data anywhere.
    m.browser_specific_settings = { gecko: { id: FIREFOX_ADDON_ID, strict_min_version: '142.0', data_collection_permissions: { required: ['none'] } } };
  } else {
    throw new Error(`unknown browser: ${browser}`);
  }
  return m;
}

/// Chrome's unpacked/packed extension ID: SHA-256 of the DER public key, first 32 hex digits mapped 0-f -> a-p.
export function chromeExtensionId(keyBase64) {
  const hex = createHash('sha256').update(Buffer.from(keyBase64, 'base64')).digest('hex').slice(0, 32);
  return [...hex].map((c) => 'abcdefghijklmnop'[Number.parseInt(c, 16)]).join('');
}

export function validateManifest(m, browser) {
  const errors = [];
  const need = (cond, msg) => { if (!cond) errors.push(`${browser}: ${msg}`); };
  need(m && typeof m === 'object', 'manifest is not an object');
  if (!m || typeof m !== 'object') return errors;
  need(m.manifest_version === 3, 'manifest_version must be 3');
  need(m.name === 'Blood IDM', 'name must be "Blood IDM"');
  need(typeof m.version === 'string' && /^\d+\.\d+\.\d+$/.test(m.version), 'version must be x.y.z');
  need(typeof m.description === 'string' && m.description.length > 0, 'description missing');
  need(m.action && m.action.default_popup === 'popup.html', 'action.default_popup must be popup.html');
  need(m.action && typeof m.action.default_title === 'string' && m.action.default_title.length > 0, 'action.default_title missing');
  // background
  need(m.background && typeof m.background === 'object', 'background missing');
  if (m.background && browser === 'chrome') {
    need(m.background.service_worker === 'background.js', 'chrome background.service_worker must be background.js');
    need(m.background.type === 'module', 'chrome background.type must be module');
    need(m.background.scripts === undefined, 'chrome background must not use scripts');
    need(typeof m.key === 'string' && chromeExtensionId(m.key) === CHROME_EXTENSION_ID, `chrome manifest key must derive extension id ${CHROME_EXTENSION_ID}`);
  }
  if (m.background && browser === 'firefox') {
    need(Array.isArray(m.background.scripts) && m.background.scripts.length === 1 && m.background.scripts[0] === 'background.js', 'firefox background.scripts must be ["background.js"]');
    need(m.background.type === 'module', 'firefox background.type must be module');
    need(m.background.service_worker === undefined, 'firefox background must not use service_worker');
    need(m.browser_specific_settings && m.browser_specific_settings.gecko && m.browser_specific_settings.gecko.id === FIREFOX_ADDON_ID, `gecko id must be ${FIREFOX_ADDON_ID}`);
    need(typeof m.browser_specific_settings.gecko.strict_min_version === 'string', 'gecko strict_min_version missing');
  }
  // permissions: exactly the ones the features use (FR-44 AC3)
  const perms = Array.isArray(m.permissions) ? [...m.permissions].sort() : [];
  need(JSON.stringify(perms) === JSON.stringify(EXPECTED_PERMISSIONS), `permissions must be ${EXPECTED_PERMISSIONS.join(',')} (got ${perms.join(',')})`);
  need(Array.isArray(m.host_permissions) && m.host_permissions.length === 1 && m.host_permissions[0] === '<all_urls>', 'host_permissions must be ["<all_urls>"]');
  // content scripts: one data-only page bridge in MAIN world (YouTube player metadata) plus the
  // isolated content/overlay scripts. Any other MAIN-world script is rejected.
  need(Array.isArray(m.content_scripts) && m.content_scripts.length === 2, 'exactly two content_scripts entries expected');
  const entries = Array.isArray(m.content_scripts) ? m.content_scripts : [];
  const bridge = entries[0] || null;
  const iso = entries[1] || null;
  for (const [label, cs] of [['bridge', bridge], ['isolated', iso]]) {
    if (!cs) continue;
    need(Array.isArray(cs.matches) && cs.matches.includes('http://*/*') && cs.matches.includes('https://*/*'), label + ' content script matches must be http://*/* and https://*/*');
    need(cs.all_frames === true, label + ' content script must run in all_frames');
  }
  if (bridge) {
    need(JSON.stringify(bridge.js) === JSON.stringify(['content/page-bridge.js']), 'page bridge js must be ["content/page-bridge.js"]');
    need(bridge.world === 'MAIN', 'page bridge must be the only MAIN-world script');
    need(bridge.run_at === 'document_start', 'page bridge must run at document_start');
  }
  if (iso) {
    need(JSON.stringify(iso.js) === JSON.stringify(['content/content.js', 'content/overlay.js']), 'content script js must be ["content/content.js","content/overlay.js"]');
    need(iso.world === undefined || iso.world === 'ISOLATED', 'isolated content scripts must not use world MAIN');
    need(iso.run_at === 'document_idle', 'isolated content scripts must run at document_idle');
  }
  // CSP (FR-44 AC4)
  const csp = m.content_security_policy && m.content_security_policy.extension_pages;
  need(csp === REQUIRED_CSP, `CSP extension_pages must be "${REQUIRED_CSP}"`);
  return errors;
}

export async function buildExtension({ root = EXT_ROOT, outDir = path.join(root, 'dist') } = {}) {
  const src = path.join(root, 'src');
  const base = JSON.parse(await readFile(path.join(src, 'manifest.json'), 'utf8'));
  const written = [];
  for (const browser of BROWSERS) {
    const manifest = manifestFor(base, browser);
    const errors = validateManifest(manifest, browser);
    if (errors.length > 0) throw new Error(`invalid ${browser} manifest:\n${errors.join('\n')}`);
    const dest = path.join(outDir, browser);
    await rm(dest, { recursive: true, force: true });
    await mkdir(dest, { recursive: true });
    await cp(src, dest, {
      recursive: true,
      filter: (source) => path.basename(source) !== 'manifest.json',
    });
    await writeFile(path.join(dest, 'manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`);
    written.push(dest);
  }
  return { outDir, written };
}

const invokedDirectly = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (invokedDirectly) {
  buildExtension()
    .then(({ outDir, written }) => {
      for (const w of written) console.log(`built ${path.relative(outDir, w)}`);
    })
    .catch((err) => {
      console.error(err.message);
      process.exitCode = 1;
    });
}
