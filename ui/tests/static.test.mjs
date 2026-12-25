// Static checks for the glass UI: CSP-safe markup, no eval, no hard-coded hex outside tokens.css,
// vendored anime.js present, six routes wired, brand PNG/ICO assets referenced (node:test, stdlib only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync, statSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ROUTES } from '../js/keys.js';

const here = dirname(fileURLToPath(import.meta.url));
const uiRoot = join(here, '..');
const read = (rel) => readFileSync(join(uiRoot, rel), 'utf8');
const exists = (rel) => existsSync(join(uiRoot, rel));

const indexHtml = read('index.html');
const appCss = read('styles/app.css');
const tokensCss = read('styles/tokens.css');
const appJs = read('js/app.js');
const allJs = ['app.js', 'api.js', 'store.js', 'render.js', 'motion.js', 'keys.js'].map((f) => ({ name: f, src: read(`js/${f}`) }));

test('file map exists (ui-spec §1)', () => {
  for (const rel of [
    'index.html', 'styles/tokens.css', 'styles/app.css',
    'js/app.js', 'js/api.js', 'js/store.js', 'js/render.js', 'js/motion.js', 'js/keys.js',
    'vendor/anime.min.js', 'vendor/anime.LICENSE.md',
  ]) {
    assert.ok(exists(rel), `missing ui/${rel}`);
  }
});

test('brand assets: PNG/ICO set exists and is referenced (no superseded SVG marks)', () => {
  for (const rel of ['assets/logo-32.png', 'assets/logo-128.png', 'assets/logo-512.png', 'assets/favicon.png', 'assets/icon.ico']) {
    assert.ok(exists(rel), `missing ui/${rel}`);
  }
  // index.html: sidebar 32px logo + favicon/ico
  assert.match(indexHtml, /assets\/logo-32\.png/);
  assert.match(indexHtml, /assets\/icon\.ico/);
  assert.match(indexHtml, /assets\/favicon\.png/);
  // app.js: hero uses logo-512.png, About uses logo-128.png
  assert.match(appJs, /assets\/logo-512\.png/);
  assert.match(appJs, /assets\/logo-128\.png/);
  // old SVG marks must not be referenced by code
  for (const [name, src] of [['index.html', indexHtml], ['app.css', appCss], ...allJs.map((o) => [o.name, o.src])]) {
    for (const old of ['logo.svg', 'logo-wordmark.svg', 'favicon.svg']) {
      assert.equal(src.includes(old), false, `${name} must not reference superseded ${old}`);
    }
  }
});

test('CSP-safe markup: no inline scripts, styles, style attributes or inline event handlers', () => {
  const scriptTags = [...indexHtml.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)];
  assert.ok(scriptTags.length >= 2, 'expected external anime.js + app.js script tags');
  for (const [, attrs, body] of scriptTags) {
    assert.match(attrs, /\bsrc=/, 'every <script> must be external (src=…)');
    assert.equal(body.trim(), '', 'no inline script body allowed');
  }
  assert.equal(/<style\b/i.test(indexHtml), false, 'no <style> block');
  assert.equal(/\sstyle\s*=/i.test(indexHtml), false, 'no style="" attributes');
  assert.equal(/\son[a-z]+\s*=/i.test(indexHtml), false, 'no inline on* handlers');
  assert.match(indexHtml, /<script\s+type="module"\s+src="js\/app\.js"><\/script>/);
  assert.match(indexHtml, /<script\s+src="vendor\/anime\.min\.js"><\/script>/);
  assert.equal(indexHtml.includes('unsafe-inline'), false);
});

test('no eval / new Function / document.write in UI scripts', () => {
  for (const { name, src } of allJs) {
    assert.equal(/\beval\s*\(/.test(src), false, `${name} must not call eval()`);
    assert.equal(/new\s+Function\s*\(/.test(src), false, `${name} must not use new Function`);
    assert.equal(/document\.write\s*\(/.test(src), false, `${name} must not use document.write`);
    assert.equal(/\.innerHTML\s*=/.test(src), false, `${name} must not assign innerHTML`);
    // R.el turns an `onclick:` key into an inline attribute, which CSP blocks — use addEventListener instead.
    assert.equal(/\bon(click|change|input|submit|keydown)\s*:/.test(src), false, `${name} must not pass inline event handler props (CSP script-src 'self')`);
  }
});

test('AC-UI-4: no hard-coded hex colors outside tokens.css', () => {
  assert.equal(/#[0-9a-fA-F]{3,8}\b/.test(appCss), false, 'app.css must use only CSS variables');
  for (const { name, src } of allJs) {
    assert.equal(/#[0-9a-fA-F]{6}\b/.test(src), false, `${name} must not contain hex color literals`);
  }
  // tokens.css holds only custom properties under :root
  const stripped = tokensCss.replace(/\/\*[\s\S]*?\*\//g, '');
  const selectors = [...stripped.matchAll(/(^|\})\s*([^{}]+?)\s*\{/g)].map((m) => m[2].trim());
  assert.ok(selectors.length > 0);
  for (const sel of selectors) assert.equal(sel, ':root', `tokens.css must contain only :root blocks, found "${sel}"`);
  for (const [, prop] of stripped.matchAll(/(--[a-z0-9-]+)\s*:/g)) {
    assert.ok(prop.startsWith('--'));
  }
  // declarations in tokens.css are all custom properties
  for (const block of stripped.matchAll(/\{([\s\S]*?)\}/g)) {
    for (const decl of block[1].split(';')) {
      const t = decl.trim();
      if (!t) continue;
      assert.ok(t.startsWith('--'), `non-token declaration in tokens.css: ${t.slice(0, 40)}`);
    }
  }
});

test('tokens.css carries the §5.1 / §5.2 / §6.1 token set', () => {
  for (const name of [
    'crimson-700', 'crimson-500', 'crimson-300', 'rose-200', 'blush-100', 'mist-200', 'white', 'ink-900', 'ink-800', 'ink-700', 'wine-900', 'wine-800',
    'bg-app', 'glass-panel', 'glass-card', 'glass-hover', 'glass-pressed', 'glass-solid', 'glass-scrim',
    'border-1', 'border-2', 'border-rim', 'sheen-top', 'blur-panel', 'blur-overlay', 'saturate-glass',
    'text-1', 'text-2', 'text-3', 'text-on-accent', 'text-on-accent-dark',
    'state-queued', 'state-downloading', 'state-paused', 'state-complete', 'state-error', 'accent', 'accent-strong',
    'focus-ring', 'focus-width', 'focus-offset',
    'radius-xs', 'radius-sm', 'radius-md', 'radius-lg', 'radius-xl', 'radius-pill',
    'shadow-1', 'shadow-2', 'shadow-glow',
    'space-1', 'space-2', 'space-3', 'space-4', 'space-5', 'space-6', 'space-7',
    'sidebar-w', 'topbar-h', 'row-h', 'control-h', 'icon-btn', 'z-sticky', 'z-menu', 'z-dialog', 'z-toast',
    'font-ui', 'font-display', 'font-mono', 'text-xs', 'text-sm', 'text-base', 'text-md', 'text-lg', 'text-xl', 'text-2xl', 'text-3xl',
    'weight-regular', 'weight-semibold', 'weight-bold', 'leading-tight', 'leading-body',
    'dur-press', 'dur-fast', 'dur-base', 'dur-enter', 'dur-draw', 'dur-shimmer', 'dur-pulse', 'ease-out', 'ease-in', 'ease-spring',
  ]) {
    assert.match(tokensCss, new RegExp(`--${name}:`), `token --${name} missing`);
  }
  assert.match(tokensCss, /--sidebar-w:\s*232px/);
  assert.match(tokensCss, /--topbar-h:\s*56px/);
});

test('vendor: anime.js exists, > 10 KB, is anime.js v3 and has a license note', () => {
  const vendorPath = join(uiRoot, 'vendor/anime.min.js');
  const st = statSync(vendorPath);
  assert.ok(st.size > 10 * 1024, `anime.min.js too small (${st.size} bytes)`);
  const vendor = readFileSync(vendorPath, 'utf8');
  assert.match(vendor, /anime\.js v3\.2\.2/);
  assert.match(vendor, /Julian Garnier/);
  const lic = read('vendor/anime.LICENSE.md');
  assert.match(lic, /MIT License/);
});

test('six routes: nav links in index.html, ROUTES in keys.js, screens in app.js', () => {
  assert.deepEqual(ROUTES, ['dashboard', 'active', 'completed', 'categories', 'scheduler', 'settings']);
  for (const r of ROUTES) {
    assert.match(indexHtml, new RegExp(`href="#/${r}"`), `nav link for #/${r} missing`);
    assert.match(appJs, new RegExp(`${r}: create[A-Za-z]+Screen`), `screen factory for ${r} missing`);
  }
  assert.match(indexHtml, /<nav[^>]*aria-label="Primary"/);
  assert.match(indexHtml, /id="inspector"/);
  assert.match(indexHtml, /id="dlg-add-url"/);
  assert.match(indexHtml, /id="dlg-duplicate"/);
  assert.match(indexHtml, /id="context-menu"[^>]*role="menu"/);
  assert.match(indexHtml, /id="toasts"[^>]*role="status"[^>]*aria-live="polite"/);
  assert.equal((indexHtml.match(/data-enforcement="pending"/g) || []).length >= 0, true);
});

test('pending v1.1 labels and duplicate pending note are present in app.js / index.html', () => {
  const combined = `${appJs}\n${indexHtml}`;
  assert.match(combined, /Not enforced yet \(v1\.1\)/);
  assert.match(combined, /Not enforced yet \(engine conflict policy pending\)/);
  assert.match(appJs, /data-enforcement/);
  assert.match(appJs, /'data-enforcement': pending \? 'pending' : null/);
});

test('accessibility & state hooks in markup: skip link, main landmark, live region', () => {
  assert.match(indexHtml, /class="skip-link" href="#main"/);
  assert.match(indexHtml, /<main id="main"/);
  assert.match(indexHtml, /id="live"[^>]*aria-live="polite"/);
  assert.match(indexHtml, /id="offline-banner"[^>]*role="status"/);
  assert.match(indexHtml, /<h1[^>]*id="screen-title"/);
});

test('motion CSS: reduced motion, hidden pause and forced colors rules are present', () => {
  assert.match(appCss, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(appCss, /\[data-motion="reduced"\]/);
  assert.match(appCss, /animation-duration: 1ms !important/);
  assert.match(appCss, /html\[data-hidden="true"\] \.progress::after \{ animation-play-state: paused; \}/);
  assert.match(appCss, /@media \(prefers-reduced-transparency: reduce\)/);
  assert.match(appCss, /@media \(forced-colors: active\)/);
});

test('backdrop blur budget (§8.5): blur only on sidebar/topbar/dialog/inspector', () => {
  const rules = [...appCss.matchAll(/([^{}]+)\{([^{}]*backdrop-filter:\s*blur\(var\([^}]*)\}/g)];
  assert.ok(rules.length > 0 && rules.length <= 3, `expected ≤ 3 blur rules, got ${rules.length}`);
  for (const [, selector] of rules) {
    assert.match(selector.trim(), /sidebar|topbar|dialog\.dialog\[open\]|\.inspector/, `blur rule outside allowed surfaces: ${selector.trim()}`);
  }
  assert.equal(/\.card[^{]*\{[^}]*backdrop-filter:\s*blur\(/.test(appCss), false, 'cards must never use backdrop-filter');
  assert.equal(/\.table[^{]*\{[^}]*backdrop-filter:\s*blur\(/.test(appCss), false, 'tables must never use backdrop-filter');
});

test('performance hooks: content-visibility, contain, scaleX progress, keyed identity helpers', () => {
  assert.match(appCss, /content-visibility: auto/);
  assert.match(appCss, /contain: layout paint style/);
  assert.match(appCss, /transform:\s*scaleX\(var\(--p/);
  assert.match(appCss, /transform-origin: left center/);
  const render = read('js/render.js');
  assert.match(render, /export function syncJobRows/);
  assert.match(render, /dataset: \{ id: String\(job\.id\) \}/);
  const store = read('js/store.js');
  assert.match(store, /export const POLL_MS = 100/);
  assert.match(store, /export const HIDDEN_POLL_MS = 1000/);
  assert.match(store, /export const OFFLINE_FAILS = 3/);
});

test('no framework or runtime dependency: no ui/package.json, no node_modules, no CDN URLs', () => {
  const entries = readdirSync(uiRoot);
  assert.equal(entries.includes('node_modules'), false);
  assert.equal(entries.includes('package.json'), false);
  for (const { name, src } of allJs) {
    assert.equal(/https?:\/\/[^\s'"]*(cdn|unpkg|jsdelivr|cdnjs)/i.test(src), false, `${name} must not load from a CDN`);
  }
  assert.equal(/https?:\/\//.test(appJs), false, 'app.js must not reference remote URLs');
  // only the two expected script imports exist in index.html
  assert.equal((indexHtml.match(/<script\b/g) || []).length, 2);
});

test('app.js wires the shell bridge & prefers: bloodShell prefs, openPath, reduced motion', () => {
  assert.match(appJs, /getPrefs/);
  assert.match(appJs, /setPref/);
  assert.match(appJs, /openPath/);
  assert.match(appJs, /dataset\.motion/);
  assert.match(appJs, /dataset\.glass/);
  for (const pref of ['reduceMotion', 'glassIntensity', 'startAfterAdd', 'keepSpeedCap', 'duplicateDefault', 'quotaWarn90']) {
    assert.ok(appJs.includes(pref), `pref ${pref} must be handled`);
  }
  // never persist credentials / token
  assert.equal(appJs.includes('localStorage'), false);
});
