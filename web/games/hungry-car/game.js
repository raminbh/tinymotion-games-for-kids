// Hungry Car: "feed the car".
//
// TV + camera game. The child sees himself like in a mirror. A big, friendly car
// stands on a road at the bottom of the screen and looks at the child with its
// mouth open: it is hungry ("car hungry!"). Two fruits float at the left and the
// right side, at arm height. The child touches a fruit with a hand: the fruit
// flies into the car's mouth, the car chews ("nom nom nom"), the voice says the
// fruit and "yum yum!", and a star fills. A tummy meter above the car fills with
// one dot per fruit. When it is full ("full!"), the car honks, drives a happy
// round off the screen and comes back in a new color, hungry again.
//
// Toddler rules: one touch = one reward, no wrong fruit, no fail state, touch
// zones much bigger than the fruits, a parent tap on a fruit always works.
// Languages: no text here; see web/lang/<code>.js games['hungry-car'] and words.

import * as THREE from 'three';
import { COLORS, makeCar, disposeTree, toyPaint } from '../../kit/toys.js';
import { createBlink, popIn, squash, ease } from '../../kit/anim.js';
import { makeRoad } from '../../kit/street.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const PROMPT_AFTER = 9;        // s without a fruit -> fruits wiggle, the voice invites
const TOUCH_COOLDOWN = 0.6;    // s between two fruit touches
const FLY_TIME = 0.9;          // s a fruit flies into the mouth
const CHEW_TIME = 1.3;         // s of chewing
const NEW_FRUIT_AFTER = 1.2;   // s after a fruit is eaten -> a new one pops in at that side
const FULL_WAIT = 1.4;         // s of "full!" before the happy drive
const TURN_TIME = 0.6;         // s to turn the car (face the child <-> drive)

// Fruits: the voice key is also the fruit name. Colors = the toy colors (grapes are purple).
const FRUITS = [
  { key: 'apple', hex: 0xe53935 },
  { key: 'banana', hex: 0xfdd835 },
  { key: 'pear', hex: 0x8bc34a },
  { key: 'grapes', hex: 0x8e44ad },
];

const HINT = {
  icon: '🍎',
  middle: true,
  textKey: 'hint',       // web/lang/<code>.js games['hungry-car'].hint
};

let K = null;
const g = {
  root: null,           // road and meter
  car: null,            // { root, turn, body, wheels, eyes, blink, mouth, smile, hex }
  carHex: COLORS[0].hex,
  fruits: [],           // { side, kind, root, home, k, t, wiggle, state: 'wait'|'fly', fly }
  meter: null,          // { root, dots: [mesh] }
  eaten: 0,
  full: 5,              // fruits until the car is full (option hcFull)
  phase: 'hungry',      // hungry | eat | full | drive
  phaseT: 0,
  chewT: -1,
  hop: -1,              // happy hop timer (-1 = none)
  mouth: 0.35,          // mouth opening now (0..1)
  carX: 0,
  carV: 0,
  turnFrom: 0,
  turnTo: 0,
  turnT: -1,
  driveStage: '',       // turnOut | out | in | turnIn
  lastHit: -10,
  lastPrompt: 0,
  promptN: 0,
  hintUntil: 0,
  L: null,
};

const FACE_CHILD = -Math.PI / 2;   // car.turn.rotation.y: the face looks at the child
const FACE_RIGHT = 0;              // drives to the right

// ---------------------------------------------------------------- layout + scene
function layout() {
  const B = K.view.bounds;
  const H = B.height, W = B.width;
  const roadH = 0.2 * H;
  const roadY = B.bottom + 0.1 * H;
  const carS = Math.min(0.25 * H, 0.22 * W) / 0.2;     // visible car height ~30% of the screen (with perspective)
  const carY = roadY - 0.04 * H;                         // wheels on the road
  const fruitR = Math.min(0.085 * H, 0.065 * W);
  const low = !!K.settings.hcLow;
  return {
    B, roadH, roadY, carS, carY, fruitR,
    fruitMinY: B.bottom + (low ? 0.4 : 0.5) * H,
    fruitMaxY: B.bottom + (low ? 0.52 : 0.68) * H,
    fruitMinX: 0.25 * W, fruitMaxX: 0.36 * W,
    meterY: carY + 0.39 * H,
    dotR: 0.024 * H,
    vmax: 0.3 * W,
  };
}

function buildScene() {
  const L = (g.L = layout());
  const root = new THREE.Group();
  const road = makeRoad({ length: L.B.width * 1.3, width: L.roadH, curb: L.roadH * 0.06, opacity: 0.8 });
  road.position.set(0, L.roadY, -0.6);
  root.add(road);
  K.scene.add(root);
  g.root = root;
  buildMeter();
  buildCar(g.carHex);
  for (const f of g.fruits) disposeFruit(f);
  g.fruits = [];
  for (const side of [-1, 1]) newFruit(side);
  K.fx.defaults = { size: L.fruitR * 4.5, floor: L.carY };
}

function destroyScene() {
  for (const f of g.fruits) disposeFruit(f);
  g.fruits = [];
  removeCar();
  if (g.meter) { g.root?.remove(g.meter.root); disposeTree(g.meter.root); g.meter = null; }
  if (g.root) { K.scene.remove(g.root); disposeTree(g.root); g.root = null; }
}

// ---------------------------------------------------------------- the car
function buildCar(hex) {
  const L = g.L;
  removeCar();
  const m = makeCar(hex);
  // An open mouth on the front, under the smile: a dark disc and a pink tongue.
  const mouth = new THREE.Group();
  mouth.position.set(0.1725, 0.088, 0);
  mouth.rotation.y = Math.PI / 2;                 // the discs face the car's front (+X)
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.045, 28), new THREE.MeshStandardMaterial({ color: 0x5a1222, roughness: 0.6 }));
  mouth.add(inner);
  const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.026, 20), new THREE.MeshStandardMaterial({ color: 0xff7d93, roughness: 0.5 }));
  tongue.position.set(0, -0.019, 0.001);
  tongue.scale.set(1, 0.6, 1);
  mouth.add(tongue);
  m.body.add(mouth);

  const turn = new THREE.Group();
  turn.rotation.y = FACE_CHILD;
  turn.add(m.body);
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.2;                            // see a bit of the roof
  tilt.position.y = 0.04;                           // the tilt pushes the front down; lift it back
  tilt.add(turn);
  const root = new THREE.Group();
  root.add(tilt);
  root.scale.setScalar(L.carS);
  root.position.set(g.carX, L.carY, -0.3);
  K.scene.add(root);
  g.car = { root, turn, body: m.body, wheels: m.wheels, eyes: m.eyes, blink: createBlink(), mouth, smile: m.smile, hex };
  g.carHex = hex;
}

function removeCar() {
  if (!g.car) return;
  K.scene.remove(g.car.root);
  disposeTree(g.car.root);
  g.car = null;
}

const tmpV = new THREE.Vector3();
function mouthWorld() {
  g.car.root.updateMatrixWorld(true);
  return g.car.mouth.getWorldPosition(tmpV).clone();
}

// Mouth opening: hungry = a little open and "breathing", fruit coming = wide, chewing = open/close.
function updateCar(dt) {
  const c = g.car;
  if (!c) return;
  const flying = g.fruits.some((f) => f.state === 'fly');
  let want = g.phase === 'hungry' ? 0.38 + 0.12 * Math.sin(K.elapsed * 2.2) : 0;
  if (flying) want = 1;
  if (g.chewT >= 0) {
    g.chewT += dt;
    want = 0.15 + 0.45 * Math.abs(Math.sin(g.chewT * Math.PI * 2.3));  // ~2.3 chews per second
    if (g.chewT > CHEW_TIME) g.chewT = -1;
  }
  if (g.phase === 'drive' || g.phase === 'full') want = 0;
  g.mouth += (want - g.mouth) * Math.min(1, dt * 12);
  const open = g.mouth > 0.06;
  c.mouth.visible = open;
  c.mouth.scale.set(1, Math.max(0.05, g.mouth) * 0.75, 1);
  c.smile.visible = !open;

  // Chewing squash, happy hop, and a soft wobble while hungry.
  let sq = g.chewT >= 0 ? 0.06 * Math.sin(g.chewT * Math.PI * 4.6) : 0;
  let lift = 0;
  if (g.hop >= 0) {
    g.hop += dt;
    const k = Math.min(g.hop / 0.7, 1);
    lift = Math.sin(k * Math.PI) * 0.06;
    sq = k < 0.15 ? 0.12 : k > 0.85 ? 0.1 : -0.08;
    if (g.hop > 0.7) g.hop = -1;
  }
  squash(c.body, sq);
  c.body.position.y = lift + (Math.abs(g.carV) > 0.05 ? Math.abs(Math.sin(K.elapsed * 12)) * 0.006 : 0);
  c.blink(c.eyes, dt);

  // Turning between "face the child" and "drive".
  if (g.turnT >= 0) {
    g.turnT += dt;
    const k = ease.inOutSine(Math.min(g.turnT / TURN_TIME, 1));
    c.turn.rotation.y = g.turnFrom + (g.turnTo - g.turnFrom) * k;
    if (g.turnT >= TURN_TIME) g.turnT = -1;
  }
  // Driving.
  g.carX += g.carV * dt;
  c.root.position.x = g.carX;
  for (const w of c.wheels) w.rotation.z -= (g.carV / (0.045 * g.L.carS)) * dt;
}

function turnTo(angle) {
  g.turnFrom = g.car.turn.rotation.y;
  g.turnTo = angle;
  g.turnT = 0;
}

// The happy drive after the car is full: turn right, drive off, come back in a new color.
function updateDrive(dt) {
  if (g.phase === 'full' && g.phaseT > FULL_WAIT) {
    g.phase = 'drive';
    g.phaseT = 0;
    g.driveStage = 'turnOut';
    turnTo(FACE_RIGHT);
    K.sound.engine();
  }
  if (g.phase !== 'drive') return;
  const L = g.L;
  const off = L.B.right + 0.4 * L.carS;
  const vmax = L.vmax;
  const accel = (want) => { g.carV += Math.sign(want - g.carV) * Math.min(Math.abs(want - g.carV), vmax * 1.6 * dt); };
  if (g.driveStage === 'turnOut') {
    if (g.turnT < 0) g.driveStage = 'out';
  } else if (g.driveStage === 'out') {
    accel(vmax);
    if (g.carX > off) {
      // Off the screen: a new car color, enter from the left.
      const next = pick(COLORS.filter((c) => c.hex !== g.carHex)).hex;
      g.carX = -off;
      buildCar(next);
      g.car.turn.rotation.y = FACE_RIGHT;
      resetMeter();
      g.driveStage = 'in';
    }
  } else if (g.driveStage === 'in') {
    // Slow down softly to stop at x = 0.
    const want = Math.min(vmax, Math.max(0, -g.carX) * 1.6 + 0.05 * vmax);
    accel(want);
    if (g.carX >= -0.02) {
      g.carX = 0;
      g.carV = 0;
      g.driveStage = 'turnIn';
      turnTo(FACE_CHILD);
    }
  } else if (g.driveStage === 'turnIn') {
    if (g.turnT < 0) {
      g.phase = 'hungry';
      g.phaseT = 0;
      g.driveStage = '';
      g.lastPrompt = K.elapsed;
      K.sound.horn(0.35);
      K.voice.say(['car', 'hungry']);
    }
  }
}

// ---------------------------------------------------------------- tummy meter
function buildMeter() {
  const L = g.L;
  if (g.meter) { g.root.remove(g.meter.root); disposeTree(g.meter.root); }
  g.full = Number(K.settings.hcFull) || 5;
  const root = new THREE.Group();
  const step = L.dotR * 2.9;
  const dots = [];
  for (let i = 0; i < g.full; i++) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(L.dotR * 0.78, L.dotR, 28),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85, depthWrite: false }));
    const x = (i - (g.full - 1) / 2) * step;
    ring.position.set(x, 0, 0);
    root.add(ring);
    const dot = new THREE.Mesh(new THREE.SphereGeometry(L.dotR * 0.82, 20, 14), toyPaint(0xffffff));
    dot.position.set(x, 0, 0.02);
    dot.visible = false;
    root.add(dot);
    dots.push({ dot, t: -1 });
  }
  root.position.set(0, L.meterY, 0.6);
  g.root.add(root);
  g.meter = { root, dots };
  for (let i = 0; i < Math.min(g.eaten, g.full); i++) fillDot(i, FRUITS[i % FRUITS.length].hex, false);
}

function fillDot(i, hex, animate) {
  const d = g.meter?.dots[i];
  if (!d) return;
  d.dot.material.color.setHex(hex);
  d.dot.visible = true;
  d.t = animate ? 0 : 1;
}

function resetMeter() {
  g.eaten = 0;
  buildMeter();
}

function updateMeter(dt) {
  if (!g.meter) return;
  for (const d of g.meter.dots) {
    if (d.t >= 0 && d.t < 1) { d.t += dt; d.dot.scale.setScalar(popIn(d.t)); }
  }
}

// ---------------------------------------------------------------- fruits
function makeFruit(kind) {
  const root = new THREE.Group();     // about 1 unit across, centered
  const stemMat = new THREE.MeshStandardMaterial({ color: 0x6d4c41, roughness: 0.7 });
  const leafMat = toyPaint(0x43a047);
  const addStem = (x, y, tilt) => {
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.22, 10), stemMat);
    stem.position.set(x, y, 0);
    stem.rotation.z = tilt;
    root.add(stem);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.15, 16, 10), leafMat);
    leaf.scale.set(1, 0.32, 0.55);
    leaf.position.set(x + 0.13, y + 0.04, 0.02);
    leaf.rotation.z = -0.5;
    root.add(leaf);
  };
  if (kind === 'apple') {
    const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 36, 26), toyPaint(0xe53935));
    m.scale.set(1.02, 0.9, 1);
    root.add(m);
    addStem(0.02, 0.5, 0.2);
  } else if (kind === 'banana') {
    const mat = toyPaint(0xfdd835);
    const curve = new THREE.QuadraticBezierCurve3(
      new THREE.Vector3(-0.55, 0.22, 0), new THREE.Vector3(0, -0.5, 0), new THREE.Vector3(0.55, 0.22, 0));
    root.add(new THREE.Mesh(new THREE.TubeGeometry(curve, 40, 0.17, 18, false), mat));
    for (const t of [0, 1]) {
      const p = curve.getPoint(t);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.17, 16, 12), mat);
      cap.position.copy(p);
      root.add(cap);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), stemMat);
      tip.position.copy(p).add(new THREE.Vector3(t ? 0.1 : -0.1, 0.08, 0));
      root.add(tip);
    }
    root.rotation.z = 0.25;
  } else if (kind === 'pear') {
    const prof = [[0, -0.5], [0.24, -0.47], [0.4, -0.38], [0.46, -0.22], [0.44, -0.05], [0.36, 0.1],
      [0.27, 0.22], [0.22, 0.33], [0.17, 0.43], [0.09, 0.5], [0, 0.52]].map(([x, y]) => new THREE.Vector2(x, y));
    root.add(new THREE.Mesh(new THREE.LatheGeometry(prof, 36), toyPaint(0x8bc34a)));
    addStem(0.02, 0.58, 0.25);
  } else {
    const mat = toyPaint(0x8e44ad);
    const r = 0.17;
    const rows = [[-0.3, 0, 0.3], [-0.16, 0.16], [-0.3, 0, 0.3], [-0.16, 0.16], [0]];
    rows.forEach((row, j) => {
      for (const x of row) {
        const grape = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 12), mat);
        grape.position.set(x * (1 - j * 0.12), 0.34 - j * 0.2, (j % 2 ? 0.12 : 0) + Math.abs(x) * -0.1);
        root.add(grape);
      }
    });
    addStem(0, 0.52, 0);
  }
  return root;
}

function newFruit(side) {
  const L = g.L;
  const others = g.fruits.map((f) => f.kind);
  const kind = pick(FRUITS.filter((f) => !others.includes(f.key))).key;
  const root = makeFruit(kind);
  const k = L.fruitR / 0.5;
  root.scale.setScalar(0.001);
  const home = new THREE.Vector3(side * rand(L.fruitMinX, L.fruitMaxX), rand(L.fruitMinY, L.fruitMaxY), 0.6);
  root.position.copy(home);
  K.scene.add(root);
  const f = { side, kind, root, home, k, t: 0, wiggle: -1, state: 'wait', fly: null, spin: root.rotation.z };
  g.fruits.push(f);
  return f;
}

function disposeFruit(f) {
  K.scene.remove(f.root);
  disposeTree(f.root);
}

function fruitZone(f) {
  const p = K.view.toScreen(f.root.position);
  const rPx = g.L.fruitR * K.view.pxPerUnit();
  return { x: p.x, y: p.y, r: Math.max(rPx * 1.9, window.innerHeight * 0.13) };
}

function feed(f, kit) {
  g.lastHit = kit.elapsed;
  g.lastPrompt = kit.elapsed;
  f.state = 'fly';
  f.fly = { from: f.root.position.clone(), t: 0 };
  g.phase = 'eat';
  g.phaseT = 0;
  kit.sound.pop();
  kit.voice.say([f.kind]);
}

function swallow(f, kit) {
  const hex = FRUITS.find((x) => x.key === f.kind).hex;
  const at = mouthWorld();
  g.fruits = g.fruits.filter((x) => x !== f);
  disposeFruit(f);
  g.chewT = 0;
  kit.sound.munch();
  kit.fx.burst(at, { n: 36, hex, power: 0.8 });
  kit.reward.star();
  fillDot(g.eaten, hex, true);
  g.eaten++;
  kit.delay(() => kit.voice.say(['yum']), 700);
  const side = f.side;
  kit.delay(() => { if (g.L && !g.fruits.some((x) => x.side === side)) newFruit(side); }, (CHEW_TIME + NEW_FRUIT_AFTER) * 1000);
}

function updateFruits(dt, kit) {
  for (const f of [...g.fruits]) {
    f.t += dt;
    if (f.state === 'wait') {
      let s = popIn(f.t);
      let rz = f.spin + Math.sin(f.t * 1.6 + f.side) * 0.12;
      if (f.wiggle >= 0) {
        f.wiggle += dt;
        rz += Math.sin(f.wiggle * 18) * 0.3 * (1 - f.wiggle / 0.8);
        s *= 1 + 0.15 * Math.sin(Math.min(f.wiggle / 0.8, 1) * Math.PI);
        if (f.wiggle > 0.8) f.wiggle = -1;
      }
      f.root.position.set(f.home.x, f.home.y + Math.sin(f.t * 2 + f.side) * g.L.fruitR * 0.15, f.home.z);
      f.root.rotation.set(0, Math.sin(f.t * 0.9) * 0.5, rz);
      f.root.scale.setScalar(f.k * s);
    } else if (f.state === 'fly') {
      f.fly.t += dt;
      const k = Math.min(f.fly.t / FLY_TIME, 1);
      const e = ease.inOutSine(k);
      const to = mouthWorld();
      const p = f.fly.from.clone().lerp(to, e);
      p.y += Math.sin(k * Math.PI) * g.L.B.height * 0.12;      // a soft arc
      f.root.position.copy(p);
      f.root.rotation.z += dt * 6;
      f.root.scale.setScalar(f.k * (1 - 0.55 * e));
      if (k >= 1) swallow(f, kit);
    }
  }
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'hungry-car',
  title: 'Hungry Car',          // translations: web/lang/<code>.js games['hungry-car'].title
  icon: '🍎',
  art: new URL('./card.svg', import.meta.url).href,
  cardColor: '#ffeef0',
  setup: 'mirror',
  ageMin: 2,
  voiceClips: [
    'car', 'hungry', 'yum', 'full', 'apple', 'banana', 'pear', 'grapes', 'where', // texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['hungry-car'].opt.<key> (choices: <key>_<value>)
    { key: 'hcFull', type: 'select', icon: '🍽️', default: 5, choices: [{ value: 3 }, { value: 5 }] },
    { key: 'hcLow', type: 'checkbox', icon: '🧸', default: false },
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1400,
  debug: g,

  start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    Object.assign(g, {
      eaten: 0, phase: 'hungry', phaseT: 0, chewT: -1, hop: -1, mouth: 0.35, carX: 0, carV: 0, turnT: -1,
      driveStage: '', lastHit: -10, lastPrompt: 0, promptN: 0, hintUntil: 10, fruits: [], carHex: pick(COLORS).hex,
    });
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
    kit.delay(() => { if (g.phase === 'hungry') kit.voice.say(['car', 'hungry']); }, 1200);
  },

  update(dt, kit) {
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }
    g.phaseT += dt;

    // Touch a fruit (hand, motion, or a parent tap).
    if (kit.elapsed - g.lastHit > TOUCH_COOLDOWN) {
      for (const f of g.fruits) {
        if (f.state !== 'wait' || f.t < 0.5) continue;
        const z = fruitZone(f);
        const touch = kit.input.hitCircle(z.x, z.y, z.r, { kinds: ['hand'] });
        if (!touch) continue;
        if (g.phase === 'hungry') feed(f, kit);
        else { f.wiggle = 0; kit.sound.blip(); g.lastHit = kit.elapsed; }   // busy chewing / driving: just a wiggle
        break;
      }
    }

    // After the chewing: full, or hungry for the next fruit.
    if (g.phase === 'eat' && g.chewT < 0 && !g.fruits.some((f) => f.state === 'fly')) {
      if (g.eaten >= g.full) {
        g.phase = 'full';
        g.phaseT = 0;
        g.hop = 0;
        kit.sound.horn(0.4);
        kit.voice.say(['full']);
      } else {
        g.phase = 'hungry';
        g.phaseT = 0;
      }
    }

    // Invite the child: fruits wiggle, the car asks.
    if (g.phase === 'hungry' && kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
      g.lastPrompt = kit.elapsed;
      g.promptN++;
      for (const f of g.fruits) f.wiggle = 0;
      kit.sound.blip();
      const f = g.fruits.find((x) => x.state === 'wait');
      if (g.promptN % 2 && f) kit.voice.say(kit.voice.phrase('askWhere', { thing: f.kind }));
      else kit.voice.say(['car', 'hungry']);
    }

    updateFruits(dt, kit);
    updateDrive(dt);
    updateCar(dt);
    updateMeter(dt);
  },

  // A tap that missed the fruits: a small sparkle, never a "wrong" sound.
  onTouch(touch, kit) {
    if (!Number.isFinite(touch.x)) return;
    kit.fx.burst(kit.view.toWorld(touch.x, touch.y, 0.5), { n: 8, power: 0.35 });
    kit.sound.blip();
  },

  resize(kit) {
    kit.view.update();
    destroyScene();
    buildScene();
    if (g.phase === 'eat') g.phase = 'hungry';   // a flying fruit was rebuilt as a waiting one
    if (g.phase === 'drive') { g.carV = 0; g.carX = 0; g.phase = 'hungry'; resetMeter(); }
  },

  canEnd: () => g.phase === 'hungry',
  celebrateAt: () => (g.car ? mouthWorld().setZ(1) : new THREE.Vector3(0, 0, 1)),

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
