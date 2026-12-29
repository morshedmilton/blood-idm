import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_SETTINGS, DOWNLOAD_EXTENSIONS, normalizeSiteEntry, normalizeSettings,
  isSiteExcluded, hasDownloadExtension, shouldAutoTakeover,
} from '../src/core/settings.js';

test('defaults: automatic takeover is ON and no site is excluded', () => {
  assert.equal(DEFAULT_SETTINGS.enabled, true);
  assert.deepEqual(DEFAULT_SETTINGS.excludedSites, []);
  assert.deepEqual(normalizeSettings(undefined), { enabled: true, excludedSites: [] });
  assert.deepEqual(normalizeSettings({ enabled: false, excludedSites: [] }), { enabled: false, excludedSites: [] });
  assert.deepEqual(normalizeSettings({ enabled: true, excludedSites: ['', '  ', 'Example.COM', 'example.com', 'https://www.foo.com/a/b'] }),
    { enabled: true, excludedSites: ['example.com', 'www.foo.com'] });
});

test('site entries normalize schemes, wildcards, ports and paths', () => {
  assert.equal(normalizeSiteEntry('https://Sub.Example.com:8443/path?q=1'), 'sub.example.com');
  assert.equal(normalizeSiteEntry('*.example.com'), 'example.com');
  assert.equal(normalizeSiteEntry('.example.com'), 'example.com');
  assert.equal(normalizeSiteEntry('bad site'), null);
  assert.equal(normalizeSiteEntry(''), null);
  assert.equal(normalizeSiteEntry(null), null);
});

test('excluded site covers the host and its subdomains, not lookalikes', () => {
  const list = ['example.com', 'files.test.org'];
  assert.equal(isSiteExcluded('https://example.com/a.zip', list), true);
  assert.equal(isSiteExcluded('https://cdn.example.com/a.zip', list), true);
  assert.equal(isSiteExcluded('https://notexample.com/a.zip', list), false);
  assert.equal(isSiteExcluded('https://files.test.org/x', list), true);
  assert.equal(isSiteExcluded('https://other.org/x', list), false);
  assert.equal(isSiteExcluded('not a url', list), false);
});

test('download extension list covers required formats and ignores plain pages', () => {
  for (const url of [
    'https://example.com/a.exe', 'https://example.com/a.MSI', 'https://example.com/a.zip', 'https://example.com/a.pdf',
    'https://example.com/a.mp4', 'https://example.com/a.mkv', 'https://example.com/a.mp3', 'https://example.com/a.flac',
    'https://example.com/a.iso', 'https://example.com/a.docx', 'https://example.com/a.xlsx', 'https://example.com/a.pptx',
    'https://example.com/a.apk', 'https://example.com/a.bin', 'https://example.com/a.7z?x=1#frag',
  ]) assert.equal(hasDownloadExtension(url), true, url);
  for (const url of ['https://example.com/', 'https://example.com/page.html', 'https://example.com/watch?v=abc', 'https://example.com/a.unknown']) {
    assert.equal(hasDownloadExtension(url), false, url);
  }
  assert.equal(DOWNLOAD_EXTENSIONS.includes('zip'), true);
});

test('shouldAutoTakeover respects toggle, exclusions and the address guard', () => {
  assert.equal(shouldAutoTakeover('https://example.com/a.zip', { enabled: true, excludedSites: [] }), true);
  assert.equal(shouldAutoTakeover('https://example.com/a.zip', { enabled: false, excludedSites: [] }), false);
  assert.equal(shouldAutoTakeover('https://example.com/a.zip', { enabled: true, excludedSites: ['example.com'] }), false);
  assert.equal(shouldAutoTakeover('http://localhost/a.zip', { enabled: true, excludedSites: [] }), false);
  assert.equal(shouldAutoTakeover('http://127.0.0.1/a.zip', { enabled: true, excludedSites: [] }), false);
  assert.equal(shouldAutoTakeover('file:///C:/a.zip', { enabled: true, excludedSites: [] }), false);
});
