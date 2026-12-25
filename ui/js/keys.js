// Keyboard maps and roving-focus helpers (§7.2). Pure functions; DOM wiring lives in app.js.

export const ROUTES = ['dashboard', 'active', 'completed', 'categories', 'scheduler', 'settings'];

export const SCREEN_TITLES = {
  dashboard: 'Dashboard',
  active: 'Active',
  completed: 'Completed',
  categories: 'Categories',
  scheduler: 'Scheduler',
  settings: 'Settings',
};

export function isEditableTarget(target) {
  if (!target) return false;
  const tag = String(target.tagName || '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
  return target.isContentEditable === true;
}

/// Global shortcuts (§7.2). Shortcuts do not fire in text inputs or while a modal is open.
export function mapGlobalKey(ev, { editable = false, modalOpen = false } = {}) {
  if (!ev || typeof ev.key !== 'string') return null;
  const key = ev.key;
  if (key === 'Escape') return modalOpen ? 'escape' : null;
  if (modalOpen) return null;
  if (editable) return null;
  const ctrl = Boolean(ev.ctrlKey || ev.metaKey);
  if (ctrl && !ev.altKey && (key === 'n' || key === 'N')) return 'open-add-url';
  if (ctrl && !ev.altKey && (key === 'f' || key === 'F')) return 'focus-search';
  if (key === '/' && !ctrl && !ev.altKey) return 'focus-search';
  if (ev.altKey && !ctrl && !ev.shiftKey) {
    const n = Number(key);
    if (Number.isInteger(n) && n >= 1 && n <= 6) return `route:${ROUTES[n - 1]}`;
  }
  return null;
}

/// Table keys (§7.2): ↑/↓/Home/End, Space, Ctrl+A, Enter, P, Delete, Shift+F10 / Menu key.
export function mapTableKey(ev, { editable = false } = {}) {
  if (!ev || typeof ev.key !== 'string') return null;
  if (editable) return null;
  const key = ev.key;
  const ctrl = Boolean(ev.ctrlKey || ev.metaKey);
  if (key === 'ArrowDown') return { type: 'move', delta: 1 };
  if (key === 'ArrowUp') return { type: 'move', delta: -1 };
  if (key === 'Home') return { type: 'edge', edge: 'first' };
  if (key === 'End') return { type: 'edge', edge: 'last' };
  if (key === ' ' || key === 'Spacebar') return { type: 'toggle-select' };
  if (ctrl && (key === 'a' || key === 'A')) return { type: 'select-all' };
  if (key === 'Enter') return { type: 'open' };
  if (!ctrl && !ev.altKey && (key === 'p' || key === 'P')) return { type: 'pause-resume' };
  if (key === 'Delete') return { type: 'delete' };
  if (key === 'ContextMenu' || (ev.shiftKey && key === 'F10')) return { type: 'context-menu' };
  return null;
}

export function clampIndex(index, length) {
  if (!Number.isFinite(length) || length <= 0) return -1;
  return Math.min(length - 1, Math.max(0, index));
}

export function nextRovingIndex(current, length, delta) {
  if (!Number.isFinite(length) || length <= 0) return -1;
  return clampIndex((current < 0 ? 0 : current) + delta, length);
}

export function edgeIndex(length, edge) {
  if (!Number.isFinite(length) || length <= 0) return -1;
  return edge === 'first' ? 0 : length - 1;
}

/// Menu roving focus: wraps on ↑/↓, Home/End jump. `indexes` = focusable (enabled) item indexes.
export function menuNavigate(indexes, currentIndex, key) {
  if (!Array.isArray(indexes) || indexes.length === 0) return -1;
  const pos = indexes.indexOf(currentIndex);
  if (key === 'ArrowDown') return indexes[(pos + 1 + indexes.length) % indexes.length];
  if (key === 'ArrowUp') return indexes[(pos - 1 + indexes.length) % indexes.length];
  if (key === 'Home') return indexes[0];
  if (key === 'End') return indexes[indexes.length - 1];
  return currentIndex;
}
