import test from 'node:test';
import assert from 'node:assert/strict';
import { cp, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BROWSERS,
  buildExtension,
  CHROME_EXTENSION_ID,
  CHROME_EXTENSION_KEY,
  chromeExtensionId,
  EXPECTED_PERMISSIONS,
  FIREFOX_ADDON_ID,
  manifestFor,
  REQUIRED_CSP,
  validateManifest,
} from '../scripts/build.mjs';
import { runLint } from '../scripts/lint.mjs';

const EXT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

async function listRel(dir, base = dir, out = []) {
  for (const ent of await readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) await listRel(full, base, out);
    else out.push(path.relative(base, full).replaceAll('\\', '/'));
  }
  return out.sort();
}

test('build produces dist/chrome and dist/firefox: valid MV3 manifests, identical trees except manifest.json', async () => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'blood-ext-build-'));
  try {
    const outDir = path.join(tmp, 'dist');
    const { written } = await buildExtension({ root: EXT, outDir });
    assert.equal(written.length, 2);
    for (const browser of BROWSERS) {
      const dir = path.join(outDir, browser);
      const m = JSON.parse(await readFile(path.join(dir, 'manifest.json'), 'utf8'));
      assert.deepEqual(validateManifest(m, browser), []);
      assert.equal(m.manifest_version, 3);
      assert.equal(m.name, 'Blood IDM');
      assert.deepEqual([...m.permissions].sort(), EXPECTED_PERMISSIONS);
      assert.deepEqual(m.host_permissions, ['<all_urls>']);
      assert.equal(m.action.default_popup, 'popup.html');
      assert.equal(m.content_security_policy.extension_pages, REQUIRED_CSP);
      assert.equal(m.content_scripts.length, 2);
      assert.equal(m.content_scripts[0].js[0], 'content/page-bridge.js');
      assert.equal(m.content_scripts[0].world, 'MAIN');
      assert.equal(m.content_scripts[0].run_at, 'document_start');
      assert.equal(m.content_scripts[0].all_frames, true);
      assert.deepEqual(m.content_scripts[1].js, ['content/content.js', 'content/overlay.js']);
      assert.equal(m.content_scripts[1].all_frames, true);
      assert.equal(m.content_scripts[1].world, undefined);
      for (const f of [
        'background.js',
        'platform.js',
        'popup.html',
        'popup.js',
        'popup.css',
        'confirm.html',
        'confirm.js',
        'confirm.css',
        'content/content.js',
        'content/overlay.js',
        'content/page-bridge.js',
        'core/url-guard.js',
        'core/handoff.js',
        'core/protocol.js',
        'core/takeover.js',
        'core/media-kind.js',
        'core/media-store.js',
        'core/media.js',
        'core/youtube-format.js',
        'core/batch.js',
        'core/menu.js',
        'core/cookies.js',
        'nmh-client.js',
      ]) {
        await readFile(path.join(dir, f));
      }
    }
    const chrome = JSON.parse(await readFile(path.join(outDir, 'chrome', 'manifest.json'), 'utf8'));
    const firefox = JSON.parse(await readFile(path.join(outDir, 'firefox', 'manifest.json'), 'utf8'));
    assert.deepEqual(chrome.background, { service_worker: 'background.js', type: 'module' });
    assert.deepEqual(firefox.background, { scripts: ['background.js'], type: 'module' });
    assert.equal(firefox.browser_specific_settings.gecko.id, FIREFOX_ADDON_ID);
    assert.equal(firefox.browser_specific_settings.gecko.strict_min_version, '142.0');
    assert.equal(chrome.browser_specific_settings, undefined);
    // PK-1: stable Chrome ID derived from the manifest key; nmh allowed_origins must match it.
    assert.equal(chrome.key, CHROME_EXTENSION_KEY);
    assert.equal(chromeExtensionId(chrome.key), CHROME_EXTENSION_ID);
    assert.match(CHROME_EXTENSION_ID, /^[a-p]{32}$/);
    assert.equal(firefox.key, undefined);
    const nmhChrome = JSON.parse(await readFile(path.join(EXT, '..', 'nmh', 'manifests', 'com.bloodidm.nmh.chrome.json'), 'utf8'));
    const nmhFirefox = JSON.parse(await readFile(path.join(EXT, '..', 'nmh', 'manifests', 'com.bloodidm.nmh.firefox.json'), 'utf8'));
    assert.deepEqual(nmhChrome.allowed_origins, [`chrome-extension://${CHROME_EXTENSION_ID}/`]);
    assert.deepEqual(nmhFirefox.allowed_extensions, [FIREFOX_ADDON_ID]);
    // T-FR03-AC2: the two builds differ only in manifest.json
    const cFiles = await listRel(path.join(outDir, 'chrome'));
    const fFiles = await listRel(path.join(outDir, 'firefox'));
    assert.deepEqual(cFiles, fFiles);
    for (const rel of cFiles) {
      if (rel === 'manifest.json') continue;
      assert.deepEqual(
        await readFile(path.join(outDir, 'chrome', rel)),
        await readFile(path.join(outDir, 'firefox', rel)),
        rel,
      );
    }
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('manifest validation rejects wrong permissions, MAIN-world scripts, unsafe CSP and wrong background keys', async () => {
  const base = JSON.parse(await readFile(path.join(EXT, 'src', 'manifest.json'), 'utf8'));
  const noDownloads = manifestFor(base, 'chrome');
  noDownloads.permissions = noDownloads.permissions.filter((p) => p !== 'downloads');
  assert.ok(validateManifest(noDownloads, 'chrome').some((e) => e.includes('permissions')));

  const extraPerm = manifestFor(base, 'chrome');
  extraPerm.permissions.push('scripting');
  assert.ok(validateManifest(extraPerm, 'chrome').some((e) => e.includes('permissions')));

  const mainWorld = manifestFor(base, 'chrome');
  mainWorld.content_scripts[1].world = 'MAIN';
  assert.ok(validateManifest(mainWorld, 'chrome').some((e) => e.includes('MAIN')));

  const extraMain = manifestFor(base, 'chrome');
  extraMain.content_scripts.push({ matches: ['https://example.com/*'], js: ['content/x.js'], world: 'MAIN' });
  assert.ok(validateManifest(extraMain, 'chrome').some((e) => e.includes('content_scripts')));

  const badCsp = manifestFor(base, 'chrome');
  badCsp.content_security_policy.extension_pages = "script-src 'self' 'unsafe-eval'; object-src 'self'";
  assert.ok(validateManifest(badCsp, 'chrome').some((e) => e.includes('CSP')));

  const foxSw = manifestFor(base, 'firefox');
  foxSw.background = { service_worker: 'background.js', type: 'module' };
  assert.ok(validateManifest(foxSw, 'firefox').length > 0);

  const badGecko = manifestFor(base, 'firefox');
  badGecko.browser_specific_settings.gecko.id = 'someone@else';
  assert.ok(validateManifest(badGecko, 'firefox').some((e) => e.includes('gecko id')));

  const badHosts = manifestFor(base, 'chrome');
  badHosts.host_permissions = ['https://example.com/*'];
  assert.ok(validateManifest(badHosts, 'chrome').some((e) => e.includes('host_permissions')));
});

test('FR-44 AC4 / FR-45: lint is clean on the extension source', async () => {
  assert.deepEqual(await runLint(EXT), []);
});

test('lint catches eval, token-like literals, MAIN world, blocking webRequest and content connectNative', async () => {
  const tmp = await mkdtemp(path.join(tmpdir(), 'blood-ext-lint-'));
  try {
    await cp(path.join(EXT, 'src'), path.join(tmp, 'src'), { recursive: true });
    const append = async (rel, text) => {
      const p = path.join(tmp, 'src', rel);
      await writeFile(p, `${await readFile(p, 'utf8')}\n${text}\n`);
    };
    await append('core/url-guard.js', "const x = eval('1');");
    await append('platform.js', `const t = '${'ab'.repeat(32)}';`);
    await append('content/content.js', 'void chrome.runtime.connectNative;');
    await append('background.js', "const o = { blocking: 'blocking' };\napi.webRequest.onBeforeSendHeaders.addListener(() => {});");
    const mf = JSON.parse(await readFile(path.join(tmp, 'src', 'manifest.json'), 'utf8'));
    mf.content_scripts[1].world = 'MAIN';
    await writeFile(path.join(tmp, 'src', 'manifest.json'), `${JSON.stringify(mf, null, 2)}\n`);

    const errors = await runLint(tmp);
    const joined = errors.join('\n');
    assert.match(joined, /eval\( is forbidden/);
    assert.match(joined, /64-hex token-like literal/);
    assert.match(joined, /content script must not call connectNative/);
    assert.match(joined, /webRequest blocking is forbidden/);
    assert.match(joined, /request-header modification listener is forbidden/);
    assert.match(joined, /MAIN/);
  } finally {
    await rm(tmp, { recursive: true, force: true });
  }
});

test('package.json declares no external dependencies and the required scripts', async () => {
  const pkg = JSON.parse(await readFile(path.join(EXT, 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.devDependencies, undefined);
  assert.equal(pkg.scripts.test, 'node --test tests');
  assert.equal(pkg.scripts.lint, 'node scripts/lint.mjs');
  assert.equal(pkg.scripts.build, 'node scripts/build.mjs');
});
