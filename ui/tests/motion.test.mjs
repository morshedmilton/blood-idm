// Motion gate tests (§6.3, AC-UI-8): reduced motion applies final values synchronously and
// never creates an anime.js instance; callers never branch.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMotion, isReducedMotion, DURATIONS, EASINGS } from '../js/motion.js';

function makeEnv({ reduced = false, attr = 'auto', withAnime = true } = {}) {
  const calls = [];
  const anime = (opts) => {
    calls.push(opts);
    return { opts, cancel() {} };
  };
  const doc = { documentElement: { dataset: { motion: attr } } };
  const win = {
    document: doc,
    matchMedia: (q) => ({ matches: reduced && q === '(prefers-reduced-motion: reduce)' }),
    anime: withAnime ? anime : undefined,
  };
  return { win, doc, calls };
}

test('isReducedMotion: media query or data-motion="reduced"', () => {
  assert.equal(isReducedMotion(makeEnv({ reduced: true })), true);
  assert.equal(isReducedMotion(makeEnv({ attr: 'reduced' })), true);
  assert.equal(isReducedMotion(makeEnv({ reduced: false, attr: 'auto' })), false);
});

test('reduced motion: run applies final values synchronously and creates no anime instance', () => {
  const env = makeEnv({ reduced: true });
  const motion = createMotion({ win: env.win, doc: env.doc });
  assert.equal(motion.reduced(), true);
  const el = { style: {} };
  let completed = false;
  const inst = motion.run(el, { opacity: [0, 1], translateY: [8, 0] }, { final: { opacity: '1', transform: 'none' }, onComplete: () => { completed = true; } });
  assert.equal(inst, null);
  assert.equal(env.calls.length, 0);
  assert.equal(el.style.opacity, '1');
  assert.equal(el.style.transform, 'none');
  assert.equal(completed, true);
  assert.equal(motion.activeCount, 0);
});

test('data-motion="reduced" (Appearance setting) behaves like the media query', () => {
  const env = makeEnv({ reduced: false, attr: 'reduced' });
  const motion = createMotion({ win: env.win, doc: env.doc });
  const el = { style: {} };
  motion.toastIn(el);
  assert.equal(env.calls.length, 0);
  assert.equal(el.style.opacity, '1');
  assert.equal(el.style.transform, 'none');

  // every catalog helper is reduced-safe
  const line = { style: {} };
  const area = { style: {} };
  const kpi = { textContent: '0' };
  const completed = [];
  motion.screenEnter(el, [el, el, el]);
  motion.dialogEnter(el);
  motion.dialogExit(el, () => completed.push('dialog'));
  motion.drawerEnter(el);
  motion.drawerExit(el, () => completed.push('drawer'));
  motion.rowIn(el);
  motion.rowOut(el, () => completed.push('row'));
  motion.graphDraw(line, area, 123);
  motion.badgePop(el);
  motion.toastOut(el, () => completed.push('toast'));
  motion.kpiCount(kpi, 42);
  motion.arrowNudge(el);
  motion.pressDown(el);
  motion.pressUp(el);
  assert.equal(env.calls.length, 0);
  assert.equal(line.style.strokeDashoffset, '0');
  assert.equal(area.style.opacity, '1');
  assert.equal(kpi.textContent, '42');
  assert.deepEqual(completed, ['dialog', 'drawer', 'row', 'toast']);
});

test('normal motion: anime.js is called with token durations/easings and instances complete', () => {
  const env = makeEnv();
  const motion = createMotion({ win: env.win, doc: env.doc });
  assert.equal(motion.reduced(), false);
  const el = { style: {} };
  let completed = false;
  const inst = motion.run(el, { opacity: [0, 1] }, { duration: DURATIONS.enter, easing: EASINGS.out, onComplete: () => { completed = true; } });
  assert.ok(inst);
  assert.equal(env.calls.length, 1);
  assert.equal(env.calls[0].targets, el);
  assert.equal(env.calls[0].duration, 240);
  assert.equal(env.calls[0].easing, 'cubicBezier(0.22, 1, 0.36, 1)');
  assert.equal(motion.activeCount, 1);
  env.calls[0].complete();
  assert.equal(completed, true);
  assert.equal(motion.activeCount, 0);
});

test('at most 3 concurrent anime.js instances; extras get final values synchronously', () => {
  const env = makeEnv();
  const motion = createMotion({ win: env.win, doc: env.doc });
  const els = Array.from({ length: 4 }, () => ({ style: {} }));
  for (let i = 0; i < 3; i += 1) assert.ok(motion.run(els[i], { opacity: [0, 1] }));
  assert.equal(motion.activeCount, 3);
  let done = false;
  const fourth = motion.run(els[3], { opacity: [0, 1] }, { final: { opacity: '1' }, onComplete: () => { done = true; } });
  assert.equal(fourth, null);
  assert.equal(env.calls.length, 3);
  assert.equal(els[3].style.opacity, '1');
  assert.equal(done, true);
});

test('motion catalog helpers use the documented durations and easings', () => {
  const env = makeEnv();
  const motion = createMotion({ win: env.win, doc: env.doc });
  const el = { style: {} };
  // each helper frees its instance on complete, keeping us under the 3-instance cap
  const mk = (opts) => opts.targets;
  motion.dialogEnter(el);
  assert.equal(env.calls.at(-1).duration, 240);
  env.calls.at(-1).complete();
  motion.dialogExit(el);
  assert.equal(env.calls.at(-1).duration, 160);
  assert.equal(env.calls.at(-1).easing, EASINGS.in);
  env.calls.at(-1).complete();
  motion.drawerEnter(el);
  assert.equal(env.calls.at(-1).duration, 240);
  env.calls.at(-1).complete();
  motion.rowIn(el);
  assert.equal(env.calls.at(-1).duration, 160);
  env.calls.at(-1).complete();
  motion.badgePop(el);
  assert.equal(env.calls.at(-1).easing, EASINGS.spring);
  env.calls.at(-1).complete();
  motion.toastIn(el);
  assert.equal(env.calls.at(-1).duration, 240);
  env.calls.at(-1).complete();
  motion.toastOut(el);
  assert.equal(env.calls.at(-1).duration, 160);
  env.calls.at(-1).complete();
  motion.arrowNudge(el);
  assert.equal(env.calls.at(-1).duration, 180);
  env.calls.at(-1).complete();
  motion.pressDown(el);
  assert.equal(env.calls.at(-1).duration, 90);
  env.calls.at(-1).complete();
  assert.ok(mk);
});

test('graphDraw normal: dashed line drawn once and restored on complete', () => {
  const env = makeEnv();
  const motion = createMotion({ win: env.win, doc: env.doc });
  const line = { style: {} };
  const area = { style: {} };
  const inst = motion.graphDraw(line, area, 250);
  assert.ok(inst);
  assert.equal(line.style.strokeDasharray, '250');
  assert.equal(line.style.strokeDashoffset, '250');
  assert.equal(env.calls[0].duration, 400);
  assert.equal(env.calls[0].easing, EASINGS.out);
  // drive the update hook to the end
  env.calls[0].update();
  env.calls[0].complete();
  assert.equal(line.style.strokeDashoffset, '');
  assert.equal(line.style.strokeDasharray, '');
});

test('kpiCount: skips values > 9999 / non-numbers; reduced sets text immediately', () => {
  const env = makeEnv({ reduced: true, attr: 'reduced' });
  const motion = createMotion({ win: env.win, doc: env.doc });
  const el = { textContent: '0' };
  assert.equal(motion.kpiCount(el, 50000), null);
  assert.equal(el.textContent, '0');
  assert.equal(motion.kpiCount(el, 'abc'), null);
  assert.equal(motion.kpiCount(el, 12), null);
  assert.equal(el.textContent, '12');

  const env2 = makeEnv();
  const m2 = createMotion({ win: env2.win, doc: env2.doc });
  const el2 = { textContent: '' };
  const inst = m2.kpiCount(el2, 7);
  assert.ok(inst);
  assert.equal(env2.calls[0].duration, 320);
  env2.calls[0].complete();
  assert.equal(el2.textContent, '7');
});

test('no anime.js global: falls back to synchronous final values', () => {
  const env = makeEnv({ withAnime: false });
  const motion = createMotion({ win: env.win, doc: env.doc });
  assert.equal(motion.animeAvailable, false);
  const el = { style: {} };
  let done = false;
  const inst = motion.run(el, { opacity: [0, 1] }, { final: { opacity: '1' }, onComplete: () => { done = true; } });
  assert.equal(inst, null);
  assert.equal(el.style.opacity, '1');
  assert.equal(done, true);
});
