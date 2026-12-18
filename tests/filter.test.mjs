// Unit test for the tracking filter (One Euro) and the people tracker (stable ids,
// follow one child).
// Run: node tests/filter.test.mjs
import { createPointFilter } from '../web/kit/tracking/filter.js';
import { createPeopleTracker } from '../web/kit/tracking/people.js';

let fail = 0;
function check(name, ok, info = '') {
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${info ? ': ' + info : ''}`);
}

// Repeatable noise.
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) - 0.5;
const DT = 1 / 30;

// The old smoothing (before the One Euro filter): EMA with alpha 0.5.
const oldEma = () => { let x = null; return { filter(n) { x = x === null ? n : x + 0.5 * (n - x); return { x }; } }; };

function jitterRatio(f) {   // RMS of the input noise / RMS of the output noise
  seed = 7;
  let si = 0, so = 0;
  for (let i = 0; i < 300; i++) {
    const nx = 0.5 + rnd() * 0.01;                 // 1% of the screen height
    const p = f.filter(nx, 0.5 + rnd() * 0.01, DT);
    if (i > 30) { si += (nx - 0.5) ** 2; so += (p.x - 0.5) ** 2; }
  }
  return Math.sqrt(si / so);
}
function lagOf(f) {          // a hand moving 2 screen heights per second, after 0.5 s
  let p = null;
  for (let i = 0; i <= 15; i++) p = f.filter(0.2 + 2 * i * DT, 0.5, DT);
  return 0.2 + 2 * 15 * DT - p.x;
}

// 1. A still point with jitter: less jitter than the old smoothing.
{
  const now = jitterRatio(createPointFilter()), old = jitterRatio(oldEma());
  check('still point: jitter at least 1.5x smaller than the old smoothing', now > old * 1.5, `new x${now.toFixed(2)}, old x${old.toFixed(2)}`);
}

// 2. A fast move: much less lag than the old smoothing.
{
  const now = lagOf(createPointFilter()), old = lagOf(oldEma());
  check('fast move: lag under half of the old smoothing', now < old / 2, `new ${now.toFixed(3)}, old ${old.toFixed(3)}`);
  check('fast move: lag under 3% of the screen height', now < 0.03);
}

// 3. A jump to a new place: the point arrives within 10 frames.
{
  const f = createPointFilter();
  for (let i = 0; i < 20; i++) f.filter(0.2, 0.5, DT);
  let p = null;
  for (let i = 0; i < 10; i++) p = f.filter(0.6, 0.5, DT);
  check('jump: within 2% after 10 frames', Math.abs(p.x - 0.6) < 0.02, `x ${p.x.toFixed(4)}`);
}

// People: a person is 33 landmarks; only shoulders, hips and the nose matter here.
function person(cx, headY, vis = 1) {
  const lms = Array.from({ length: 33 }, () => ({ x: cx, y: headY + 0.3, visibility: 0 }));
  lms[0] = { x: cx, y: headY, visibility: vis };
  for (const [i, dx, dy] of [[11, -0.05, 0.15], [12, 0.05, 0.15], [23, -0.04, 0.4], [24, 0.04, 0.4]]) {
    lms[i] = { x: cx + dx, y: headY + dy, visibility: vis };
  }
  return lms;
}

// 4. Stable ids when MediaPipe swaps the order of two people.
{
  const t = createPeopleTracker();
  const a = person(0.3, 0.2), b = person(0.7, 0.45);
  const r1 = t.update([a, b], DT);
  const r2 = t.update([b, a], DT);
  const idOf = (r, x) => r.find((p) => Math.abs(p.center.x - x) < 0.05).id;
  check('ids stay with the same body after a swap', idOf(r1, 0.3) === idOf(r2, 0.3) && idOf(r1, 0.7) === idOf(r2, 0.7));
}

// 5. Follow one child: lock onto the lowest head (the child), keep it when the
//    parent walks past, and switch only after the child is gone for a second.
{
  const t = createPeopleTracker({ lostSecs: 1.0 });
  const parent = person(0.3, 0.1), child = person(0.7, 0.45);
  const r = t.update([parent, child], DT);
  const childId = r.find((p) => p.center.x > 0.5).id;
  check('locks onto the child (lowest head)', t.locked === childId);

  // The parent walks to the middle; the child stays.
  for (let i = 0; i < 20; i++) t.update([person(0.3 + i * 0.01, 0.1), child], DT);
  check('keeps the child while the parent moves', t.locked === childId);

  // The child leaves the picture for 0.5 s: no switch yet.
  for (let i = 0; i < 15; i++) t.update([parent], DT);
  check('no switch after 0.5 s without the child', t.locked === childId);

  // Gone for more than 1 s: follow the person who is still there.
  for (let i = 0; i < 20; i++) t.update([parent], DT);
  check('switches after 1 s without the child', t.locked !== childId && t.locked !== null);
}

console.log(fail ? `\n${fail} failed` : '\nall passed');
process.exit(fail ? 1 : 0);
