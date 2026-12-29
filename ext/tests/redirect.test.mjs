import test from 'node:test';
import assert from 'node:assert/strict';
import { createRedirectMap } from '../src/core/redirect.js';

test('redirect map follows observed chains with a loop guard', () => {
  const map = createRedirectMap(10);
  map.remember('https://example.com/dl', 'https://cdn.example.com/file.zip');
  assert.equal(map.resolve('https://example.com/dl'), 'https://cdn.example.com/file.zip');
  assert.equal(map.resolve('https://example.com/other.zip'), 'https://example.com/other.zip');
  map.remember('https://example.com/a', 'https://example.com/b');
  map.remember('https://example.com/b', 'https://example.com/c');
  assert.equal(map.resolve('https://example.com/a'), 'https://example.com/c');
  map.remember('https://example.com/c', 'https://example.com/a');
  assert.equal(map.resolve('https://example.com/a'), 'https://example.com/c');
  map.remember('https://example.com/x', 'javascript:alert(1)');
  assert.equal(map.resolve('https://example.com/x'), 'https://example.com/x');
});
