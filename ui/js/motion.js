// Single gate for every anime.js call (§6). Callers never branch on reduced motion;
// when reduced (media query or <html data-motion="reduced">) final values are applied synchronously.

export const EASINGS = {
  out: 'cubicBezier(0.22, 1, 0.36, 1)',
  in: 'cubicBezier(0.4, 0, 1, 1)',
  spring: 'cubicBezier(0.34, 1.56, 0.64, 1)',
};

export const DURATIONS = {
  press: 90, fast: 160, base: 180, enter: 240, draw: 400, count: 320, nudge: 180,
};

export function isReducedMotion({ win = globalThis, doc = null } = {}) {
  const d = doc || (win && win.document) || null;
  const html = d && d.documentElement;
  const attr = html && html.dataset ? html.dataset.motion : 'auto';
  if (attr === 'reduced') return true;
  try {
    if (win && typeof win.matchMedia === 'function' && win.matchMedia('(prefers-reduced-motion: reduce)').matches) return true;
  } catch {
    /* matchMedia unavailable */
  }
  return false;
}

export function createMotion({ win = globalThis, doc = null, maxConcurrent = 3 } = {}) {
  const d = doc || (win && win.document) || null;
  const animeFn = win && typeof win.anime === 'function' ? win.anime : null;
  const active = new Set();

  function reduced() {
    return isReducedMotion({ win, doc: d });
  }

  function applyFinal(el, final) {
    if (!el || !el.style || !final) return;
    for (const [k, v] of Object.entries(final)) el.style[k] = v;
  }

  /// Runs one anime.js animation on a single element; returns the instance or null.
  function run(el, params = {}, { duration = DURATIONS.base, easing = EASINGS.out, delay = 0, final = null, onComplete = null } = {}) {
    if (!el) {
      if (onComplete) onComplete();
      return null;
    }
    if (reduced() || !animeFn || active.size >= maxConcurrent) {
      applyFinal(el, final);
      if (onComplete) onComplete();
      return null;
    }
    let inst = null;
    inst = animeFn({
      targets: el,
      duration,
      easing,
      delay,
      ...params,
      complete: () => {
        if (inst) active.delete(inst);
        if (onComplete) onComplete();
      },
    });
    if (inst) active.add(inst);
    return inst;
  }

  const finalNone = { opacity: '1', transform: 'none' };

  return {
    reduced,
    run,
    get activeCount() { return active.size; },
    get animeAvailable() { return Boolean(animeFn); },

    // M1 — screen enter
    screenEnter(container, children = []) {
      run(container, { opacity: [0, 1], translateY: [8, 0] }, { duration: DURATIONS.base, final: finalNone });
      [...children].slice(0, 6).forEach((child, i) => {
        run(child, { opacity: [0, 1], translateY: [8, 0] }, { duration: DURATIONS.base, delay: i * 20, final: finalNone });
      });
    },

    // M2 — dialog / drawer
    dialogEnter(el) { run(el, { opacity: [0, 1], scale: [0.98, 1] }, { duration: DURATIONS.enter, final: finalNone }); },
    dialogExit(el, done) { run(el, { opacity: [1, 0], scale: [1, 0.98] }, { duration: DURATIONS.fast, easing: EASINGS.in, final: { opacity: '0' }, onComplete: done }); },
    drawerEnter(el) { run(el, { opacity: [0, 1], translateX: [12, 0] }, { duration: DURATIONS.enter, final: finalNone }); },
    drawerExit(el, done) { run(el, { opacity: [1, 0], translateX: [0, 12] }, { duration: DURATIONS.fast, easing: EASINGS.in, final: { opacity: '0' }, onComplete: done }); },

    // M3 — row enter / remove
    rowIn(el) { run(el, { opacity: [0, 1], translateY: [4, 0] }, { duration: DURATIONS.fast, final: finalNone }); },
    rowOut(el, done) { run(el, { opacity: [1, 0], translateY: [0, 4] }, { duration: DURATIONS.fast, easing: EASINGS.in, final: { opacity: '0' }, onComplete: done }); },

    // M6 — speed graph draw (once)
    graphDraw(line, area, length) {
      if (!line) return null;
      if (reduced() || !animeFn || active.size >= maxConcurrent) {
        if (line.style) { line.style.strokeDasharray = ''; line.style.strokeDashoffset = '0'; }
        if (area && area.style) area.style.opacity = '1';
        return null;
      }
      if (length > 0 && line.style) {
        line.style.strokeDasharray = String(length);
        line.style.strokeDashoffset = String(length);
      }
      const obj = { d: length };
      if (area && area.style) area.style.opacity = '0';
      let inst = null;
      inst = animeFn({
        targets: obj,
        d: [length, 0],
        duration: DURATIONS.draw,
        easing: EASINGS.out,
        update: () => { if (line.style) line.style.strokeDashoffset = String(obj.d); },
        complete: () => {
          if (inst) active.delete(inst);
          if (line.style) { line.style.strokeDasharray = ''; line.style.strokeDashoffset = ''; }
        },
      });
      if (inst) active.add(inst);
      if (area) {
        const areaInst = run(area, { opacity: [0, 1] }, { duration: 300, final: { opacity: '1' } });
        return areaInst || inst;
      }
      return inst;
    },

    // M8 — badge pop
    badgePop(el) { run(el, { scale: [1.12, 1], opacity: [0.7, 1] }, { duration: DURATIONS.base, easing: EASINGS.spring, final: { transform: 'none', opacity: '1' } }); },

    // M10 — toast
    toastIn(el) { run(el, { opacity: [0, 1], translateY: [12, 0] }, { duration: DURATIONS.enter, final: finalNone }); },
    toastOut(el, done) { run(el, { opacity: [1, 0], translateY: [0, 12] }, { duration: DURATIONS.fast, easing: EASINGS.in, final: { opacity: '0' }, onComplete: done }); },

    // M11 — KPI count-up (skipped for values > 9999 or non-numbers; appended by caller)
    kpiCount(el, to) {
      if (!el) return null;
      const target = Number(to);
      if (!Number.isFinite(target) || target > 9999 || target < 0) return null;
      if (reduced() || !animeFn || active.size >= maxConcurrent) {
        el.textContent = String(Math.round(target));
        return null;
      }
      const obj = { v: 0 };
      let inst = null;
      inst = animeFn({
        targets: obj,
        v: [0, target],
        duration: DURATIONS.count,
        easing: EASINGS.out,
        round: 1,
        update: () => { el.textContent = String(Math.round(obj.v)); },
        complete: () => {
          if (inst) active.delete(inst);
          el.textContent = String(Math.round(target));
        },
      });
      if (inst) active.add(inst);
      return inst;
    },

    // M7 — button press / release
    pressDown(el) { run(el, { scale: [1, 0.97] }, { duration: DURATIONS.press, easing: EASINGS.out, final: { transform: 'none' } }); },
    pressUp(el) { run(el, { scale: [0.97, 1] }, { duration: DURATIONS.press, easing: EASINGS.out, final: { transform: 'none' } }); },

    // M13 — arrow nudge
    arrowNudge(el) { run(el, { translateY: [0, 2, 0] }, { duration: DURATIONS.nudge, final: { transform: 'none' } }); },
  };
}
