import test from 'node:test';
import assert from 'node:assert/strict';
import { handoffAllowed, hostnameBlocked, isHttpUrl, stripFragment, hostOf } from '../src/core/url-guard.js';

test('FR-45 AC3: loopback, private, localhost, reserved and non-http URLs are never handed off', () => {
  const blocked = [
    'http://192.168.1.10/x.zip',
    'http://127.0.0.1:8000/f',
    'http://localhost/f',
    'http://[::1]/f',
    'file:///C:/x',
    'http://10.0.0.5/f',
    'http://172.16.0.1/f',
    'http://172.31.255.255/f',
    'http://169.254.1.1/f',
    'http://0.0.0.0/f',
    'http://100.64.0.1/f',
    'http://192.0.0.1/f',
    'http://192.0.2.1/f',
    'http://198.18.0.1/f',
    'http://198.51.100.1/f',
    'http://203.0.113.1/f',
    'http://224.0.0.1/f',
    'http://240.0.0.1/f',
    'http://255.255.255.255/f',
    'http://app.localhost/f',
    'http://[::]/f',
    'http://[fe80::1]/f',
    'http://[fc00::1]/f',
    'http://[fd12:3456::1]/f',
    'http://[ff02::1]/f',
    'http://[::ffff:192.168.1.5]/f',
    'http://[2001:db8::1]/f',
    'https://192.168.0.1/f',
    'blob:https://example.com/uuid',
    'data:text/plain,hello',
    'javascript:alert(1)',
    'mailto:a@b.example',
    'ftp://example.com/f',
    'chrome://settings',
    'not a url',
    '',
  ];
  for (const url of blocked) assert.equal(handoffAllowed(url), false, url);
});

test('public http/https hosts and addresses are allowed', () => {
  const allowed = [
    'http://example.com/a.zip',
    'https://example.com/path/file.mp4?x=1#frag',
    'http://8.8.8.8/x',
    'http://172.15.0.1/x',
    'http://172.32.0.1/x',
    'http://192.169.0.1/x',
    'http://[2001:4860:4860::8888]/x',
    'https://cdn.example.co.uk/f',
    'http://[64:ff9b::8.8.8.8]/x',
  ];
  for (const url of allowed) assert.equal(handoffAllowed(url), true, url);
});

test('hostnameBlocked covers hostnames and literal addresses directly', () => {
  assert.equal(hostnameBlocked('localhost'), true);
  assert.equal(hostnameBlocked('LOCALHOST'), true);
  assert.equal(hostnameBlocked('a.b.localhost'), true);
  assert.equal(hostnameBlocked('example.com'), false);
  assert.equal(hostnameBlocked('127.0.0.1'), true);
  assert.equal(hostnameBlocked('[::1]'), true);
  assert.equal(hostnameBlocked('::1'), true);
  assert.equal(hostnameBlocked('[2001:4860:4860::8888]'), false);
  assert.equal(hostnameBlocked(''), true);
});

test('stripFragment and hostOf implement the §6.1 URL rules', () => {
  assert.equal(stripFragment('https://example.com/a.zip#section'), 'https://example.com/a.zip');
  assert.equal(stripFragment('https://example.com/a.zip'), 'https://example.com/a.zip');
  assert.equal(stripFragment('https://example.com/a?x=1#frag'), 'https://example.com/a?x=1');
  assert.equal(stripFragment(''), '');
  assert.equal(hostOf('https://cdn.example.com:8443/a.bin'), 'cdn.example.com');
  assert.equal(hostOf('http://[::1]/x'), '[::1]');
  assert.equal(hostOf('file:///C:/x'), '');
  assert.equal(isHttpUrl('https://example.com'), true);
  assert.equal(isHttpUrl('ftp://example.com'), false);
  assert.equal(isHttpUrl('http://example.com'), true);
});
