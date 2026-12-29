import test from 'node:test';
import assert from 'node:assert/strict';
import { extractSelectionUrls, resolveMenuEntries } from '../src/core/menu.js';

test('FR-42 AC1: link target uses download attribute / link text as the suggested name', () => {
  assert.deepEqual(
    resolveMenuEntries({
      info: { linkUrl: 'https://example.com/a.zip' },
      suggestion: { downloadAttr: 'renamed.zip', linkText: 'Click here' },
    }),
    [{ url: 'https://example.com/a.zip', name: 'renamed.zip' }],
  );
  assert.deepEqual(
    resolveMenuEntries({
      info: { linkUrl: 'https://example.com/a.zip' },
      suggestion: { downloadAttr: '', linkText: 'My report' },
    }),
    [{ url: 'https://example.com/a.zip', name: 'My report' }],
  );
  assert.deepEqual(
    resolveMenuEntries({
      info: { linkUrl: 'https://example.com/a.zip' },
      suggestion: { downloadAttr: 'bad?name*.zip' },
    }),
    [{ url: 'https://example.com/a.zip', name: 'badname.zip' }],
  );
});

test('FR-42 AC1: image and video targets use alt text or the link name', () => {
  assert.deepEqual(
    resolveMenuEntries({
      info: { srcUrl: 'https://cdn.example.com/pic.png' },
      suggestion: { alt: 'Holiday photo' },
    }),
    [{ url: 'https://cdn.example.com/pic.png', name: 'Holiday photo' }],
  );
  assert.deepEqual(
    resolveMenuEntries({
      info: { srcUrl: 'https://cdn.example.com/video.mp4' },
      suggestion: { alt: '', linkText: 'Demo clip' },
    }),
    [{ url: 'https://cdn.example.com/video.mp4', name: 'Demo clip' }],
  );
  assert.deepEqual(resolveMenuEntries({ info: { srcUrl: 'https://cdn.example.com/v.mp4' }, suggestion: {} }), [
    { url: 'https://cdn.example.com/v.mp4' },
  ]);
});

test('FR-42 AC1/AC3: selection sends every http/https URL, deduplicated, in order, guarded', () => {
  const info = {
    selectionText:
      'first https://example.com/a.zip, then http://example.com/b.zip. again https://example.com/a.zip plus http://localhost/skip and http://192.168.1.10/x.zip and javascript:alert(1) and mailto:a@b',
  };
  assert.deepEqual(resolveMenuEntries({ info }), [
    { url: 'https://example.com/a.zip' },
    { url: 'http://example.com/b.zip' },
  ]);
  assert.deepEqual(extractSelectionUrls('nothing'), []);
  assert.deepEqual(extractSelectionUrls('http://127.0.0.1:8000/f and file:///C:/x'), []);
});

test('link takes precedence over srcUrl and selectionText; blocked targets produce no entries', () => {
  assert.deepEqual(
    resolveMenuEntries({
      info: { linkUrl: 'https://example.com/a', srcUrl: 'https://example.com/b', selectionText: 'https://example.com/c' },
      suggestion: {},
    }),
    [{ url: 'https://example.com/a' }],
  );
  assert.deepEqual(resolveMenuEntries({ info: { linkUrl: 'http://localhost/x' } }), []);
  assert.deepEqual(resolveMenuEntries({ info: { linkUrl: 'http://192.168.1.10/x.zip' } }), []);
  assert.deepEqual(resolveMenuEntries({ info: { linkUrl: 'https://example.com/a', srcUrl: 'http://127.0.0.1/x' } }), [{ url: 'https://example.com/a' }]);
  assert.deepEqual(resolveMenuEntries({ info: { srcUrl: 'blob:https://example.com/uuid' } }), []);
  assert.deepEqual(resolveMenuEntries({ info: { srcUrl: 'data:image/png;base64,AAAA' } }), []);
  assert.deepEqual(resolveMenuEntries({ info: { linkUrl: 'javascript:alert(1)' } }), []);
  assert.deepEqual(resolveMenuEntries({ info: {} }), []);
});

test('page context falls back to the page URL so "Download with Blood IDM" works on a page', () => {
  assert.deepEqual(resolveMenuEntries({ info: { pageUrl: 'https://example.com/page' } }), [{ url: 'https://example.com/page' }]);
  assert.deepEqual(resolveMenuEntries({ info: { pageUrl: 'http://localhost/page' } }), []);
  assert.deepEqual(
    resolveMenuEntries({ info: { linkUrl: 'https://example.com/a.zip', pageUrl: 'https://example.com/page' } }),
    [{ url: 'https://example.com/a.zip' }],
  );
});
