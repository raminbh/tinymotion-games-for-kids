// Drive the Car: steer a smiling car to a ball with your arms.
//
// TV + camera game. A see-through road runs across the bottom of the screen
// (where the child's feet are), so the middle stays free and the child sees
// himself. One ball drops from the sky onto the left or right part of the road,
// bounces and waits there: nothing rolls away, nothing is missed, no hurry.
// The child steers the car to the ball:
//   1. Arms: both hands wide apart, tilted like a steering wheel or airplane
//      wings. The car goes to the side of the lower hand; level arms bring it
//      back to the middle (position control: no overshoot to learn).
//   2. Walk / lean: when the arms are not spread, the car follows the body
//      center left and right (also works in motion-only mode).
//   3. Parent tap: a tap anywhere sends the car to that place.
// The car reaches the ball: the car hops, a soft horn, the ball pops into
// confetti, the voice says the ball and its color, a star. The next ball drops
// on the other side. After 9 s without a catch the ball wiggles and the voice
// asks "ball, where?".
//
// Languages: this file has NO text for people. Title, hint and option labels
// are in web/lang/<code>.js games['drive-car']; voice words are in words.

import * as THREE from 'three';
import { COLORS, makeCar, makeBall, makeShadow, disposeTree, toyPaint } from '../../kit/toys.js';
import { createBlink, popIn, squash } from '../../kit/anim.js';
import { makeRoad } from '../../kit/street.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = THREE.MathUtils.clamp;

const PROMPT_AFTER = 9;       // s without a catch -> invite the child
const NEXT_BALL = 1.5;        // s after a catch -> the next ball drops
const TAP_HOLD = 2.5;         // s a parent tap keeps the car's target
const ARMS_HOLD = 0.6;        // s the arm steering stays active when the hands drop out for a moment
const LOST_HOLD = 1.5;        // s the last target stays when nobody is seen
const DEAD_ANGLE = 0.09;      // rad (~5°): small tilts do nothing
const FULL_ANGLE = 0.45;      // rad (~26°): full steer
const SPREAD_MIN = 1.1;       // hands at least this many shoulder widths apart = "arms out"
const WALK_RANGE = 0.22;      // share of the screen width from the middle for a full steer by walking
const FACE_CHILD = -Math.PI / 2;  // car turn.rotation.y: the face looks at the child
const DRIVE_TURN = Math.PI / 2 - 0.5; // how far the car turns toward its driving direction

const HINT = {
  icon: '🚗',
  middle: true,
  textKey: 'hint',       // web/lang/<code>.js games['drive-car'].hint
};

let K = null;
const g = {
  root: null,            // road and everything else that is not the car or the ball
  car: null,             // { root, turn, body, wheels, eyes, blink, wheel }
  carHex: 0,
  ball: null,            // { root, toy, shadow, color, hex, x, y, vy, state, t, wiggle }
  L: null,
  carX: 0, carV: 0, carTurn: FACE_CHILD,
  targetX: 0,            // where the car wants to be (world x)
  steer: 0,              // -1..1, for the steering wheel
  mode: 'none',          // tap | arms | walk | none (what steers now)
  tapX: 0, tapAt: -99,
  armsAt: -99, seenAt: -99,
  side: 1,               // side of the next ball (-1 left, 1 right)
  lastColor: null,
  nextBallAt: 0,
  lastPrompt: 0,
  hop: -1,
  catches: 0,
  hintUntil: 0,
};

// ---------------------------------------------------------------- layout + scene
function layout() {
  const B = K.view.bounds;
  const H = B.height, W = B.width;
  const roadH = 0.22 * H;
  const roadY = B.bottom + 0.12 * H;
  const carS = Math.min(0.2 * H, 0.17 * W) / 0.2;      // visible car height ~20% of the screen
  const carY = roadY - 0.05 * H;                        // wheels on the road
  const ballR = Math.min(0.075 * H, 0.055 * W);
  const maxX = W / 2 - 0.12 * W;                        // the car stays fully on screen
  return {
    B, H, W, roadH, roadY, carS, carY, ballR, maxX,
    restY: carY + ballR,                                // ball center when it lies on the road
    dropY: carY + 0.62 * H,                             // a new ball starts here (below the star bar)
    gravity: 2.4 * H,                                   // world units / s², soft and slow
    vmax: 0.6 * W,                                      // car speed limit (crosses the road in ~1.3 s)
    reach: 0.16 * carS + 0.7 * ballR,                   // car center to ball center for a catch
    catchH: 0.12 * carS,                                // the ball is low enough for the car to catch it
  };
}

// keep: { color, x } of a waiting ball to put back after a resize.
function buildScene(keep = null) {
  const L = (g.L = layout());
  const root = new THREE.Group();
  const road = makeRoad({ length: L.W * 1.3, width: L.roadH, curb: L.roadH * 0.06, opacity: 0.78 });
  road.position.set(0, L.roadY, -0.6);
  root.add(road);
  // Dashed middle line: shows the road runs left and right.
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false });
  const dashGeo = new THREE.PlaneGeometry(0.06 * L.W, 0.012 * L.H);
  for (let x = -L.W * 0.6; x <= L.W * 0.6; x += 0.12 * L.W) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.position.set(x, L.roadY, -0.55);
    d.renderOrder = -2;
    root.add(d);
  }
  K.scene.add(root);
  g.root = root;
  g.carX = clamp(g.carX, -L.maxX, L.maxX);
  buildCar(g.carHex);
  if (keep) newBall(keep.color, clamp(keep.x, -L.maxX, L.maxX), true);
  K.fx.defaults = { size: L.ballR * 4, floor: L.carY };
}

function destroyScene() {
  removeBall();
  removeCar();
  if (g.root) { K.scene.remove(g.root); disposeTree(g.root); g.root = null; }
}

// ---------------------------------------------------------------- the car
// A small steering wheel floats above the roof and turns with the child's arms,
// so the child sees that the game follows the steering.
function makeSteeringWheel(hex) {
  const grp = new THREE.Group();
  const rim = toyPaint(0x2b2f36);
  const hub = toyPaint(hex);
  grp.add(new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.012, 10, 32), rim));
  for (const a of [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 - (2 * Math.PI) / 3]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.012, 0.01), rim);
    spoke.position.set(Math.cos(a) * 0.03, Math.sin(a) * 0.03, 0);
    spoke.rotation.z = a;
    grp.add(spoke);
  }
  grp.add(new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.016, 18).rotateX(Math.PI / 2), hub));
  return grp;
}

function buildCar(hex) {
  const L = g.L;
  removeCar();
  const m = makeCar(hex);
  const turn = new THREE.Group();
  turn.rotation.y = g.carTurn;
  turn.add(m.body);
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.2;                 // see a bit of the roof
  tilt.position.y = 0.04;                // the tilt pushes the front down; lift it back
  tilt.add(turn);
  const root = new THREE.Group();
  root.add(tilt);
  const shadow = makeShadow(0.2);
  shadow.rotation.x = Math.PI / 2;       // face the camera, squashed to a flat ellipse under the wheels
  shadow.scale.set(1, 1, 0.22);
  shadow.position.z = -0.05;
  root.add(shadow);
  const wheel = makeSteeringWheel(hex);
  wheel.position.set(0, 0.3, 0.05);
  root.add(wheel);
  root.scale.setScalar(L.carS);
  root.position.set(g.carX, L.carY, -0.3);
  K.scene.add(root);
  g.car = { root, turn, body: m.body, wheels: m.wheels, eyes: m.eyes, blink: createBlink(), wheel };
}

function removeCar() {
  if (!g.car) return;
  K.scene.remove(g.car.root);
  disposeTree(g.car.root);
  g.car = null;
}

function updateCar(dt) {
  const L = g.L, c = g.car;
  if (!c) return;
  // Drive toward the target: soft start, soft stop, a speed limit.
  const want = clamp((g.targetX - g.carX) * 3, -L.vmax, L.vmax);
  g.carV += (want - g.carV) * Math.min(1, dt * 6);
  g.carX = clamp(g.carX + g.carV * dt, -L.maxX, L.maxX);
  c.root.position.x = g.carX;

  // Face the child when still, turn toward the driving direction when moving.
  const s = clamp(g.carV / (0.5 * L.vmax), -1, 1);
  const turnTo = FACE_CHILD + s * DRIVE_TURN;
  g.carTurn += (turnTo - g.carTurn) * Math.min(1, dt * 7);
  c.turn.rotation.y = g.carTurn;
  const fwd = g.carV * Math.cos(g.carTurn);      // speed along the car's nose
  for (const w of c.wheels) w.rotation.z -= (fwd / (0.045 * L.carS)) * dt;

  // Happy hop after a catch, a little road bounce while driving.
  let sq = 0, lift = 0;
  if (g.hop >= 0) {
    g.hop += dt;
    const k = Math.min(g.hop / 0.7, 1);
    lift = Math.sin(k * Math.PI) * 0.07;
    sq = k < 0.15 ? 0.12 : k > 0.85 ? 0.1 : -0.08;
    if (g.hop > 0.7) g.hop = -1;
  }
  squash(c.body, sq);
  c.body.position.y = lift + (Math.abs(g.carV) > 0.05 * L.vmax ? Math.abs(Math.sin(K.elapsed * 12)) * 0.006 : 0);
  c.blink(c.eyes, dt);

  // Steering wheel: follows the arms; when walking it shows the driving direction.
  const show = g.mode === 'arms' ? g.steer : s * 0.6;
  c.wheel.rotation.z += (-show * 1.3 - c.wheel.rotation.z) * Math.min(1, dt * 10);
}

// ---------------------------------------------------------------- the ball
function newBall(colorKey, x, landed = false) {
  const L = g.L;
  removeBall();
  const color = colorKey ? COLORS.find((c) => c.key === colorKey) : pick(COLORS.filter((c) => c.key !== g.lastColor));
  g.lastColor = color.key;
  const toy = makeBall(color.hex);
  toy.ball.position.y = 0;                         // center the ball on the group origin
  const root = new THREE.Group();
  root.add(toy.body);
  const k = L.ballR / toy.radius;
  toy.body.scale.setScalar(k);
  const shadow = makeShadow(L.ballR * 1.1);
  shadow.rotation.x = Math.PI / 2;                 // face the camera; updateBall squashes it to an ellipse
  K.scene.add(root, shadow);
  const y = landed ? L.restY : L.dropY;
  root.position.set(x, y, 0.5);                    // in front of the car, so the car "touches" it
  shadow.position.set(x, L.carY + 0.01 * L.H, -0.4);
  g.ball = { root, toy, k, shadow, color: color.key, hex: color.hex, x, y, vy: 0, state: landed ? 'wait' : 'drop', t: 0, wiggle: -1, bounces: 0 };
  if (!landed) K.sound.pop();
}

function removeBall() {
  const b = g.ball;
  if (!b) return;
  K.scene.remove(b.root, b.shadow);
  disposeTree(b.root);
  disposeTree(b.shadow);
  g.ball = null;
}

// The next ball lands on the side away from the car, so the car has to drive.
function dropNextBall() {
  const L = g.L;
  let side = g.side;
  let x = side * rand(0.6, 0.92) * L.maxX;
  if (Math.abs(x - g.carX) < 0.5 * L.maxX) { side = -side; x = side * rand(0.6, 0.92) * L.maxX; }
  g.side = -side;
  newBall(null, x);
  g.lastPrompt = K.elapsed;
}

function updateBall(dt) {
  const L = g.L, b = g.ball;
  if (!b) return;
  b.t += dt;
  let s = 1, rz = 0;
  if (b.state === 'drop') {
    // Falls softly and bounces a few times, then waits.
    b.vy -= L.gravity * dt;
    b.y += b.vy * dt;
    if (b.y <= L.restY) {
      b.y = L.restY;
      if (Math.abs(b.vy) < 0.25 * L.H || b.bounces >= 3) { b.vy = 0; b.state = 'wait'; b.t = 0; }
      else { b.vy = -b.vy * 0.5; b.bounces++; K.sound.boing(0.25); }
    }
    s = popIn(b.t);
  } else if (b.state === 'wait') {
    // A happy little hop now and then: "here I am".
    b.y = L.restY + Math.abs(Math.sin(b.t * 2.4)) * L.ballR * 0.18;
    if (b.wiggle >= 0) {
      b.wiggle += dt;
      rz = Math.sin(b.wiggle * 18) * 0.35 * (1 - b.wiggle / 0.9);
      s = 1 + 0.18 * Math.sin(Math.min(b.wiggle / 0.9, 1) * Math.PI);
      if (b.wiggle > 0.9) b.wiggle = -1;
    }
  } else if (b.state === 'got') {
    // Jumps up and pops.
    b.y += L.H * 0.9 * dt;
    s = Math.max(0.001, 1 + b.t * 1.5 - (b.t > 0.25 ? (b.t - 0.25) * 8 : 0));
    if (b.t > 0.45) { removeBall(); return; }
  }
  b.root.position.y = b.y;
  b.root.rotation.z = rz + (b.state === 'drop' ? -b.t * 2 : 0);
  b.toy.body.scale.setScalar(b.k * s);
  const h = clamp((b.y - L.restY) / (L.dropY - L.restY), 0, 1);
  const ss = Math.max(0.001, (1 - 0.6 * h) * (b.state === 'got' ? 0 : 1));
  b.shadow.scale.set(ss, ss, ss * 0.25);
}

// ---------------------------------------------------------------- steering
// Hands of the followed child, split into the left and the right group by the head.
function readArms() {
  const pts = K.body.childPoints || K.body.points;      // "play with a parent": only the child steers
  const hands = pts.filter((p) => p.kind === 'hand');
  if (hands.length < 2) return null;
  const head = pts.find((p) => p.kind === 'head');
  const mid = head ? head.x : K.body.center ? K.body.center.x : null;
  if (mid == null) return null;
  const avg = (arr) => arr.reduce((a, p) => ({ x: a.x + p.x / arr.length, y: a.y + p.y / arr.length }), { x: 0, y: 0 });
  const left = hands.filter((p) => p.x < mid), right = hands.filter((p) => p.x >= mid);
  if (!left.length || !right.length) return null;
  const l = avg(left), r = avg(right);
  const size = K.body.size || 0.12 * window.innerWidth;
  if (r.x - l.x < SPREAD_MIN * size) return null;            // arms not out
  const a = Math.atan2(r.y - l.y, r.x - l.x);                // > 0: the right hand is lower (screen y grows down)
  const m = clamp((Math.abs(a) - DEAD_ANGLE) / (FULL_ANGLE - DEAD_ANGLE), 0, 1);
  return Math.sign(a) * m;
}

function updateSteer() {
  const L = g.L, t = K.elapsed;
  const how = K.settings.dcSteer || 'both';
  if (t - g.tapAt < TAP_HOLD) {
    g.mode = 'tap';
    g.targetX = g.tapX;
    return;
  }
  const arms = how === 'walk' ? null : readArms();
  if (arms != null) {
    g.armsAt = t; g.seenAt = t;
    g.mode = 'arms';
    g.steer = arms;
    g.targetX = arms * L.maxX;
    return;
  }
  if (g.mode === 'arms' && t - g.armsAt < ARMS_HOLD) return;   // a hand dropped out for a moment
  const c = K.body.center;
  if (c && how !== 'arms') {
    g.seenAt = t;
    g.mode = 'walk';
    g.steer = 0;
    const off = clamp((c.x - window.innerWidth / 2) / (WALK_RANGE * window.innerWidth), -1, 1);
    g.targetX = off * L.maxX;
    return;
  }
  if (t - g.seenAt > LOST_HOLD) { g.mode = 'none'; g.steer = 0; }   // the car stays where it is
}

// ---------------------------------------------------------------- rules
function caught(kit) {
  const b = g.ball;
  b.state = 'got';
  b.t = 0;
  g.hop = 0;
  g.catches++;
  g.lastPrompt = kit.elapsed;
  g.nextBallAt = kit.elapsed + NEXT_BALL;
  kit.sound.sparkle();
  kit.sound.horn(0.35);
  kit.fx.burst(b.root.position.clone().setZ(0.5), { n: 40, hex: b.hex, power: 0.9 });
  kit.voice.say(kit.voice.phrase('thingColor', { thing: 'ball', color: b.color }));
  kit.reward.star();
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'drive-car',
  title: 'Drive the Car',          // translations: web/lang/<code>.js games['drive-car'].title
  icon: '🚗',
  art: new URL('./card.svg', import.meta.url).href,
  cardColor: '#e8f4ff',
  setup: 'mirror',
  ageMin: 2,
  voiceClips: [
    'car', 'go', 'ball', 'where', 'red', 'blue', 'yellow', 'green', 'bravo', // texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['drive-car'].opt.dcSteer (choices: dcSteer_<value>)
    { key: 'dcSteer', type: 'select', icon: '🕹️', default: 'both', choices: [{ value: 'both' }, { value: 'arms' }, { value: 'walk' }] },
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1400,
  debug: g,                        // browser tests: __app.games.find(x => x.id === 'drive-car').debug

  start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    Object.assign(g, {
      car: null, ball: null, carHex: pick(COLORS).hex, carX: 0, carV: 0, carTurn: FACE_CHILD, targetX: 0, steer: 0, mode: 'none',
      tapX: 0, tapAt: -99, armsAt: -99, seenAt: -99, side: Math.random() < 0.5 ? -1 : 1, lastColor: null,
      nextBallAt: 1.8, lastPrompt: 0, hop: -1, catches: 0, hintUntil: 10,
    });
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
    kit.delay(() => { g.hop = 0; kit.sound.horn(0.3); kit.voice.say(['car', 'go']); }, 900);
  },

  update(dt, kit) {
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }
    updateSteer();
    updateCar(dt);

    if (!g.ball && g.nextBallAt && kit.elapsed > g.nextBallAt) { g.nextBallAt = 0; dropNextBall(); }
    const b = g.ball;
    if (b && b.state !== 'got' && b.y - g.L.restY < g.L.catchH && Math.abs(b.x - g.carX) < g.L.reach) caught(kit);

    // Invite the child after a quiet time: the ball wiggles, the voice asks.
    if (g.ball?.state === 'wait' && kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
      g.lastPrompt = kit.elapsed;
      g.ball.wiggle = 0;
      kit.sound.blip();
      kit.voice.say(kit.voice.phrase('askWhere', { thing: 'ball' }));
    }
    updateBall(dt);
  },

  // Parent help: a tap anywhere sends the car to that place (no hitCircle zones in this game).
  onTouch(touch, kit) {
    if (!Number.isFinite(touch.x)) return;
    const p = kit.view.toWorld(touch.x, touch.y, 0);
    g.tapX = clamp(p.x, -g.L.maxX, g.L.maxX);
    g.tapAt = kit.elapsed;
    kit.fx.burst(kit.view.toWorld(touch.x, touch.y, 0.5), { n: 8, power: 0.35 });
    kit.sound.blip();
  },

  resize(kit) {
    kit.view.update();
    const b = g.ball;
    const keep = b && b.state !== 'got' ? { color: b.color, x: b.x } : null;
    destroyScene();
    buildScene(keep);
    if (!g.ball && !g.nextBallAt) g.nextBallAt = kit.elapsed + 0.5;
  },

  canEnd: () => g.ball?.state !== 'got',
  celebrateAt: () => (g.car ? g.car.root.position.clone().add(new THREE.Vector3(0, 0.3 * g.L.H, 0.8)) : new THREE.Vector3(0, 0, 0.8)),

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
