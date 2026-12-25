// Check C1 (ui-spec §5.3, AC-UI-5): WCAG 2.2 relative-luminance contrast ratios for the token palette.
// Reads styles/tokens.css and verifies every foreground/background pair stated in the spec table.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const tokensCss = readFileSync(join(here, '..', 'styles', 'tokens.css'), 'utf8');

function token(name) {
  const m = tokensCss.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})\\b`));
  assert.ok(m, `token --${name} must be defined in tokens.css`);
  return m[1].toUpperCase();
}

function channel(v) {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex) {
  const m = /^#([0-9a-fA-F]{6})$/.exec(hex);
  assert.ok(m, `bad hex ${hex}`);
  const n = parseInt(m[1], 16);
  const r = channel((n >> 16) & 255);
  const g = channel((n >> 8) & 255);
  const b = channel(n & 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a, b) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function approx(actual, expected, tol = 0.02) {
  assert.ok(Math.abs(actual - expected) <= tol, `expected ${expected}±${tol}, got ${actual.toFixed(3)}`);
}

const INK_700 = '#1C1E29';
const INK_800 = '#101218';
const INK_900 = '#07080C';

test('tokens.css defines every brand, surface and state color from §5.1', () => {
  assert.equal(token('crimson-700'), '#C1121F');
  assert.equal(token('crimson-500'), '#E5383B');
  assert.equal(token('crimson-300'), '#FF6B6E');
  assert.equal(token('text-1'), '#FFFFFF');
  assert.equal(token('text-2'), '#F0CFD2');
  assert.equal(token('text-3'), '#A7AAB8');
  assert.equal(token('text-on-accent'), '#FFFFFF');
  assert.equal(token('text-on-accent-dark'), '#07080C');
  assert.equal(token('state-queued'), '#8CCBFF');
  assert.equal(token('state-downloading'), '#FF6B6E');
  assert.equal(token('state-paused'), '#FFD166');
  assert.equal(token('state-complete'), '#4CD995');
  assert.equal(token('state-error'), '#FF8A8C');
  assert.equal(token('focus-ring'), '#FFD9DA');
  assert.equal(token('ink-700'), INK_700);
  assert.equal(token('ink-800'), INK_800);
  assert.equal(token('ink-900'), INK_900);
});

test('text pairs on the lightest glass composite (--ink-700) pass AA 4.5:1 and match §5.3', () => {
  const rows = [
    ['text-1', 16.57],
    ['text-2', 11.49],
    ['text-3', 7.17],
    ['state-queued', 9.55],
    ['state-downloading', 5.98],
    ['state-paused', 11.49],
    ['state-complete', 9.21],
    ['state-error', 7.31],
  ];
  for (const [name, expected] of rows) {
    const ratio = contrast(token(name), INK_700);
    approx(ratio, expected);
    assert.ok(ratio >= 4.5, `${name} on ink-700 must be ≥4.5, got ${ratio.toFixed(2)}`);
  }
});

test('state colors on --ink-800 match §5.3', () => {
  const rows = [
    ['state-queued', 10.79],
    ['state-downloading', 6.76],
    ['state-complete', 10.40],
    ['state-error', 8.26],
  ];
  for (const [name, expected] of rows) {
    const ratio = contrast(token(name), INK_800);
    approx(ratio, expected);
    assert.ok(ratio >= 4.5, `${name} on ink-800 must be ≥4.5, got ${ratio.toFixed(2)}`);
  }
});

test('button pairs: primary uses crimson-700 + white (passes); crimson-500 + white is large-text-only', () => {
  const primary = contrast(token('text-on-accent'), token('crimson-700'));
  approx(primary, 6.22);
  assert.ok(primary >= 4.5);

  const darkOnAccent = contrast(token('text-on-accent-dark'), token('crimson-500'));
  approx(darkOnAccent, 4.73);
  assert.ok(darkOnAccent >= 4.5);

  const whiteOnCrimson500 = contrast('#FFFFFF', token('crimson-500'));
  approx(whiteOnCrimson500, 4.23);
  assert.ok(whiteOnCrimson500 < 4.5, '#FFFFFF on --crimson-500 must be flagged as failing AA normal text');
  assert.ok(whiteOnCrimson500 >= 3, 'still acceptable for large text / non-text graphics (≥3:1)');

  const darkOnHighlight = contrast('#07080C', token('crimson-300'));
  approx(darkOnHighlight, 7.23);
  assert.ok(darkOnHighlight >= 4.5);
});

test('focus ring contrast ≥ 3:1 on ink-700 and ink-900', () => {
  const on700 = contrast(token('focus-ring'), INK_700);
  approx(on700, 12.78);
  assert.ok(on700 >= 3);
  const on900 = contrast(token('focus-ring'), INK_900);
  approx(on900, 15.43);
  assert.ok(on900 >= 3);
});
