// Keyboard map and roving-focus helpers (node:test, stdlib only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../js/keys.js';

const keyEv = (key, mods = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

test('ROUTES / SCREEN_TITLES: six screens in sidebar order', () => {
  assert.deepEqual(K.ROUTES, ['dashboard', 'active', 'completed', 'categories', 'scheduler', 'settings']);
  assert.equal(K.ROUTES.length, 6);
  assert.equal(K.SCREEN_TITLES.dashboard, 'Dashboard');
  assert.equal(K.SCREEN_TITLES.settings, 'Settings');
});

test('global: Ctrl+N, Ctrl+F, /, Alt+1..6', () => {
  assert.equal(K.mapGlobalKey(keyEv('n', { ctrlKey: true })), 'open-add-url');
  assert.equal(K.mapGlobalKey(keyEv('N', { metaKey: true })), 'open-add-url');
  assert.equal(K.mapGlobalKey(keyEv('f', { ctrlKey: true })), 'focus-search');
  assert.equal(K.mapGlobalKey(keyEv('/')), 'focus-search');
  assert.equal(K.mapGlobalKey(keyEv('1', { altKey: true })), 'route:dashboard');
  assert.equal(K.mapGlobalKey(keyEv('2', { altKey: true })), 'route:active');
  assert.equal(K.mapGlobalKey(keyEv('3', { altKey: true })), 'route:completed');
  assert.equal(K.mapGlobalKey(keyEv('4', { altKey: true })), 'route:categories');
  assert.equal(K.mapGlobalKey(keyEv('5', { altKey: true })), 'route:scheduler');
  assert.equal(K.mapGlobalKey(keyEv('6', { altKey: true })), 'route:settings');
  assert.equal(K.mapGlobalKey(keyEv('7', { altKey: true })), null);
  assert.equal(K.mapGlobalKey(keyEv('n')), null);
  assert.equal(K.mapGlobalKey(keyEv('x')), null);
});

test('global shortcuts do not fire in text inputs or while a modal is open; Esc closes the modal', () => {
  assert.equal(K.mapGlobalKey(keyEv('n', { ctrlKey: true }), { editable: true }), null);
  assert.equal(K.mapGlobalKey(keyEv('/'), { editable: true }), null);
  assert.equal(K.mapGlobalKey(keyEv('1', { altKey: true }), { editable: true }), null);
  assert.equal(K.mapGlobalKey(keyEv('n', { ctrlKey: true }), { modalOpen: true }), null);
  assert.equal(K.mapGlobalKey(keyEv('Escape'), { modalOpen: true }), 'escape');
  assert.equal(K.mapGlobalKey(keyEv('Escape'), { modalOpen: false }), null);
  assert.equal(K.mapGlobalKey(null), null);
});

test('table keys: arrows, Home/End, Space, Ctrl+A, Enter, P, Delete, Shift+F10 / Menu', () => {
  assert.deepEqual(K.mapTableKey(keyEv('ArrowDown')), { type: 'move', delta: 1 });
  assert.deepEqual(K.mapTableKey(keyEv('ArrowUp')), { type: 'move', delta: -1 });
  assert.deepEqual(K.mapTableKey(keyEv('Home')), { type: 'edge', edge: 'first' });
  assert.deepEqual(K.mapTableKey(keyEv('End')), { type: 'edge', edge: 'last' });
  assert.deepEqual(K.mapTableKey(keyEv(' ')), { type: 'toggle-select' });
  assert.deepEqual(K.mapTableKey(keyEv('a', { ctrlKey: true })), { type: 'select-all' });
  assert.deepEqual(K.mapTableKey(keyEv('Enter')), { type: 'open' });
  assert.deepEqual(K.mapTableKey(keyEv('p')), { type: 'pause-resume' });
  assert.deepEqual(K.mapTableKey(keyEv('P')), { type: 'pause-resume' });
  assert.deepEqual(K.mapTableKey(keyEv('Delete')), { type: 'delete' });
  assert.deepEqual(K.mapTableKey(keyEv('F10', { shiftKey: true })), { type: 'context-menu' });
  assert.deepEqual(K.mapTableKey(keyEv('ContextMenu')), { type: 'context-menu' });
  assert.equal(K.mapTableKey(keyEv('x')), null);
  assert.equal(K.mapTableKey(keyEv('p'), { editable: true }), null);
  assert.equal(K.mapTableKey(keyEv('p', { altKey: true })), null);
});

test('isEditableTarget', () => {
  assert.equal(K.isEditableTarget({ tagName: 'INPUT' }), true);
  assert.equal(K.isEditableTarget({ tagName: 'textarea' }), true);
  assert.equal(K.isEditableTarget({ tagName: 'SELECT' }), true);
  assert.equal(K.isEditableTarget({ tagName: 'DIV', isContentEditable: true }), true);
  assert.equal(K.isEditableTarget({ tagName: 'TR' }), false);
  assert.equal(K.isEditableTarget(null), false);
});

test('roving helpers: clampIndex, nextRovingIndex, edgeIndex, menuNavigate', () => {
  assert.equal(K.clampIndex(5, 3), 2);
  assert.equal(K.clampIndex(-1, 3), 0);
  assert.equal(K.clampIndex(0, 0), -1);
  assert.equal(K.nextRovingIndex(0, 3, 1), 1);
  assert.equal(K.nextRovingIndex(2, 3, 1), 2);
  assert.equal(K.nextRovingIndex(-1, 3, 1), 1);
  assert.equal(K.edgeIndex(3, 'first'), 0);
  assert.equal(K.edgeIndex(3, 'last'), 2);
  assert.equal(K.edgeIndex(0, 'last'), -1);

  const enabled = [0, 2, 4];
  assert.equal(K.menuNavigate(enabled, 0, 'ArrowDown'), 2);
  assert.equal(K.menuNavigate(enabled, 4, 'ArrowDown'), 0);
  assert.equal(K.menuNavigate(enabled, 0, 'ArrowUp'), 4);
  assert.equal(K.menuNavigate(enabled, 2, 'Home'), 0);
  assert.equal(K.menuNavigate(enabled, 2, 'End'), 4);
  assert.equal(K.menuNavigate(enabled, 2, 'x'), 2);
  assert.equal(K.menuNavigate([], 0, 'ArrowDown'), -1);
});
