import test from 'node:test';
import assert from 'node:assert/strict';
import { buildHandoffRecord, cleanFilename, filterHeaders, safeReferer, suggestFilename } from '../src/core/handoff.js';
import { cookieDomainMatches, cookiesForHost, cookieNameOk, cookieValueOk } from '../src/core/cookies.js';

test('buildHandoffRecord builds an nmh-protocol §6.1 DownloadRequest', () => {
  const rec = buildHandoffRecord({
    url: 'https://example.com/file.zip?x=1#frag',
    referer: 'https://example.com/page#top',
    filename: 'C:\\Users\\me\\Downloads\\file.zip',
    cookieList: [
      { name: 'sid', value: 'abc', domain: '.example.com' },
      { name: 'hostonly', value: 'def', domain: 'example.com' },
      { name: 'foreign', value: 'zzz', domain: 'other.example' },
    ],
    userAgent: 'TestUA/1.0',
    headers: {
      'Accept-Language': 'bn,en',
      Host: 'evil.example',
      Range: 'bytes=0-1',
      Cookie: 'x=1',
      Referer: 'https://evil.example/',
      'Accept-Encoding': 'gzip',
      Connection: 'keep-alive',
      'X-Custom': 'v',
      'Bad Name': 'x',
      'X-CR': 'a\r\nb',
    },
  });
  assert.deepEqual(rec, {
    url: 'https://example.com/file.zip?x=1',
    referer: 'https://example.com/page',
    filename: 'file.zip',
    cookies: [
      { name: 'sid', value: 'abc' },
      { name: 'hostonly', value: 'def' },
    ],
    headers: {
      'User-Agent': 'TestUA/1.0',
      'Accept-Language': 'bn,en',
      'X-Custom': 'v',
    },
    start: true,
  });
});

test('FR-45 AC2: cookies for another domain are never included, cookies for the URL host are', () => {
  const list = [
    { name: 'a', value: '1', domain: 'example.com' },
    { name: 'b', value: '2', domain: '.example.com' },
    { name: 'c', value: '3', domain: 'other.com' },
    { name: 'd', value: '4', domain: 'notexample.com' },
    { name: 'e', value: '5', domain: '.sub.example.com' },
  ];
  assert.deepEqual(cookiesForHost(list, 'example.com'), [{ name: 'a', value: '1' }, { name: 'b', value: '2' }]);
  assert.deepEqual(cookiesForHost(list, 'sub.example.com'), [
    { name: 'a', value: '1' },
    { name: 'b', value: '2' },
    { name: 'e', value: '5' },
  ]);
  assert.equal(cookieDomainMatches('example.com', '.other.com'), false);
  assert.equal(cookieDomainMatches('notexample.com', 'example.com'), false);
  assert.equal(cookieNameOk('sid'), true);
  assert.equal(cookieNameOk('bad name'), false);
  assert.equal(cookieNameOk('bad;name'), false);
  assert.equal(cookieValueOk('ok=1'), true);
  assert.equal(cookieValueOk('bad;value'), false);
  assert.equal(cookieValueOk('line\r\nbreak'), false);
  const rec = buildHandoffRecord({
    url: 'https://a.example/x',
    cookieList: [
      { name: 'good', value: '1', domain: 'a.example' },
      { name: 'bad name', value: '2', domain: 'a.example' },
      { name: 'badvalue', value: 'x;y', domain: 'a.example' },
    ],
  });
  assert.deepEqual(rec.cookies, [{ name: 'good', value: '1' }]);
});

test('headers: deny list dropped, UA input wins, allow-listed headers pass', () => {
  const h = filterHeaders({
    'User-Agent': 'HeaderUA',
    'Accept-Language': 'en',
    'If-Range': 'etag',
    'Transfer-Encoding': 'chunked',
    Upgrade: 'h2c',
    TE: 'trailers',
    'Proxy-Connection': 'keep-alive',
    Trailer: 'X',
    'Content-Length': '10',
  });
  assert.deepEqual(h, { 'User-Agent': 'HeaderUA', 'Accept-Language': 'en' });
  const withInput = buildHandoffRecord({ url: 'https://example.com/a', userAgent: 'InputUA', headers: { 'User-Agent': 'HeaderUA', 'Accept-Language': 'en' } });
  assert.deepEqual(withInput.headers, { 'User-Agent': 'InputUA', 'Accept-Language': 'en' });
  const headerOnly = buildHandoffRecord({ url: 'https://example.com/a', headers: { 'User-Agent': 'HeaderUA' } });
  assert.deepEqual(headerOnly.headers, { 'User-Agent': 'HeaderUA' });
  const none = buildHandoffRecord({ url: 'https://example.com/a' });
  assert.equal(none.headers, undefined);
});

test('cleanFilename and suggestFilename sanitize suggested names', () => {
  assert.equal(cleanFilename('report final.pdf'), 'report final.pdf');
  assert.equal(cleanFilename('C:\\Users\\me\\Downloads\\file.zip'), 'file.zip');
  assert.equal(cleanFilename('/home/me/photo.jpg'), 'photo.jpg');
  assert.equal(cleanFilename('a:b*c?.zip'), 'abc.zip');
  assert.equal(cleanFilename('  many   spaces  '), 'many spaces');
  assert.equal(cleanFilename('..'), null);
  assert.equal(cleanFilename('.'), null);
  assert.equal(cleanFilename(''), null);
  assert.equal(cleanFilename(null), null);
  assert.equal(cleanFilename('   '), null);
  const long = `${'x'.repeat(300)}.zip`;
  const cut = cleanFilename(long);
  assert.equal(cut.length, 255);
  assert.equal(cut.endsWith('.zip'), true);
  assert.equal(suggestFilename({ downloadAttr: 'renamed.zip', alt: 'Alt', linkText: 'Text', itemFilename: 'C:\\x\\orig.zip' }), 'renamed.zip');
  assert.equal(suggestFilename({ downloadAttr: '', alt: 'Alt', linkText: 'Text' }), 'Alt');
  assert.equal(suggestFilename({ alt: '', linkText: 'Link text' }), 'Link text');
  assert.equal(suggestFilename({ linkText: '..', itemFilename: 'C:\\x\\orig.zip' }), 'orig.zip');
  assert.equal(suggestFilename({}), null);
});

test('buildHandoffRecord guards addresses and referers', () => {
  for (const bad of [
    'http://localhost/f',
    'http://127.0.0.1:8000/f',
    'http://192.168.1.10/x.zip',
    'http://[::1]/f',
    'file:///C:/x',
    'blob:https://example.com/uuid',
    'data:text/plain,x',
    'javascript:alert(1)',
    'mailto:a@b',
    'ftp://example.com/f',
  ]) {
    assert.equal(buildHandoffRecord({ url: bad }), null, bad);
  }
  const rec = buildHandoffRecord({
    url: 'https://example.com/a',
    referer: 'file:///C:/secret.html',
    start: false,
  });
  assert.equal(rec.referer, undefined);
  assert.equal(rec.start, false);
  const pref = buildHandoffRecord({ url: 'https://example.com/initial', finalUrl: 'https://example.com/final#x' });
  assert.equal(pref.url, 'https://example.com/final');
  assert.equal(safeReferer('http://example.com/p#frag'), 'http://example.com/p');
  assert.equal(safeReferer('ftp://example.com/p'), null);
  assert.equal(safeReferer('not a url'), null);
});
