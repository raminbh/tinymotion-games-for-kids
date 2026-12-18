// Bite and Drive: a helper for real meals.
//
// TV / tablet + camera at the table. The child sits in the high chair and eats a
// real meal. The screen shows him like in a mirror, with a road along the bottom:
// a car at the left, a little garage (a house with a face) at the right, and a
// row of stepping dots between them. Each time the child brings a hand to his
// mouth (a bite), the car drives one dot closer to its garage ("yum yum!") and a
// star fills. On the last dot the car drives into the garage, the door closes,
// and the voice says "well done!". Then a new car (a new color) starts.
//
// Safety: speed gets NO reward. A bite counts only after the hand went back down
// and at most once every few seconds (option bdGap), so eating fast does not move
// the car faster. The idle reminder is slow (25 s) and can be turned off. The
// parent can count a bite with a tap anywhere on the screen, and can turn the
// camera counting off (taps only).
//
// Detection: hand points (wrists, fingers) near the mouth points (mouth corners,
// else the nose), with the shoulder width (kit.body.size) as the scale.
// Languages: no text here; see web/lang/<code>.js games['bite-drive'] and words.

import * as THREE from 'three';
import { COLORS, makeCar, disposeTree, toyPaint } from '../../kit/toys.js';
import { createBlink, popIn, squash, ease } from '../../kit/anim.js';
import { makeRoad } from '../../kit/street.js';

const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const PROMPT_AFTER = 25;       // s without a bite -> a soft reminder ("one bite?"). Long on purpose: chewing takes time.
const NEAR = 0.55;             // hand within NEAR x shoulder width of the mouth = hand at the mouth
const AWAY = 0.95;             // hand farther than AWAY x shoulder width = the hand went back to the plate
const NEAR_TIME = 0.2;         // s the hand stays at the mouth
const AWAY_TIME = 0.5;         // s the hand stays away before the next bite can count
const MOUTH_MEMORY = 1.5;      // s to keep the last mouth place (a hand or a spoon covers the face)
const TAP_GAP = 1.2;           // s between two parent taps that count
const STEP_TIME = 1.1;         // s the car needs for one step
const HOME_TIME = 3.2;         // s in the garage before the next car starts

const HINT = {
  icon: '🥄',
  middle: true,
  textKey: 'hint',       // web/lang/<code>.js games['bite-drive'].hint
};

let K = null;
const g = {
  root: null,           // road, dots, garage
  dots: [],             // { mesh, lit, t }
  garage: null,         // { root, door, eyes, blink }
  car: null,            // { root, body, wheels, eyes, blink, hex }
  carHex: COLORS[0].hex,
  steps: 5,             // option bdSteps
  step: 0,              // dots reached
  carX: 0,
  carFrom: 0,
  carTo: 0,
  moveT: -1,
  phase: 'eat',         // eat | home
  phaseT: 0,
  doorOpen: 1,          // 1 = open, 0 = closed
  // Bite detection
  near: 0,              // s the hand is at the mouth
  away: 0,              // s the hand is away from the mouth
  armed: false,         // the hand went down since the last bite
  mouthAt: null,        // { x, y, t } last mouth place (screen px)
  dist: null,           // last hand-to-mouth distance / shoulder width (debug)
  bites: 0,
  lastBite: -99,
  lastTap: -99,
  lastPrompt: 0,
  hintUntil: 0,
  L: null,
};

// ---------------------------------------------------------------- layout + scene
function layout() {
  const B = K.view.bounds;
  const H = B.height, W = B.width;
  const roadH = 0.17 * H;
  const roadY = B.bottom + 0.14 * H;
  const carS = Math.min(0.15 * W, 0.28 * H) / 0.34;      // car length ~15% of the width
  const garageW = Math.min(0.14 * W, 0.26 * H);
  const garageX = B.right - 0.14 * W;
  const startX = B.left + 0.13 * W;
  const homeX = garageX - garageW * 0.1;                 // the car stops inside the garage
  return {
    B, roadH, roadY, carS, garageW, startX, homeX,
    carY: roadY - roadH * 0.22,
    garageX,
    dotR: 0.022 * H,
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
  buildDots();
  buildGarage();
  buildCar(g.carHex);
  K.fx.defaults = { size: L.carS * 0.45, floor: L.carY };
}

function destroyScene() {
  removeCar();
  if (g.root) { K.scene.remove(g.root); disposeTree(g.root); }
  g.root = null;
  g.dots = [];
  g.garage = null;
}

// Stepping dots between the start and the garage: one per bite.
function stepX(i) {
  const L = g.L;
  return L.startX + ((L.homeX - L.startX) * i) / g.steps;
}

function buildDots() {
  const L = g.L;
  g.dots = [];
  for (let i = 1; i < g.steps; i++) {
    const mesh = new THREE.Mesh(new THREE.CircleGeometry(L.dotR, 24),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.75, depthWrite: false }));
    mesh.position.set(stepX(i), L.roadY + L.roadH * 0.12, -0.5);
    mesh.renderOrder = -1;
    g.root.add(mesh);
    g.dots.push({ mesh, lit: false, t: -1 });
  }
  g.dots.forEach((d, i) => { if (i < g.step) lightDot(i, false); });
}

function lightDot(i, animate) {
  const d = g.dots[i];
  if (!d || d.lit) return;
  d.lit = true;
  d.mesh.material.color.setHex(0xffd23f);
  d.mesh.material.opacity = 1;
  d.t = animate ? 0 : 1;
}

function updateDots(dt) {
  for (const d of g.dots) {
    if (d.t >= 0 && d.t < 1) { d.t += dt; d.mesh.scale.setScalar(popIn(d.t) * 1.35); }
  }
}

// A little garage: a house with a roof, a face, and a rolling door.
function buildGarage() {
  const L = g.L;
  const w = 1, h = 0.8, d = 0.7;     // model units; scaled to garageW
  const root = new THREE.Group();
  const wall = toyPaint(0xfff3e0);
  const roofMat = toyPaint(0xe53935);
  const house = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wall);
  house.position.y = h / 2;
  root.add(house);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.82, 0.45, 4), roofMat);
  roof.rotation.y = Math.PI / 4;
  roof.scale.set(1.12, 1, (d / w) * 1.3);
  roof.position.y = h + 0.2;
  root.add(roof);
  // Door opening (dark) and the rolling door (scaled from the top).
  const hole = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.68, h * 0.62), new THREE.MeshStandardMaterial({ color: 0x2b2f36, roughness: 0.9 }));
  hole.position.set(0, h * 0.31, d / 2 + 0.002);
  root.add(hole);
  const doorPivot = new THREE.Group();
  doorPivot.position.set(0, h * 0.62, d / 2 + 0.006);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.68, h * 0.62), toyPaint(0x64b5f6));
  door.position.y = -h * 0.31;
  doorPivot.add(door);
  for (let i = 1; i < 4; i++) {
    const line = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.66, 0.012), new THREE.MeshBasicMaterial({ color: 0x3b82c4 }));
    line.position.set(0, -h * 0.62 * (i / 4), 0.002);
    doorPivot.add(line);
  }
  root.add(doorPivot);
  // Face: two round windows as eyes (they blink) and a smile above the door.
  const white = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: 0x1d2b3a, roughness: 0.3 });
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(s * 0.2, h * 0.8, d / 2 + 0.01);
    const ball = new THREE.Mesh(new THREE.CircleGeometry(0.075, 20), white);
    eye.add(ball);
    const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.038, 16), black);
    pupil.position.set(0, -0.01, 0.002);
    eye.add(pupil);
    root.add(eye);
    eyes.push(eye);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.014, 8, 20, Math.PI), black);
  smile.rotation.z = Math.PI;
  smile.position.set(0, h * 0.71, d / 2 + 0.01);
  root.add(smile);

  const s = L.garageW / w;
  root.scale.setScalar(s);
  root.rotation.set(0.18, -0.35, 0);              // turned a little toward the road and the child
  root.position.set(L.garageX, L.carY + 0.02 * L.B.height, -0.6);
  g.root.add(root);
  g.garage = { root, doorPivot, eyes, blink: createBlink(), hop: -1 };
  setDoor(g.doorOpen);
}

function setDoor(open) {
  g.doorOpen = open;
  if (g.garage) g.garage.doorPivot.scale.y = Math.max(0.02, 1 - open);
}

// ---------------------------------------------------------------- the car
function buildCar(hex) {
  const L = g.L;
  removeCar();
  const m = makeCar(hex);
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.22;
  m.body.rotation.y = -0.38;               // the smiling face turns a bit toward the child
  tilt.add(m.body);
  const root = new THREE.Group();
  root.add(tilt);
  root.scale.setScalar(L.carS);
  g.carX = g.moveT >= 0 ? g.carX : stepX(Math.min(g.step, g.steps));
  root.position.set(g.carX, L.carY, 0.3);
  K.scene.add(root);
  g.car = { root, body: m.body, wheels: m.wheels, eyes: m.eyes, blink: createBlink(), hop: -1, hex };
  g.carHex = hex;
}

function removeCar() {
  if (!g.car) return;
  K.scene.remove(g.car.root);
  disposeTree(g.car.root);
  g.car = null;
}

function driveTo(x) {
  g.carFrom = g.carX;
  g.carTo = x;
  g.moveT = 0;
  K.sound.engine();
}

function updateCar(dt) {
  const c = g.car;
  if (!c) return;
  let v = 0;
  if (g.moveT >= 0) {
    g.moveT += dt;
    const k = Math.min(g.moveT / STEP_TIME, 1);
    const x = g.carFrom + (g.carTo - g.carFrom) * ease.inOutSine(k);
    v = (x - g.carX) / Math.max(dt, 1e-3);
    g.carX = x;
    if (k >= 1) { g.moveT = -1; arrived(); }
  }
  c.root.position.x = g.carX;
  for (const w of c.wheels) w.rotation.z -= (v / (0.045 * g.L.carS)) * dt;
  let sq = 0;
  if (c.hop >= 0) {
    c.hop += dt;
    const k = Math.min(c.hop / 0.6, 1);
    sq = k < 0.2 ? 0.1 : k > 0.8 ? 0.08 : -0.08;
    c.body.position.y = Math.sin(k * Math.PI) * 0.04;
    if (c.hop > 0.6) c.hop = -1;
  } else {
    c.body.position.y = Math.abs(v) > 0.05 ? Math.abs(Math.sin(K.elapsed * 12)) * 0.006 : 0;
  }
  squash(c.body, sq, 1);
  c.blink(c.eyes, dt);
}

// ---------------------------------------------------------------- bites
function bite(kit) {
  if (g.phase !== 'eat' || g.moveT >= 0) return false;
  g.bites++;
  g.lastBite = kit.elapsed;
  g.lastPrompt = kit.elapsed;
  g.step = Math.min(g.step + 1, g.steps);
  driveTo(stepX(g.step));
  kit.reward.star();
  kit.sound.ding();
  kit.fx.burst(g.car.root.position.clone().setZ(0.8), { n: 24, hex: g.carHex, power: 0.6 });
  if (g.step < g.steps) kit.voice.say(['yum']);
  return true;
}

function arrived() {
  const kit = K;
  if (g.step > 0 && g.step < g.steps) {
    lightDot(g.step - 1, true);
    g.car.hop = 0;
    return;
  }
  if (g.step >= g.steps) {
    // In the garage: the door closes, the garage hops, "well done!".
    g.phase = 'home';
    g.phaseT = 0;
    kit.sound.sparkle();
    kit.sound.horn(0.35);
    kit.fx.burst(g.garage.root.position.clone().setY(g.L.carY + g.L.garageW * 0.6).setZ(0.8), { n: 60, power: 1 });
    g.garage.hop = 0;
    // The kit says "bravo" itself at the 5-star celebration: do not say it twice.
    if (kit.reward.stars !== 5) kit.voice.say(['bravo']);
  }
}

// The next car: a new color appears at the start, the door opens again.
function nextRound() {
  g.step = 0;
  g.phase = 'eat';
  g.phaseT = 0;
  g.moveT = -1;
  g.carX = stepX(0);
  for (const d of g.dots) { d.lit = false; d.t = -1; d.mesh.material.color.setHex(0xffffff); d.mesh.material.opacity = 0.75; d.mesh.scale.setScalar(1); }
  buildCar(pick(COLORS.filter((c) => c.hex !== g.carHex)).hex);
  g.car.spawn = 0;
  setDoor(1);
  K.sound.pop();
}

function updateGarage(dt) {
  const gr = g.garage;
  if (!gr) return;
  gr.blink(gr.eyes, dt);
  if (g.phase === 'home') {
    const k = Math.min(g.phaseT / 0.8, 1);
    setDoor(1 - ease.outCubic(k));             // the door rolls down
    if (g.car) g.car.root.visible = g.phaseT < 0.6;
    if (g.phaseT > HOME_TIME) nextRound();
  }
  let s = 1;
  if (gr.hop >= 0) {
    gr.hop += dt;
    s = 1 + Math.sin(Math.min(gr.hop / 0.6, 1) * Math.PI) * 0.08;
    if (gr.hop > 0.6) gr.hop = -1;
  }
  gr.root.scale.setScalar((g.L.garageW / 1) * s);
  if (g.car && g.car.spawn >= 0) {
    g.car.spawn += dt;
    g.car.root.scale.setScalar(g.L.carS * popIn(g.car.spawn));
    if (g.car.spawn > 0.5) { g.car.spawn = -1; g.car.root.scale.setScalar(g.L.carS); }
  }
}

// Hand to mouth. Returns true once per bite (after the hand went back down).
function detectBite(dt, kit) {
  const body = kit.body;
  const H = window.innerHeight;
  const pts = body.childPoints || body.points;   // "play with a parent": only the child's own bites count
  const mouths = pts.filter((p) => p.kind === 'mouth');
  const head = pts.find((p) => p.kind === 'head');
  const scale = body.size || 0.18 * H;          // shoulder width in px (a child at ~1 m: about 15-25% of the screen height)
  if (mouths.length) {
    const x = mouths.reduce((s, p) => s + p.x, 0) / mouths.length;
    const y = mouths.reduce((s, p) => s + p.y, 0) / mouths.length;
    g.mouthAt = { x, y, t: kit.elapsed };
  } else if (head) {
    g.mouthAt = { x: head.x, y: head.y + 0.12 * scale, t: kit.elapsed };   // the mouth is a little under the nose
  } else if (g.mouthAt && kit.elapsed - g.mouthAt.t > MOUTH_MEMORY) {
    g.mouthAt = null;
  }
  const hands = pts.filter((p) => p.kind === 'hand');
  if (!g.mouthAt || !hands.length) {
    g.dist = null;
    // No hand seen: it may be under the table (away) or in front of the face (near).
    // Only count it as "away" when the mouth is seen well.
    if (g.mouthAt && kit.elapsed - g.mouthAt.t < 0.1) { g.away += dt; g.near = 0; }
    if (g.away > AWAY_TIME) g.armed = true;
    return false;
  }
  const d = Math.min(...hands.map((p) => Math.hypot(p.x - g.mouthAt.x, p.y - g.mouthAt.y))) / scale;
  g.dist = d;
  if (d < NEAR) { g.near += dt; g.away = 0; }
  else if (d > AWAY) { g.away += dt; g.near = 0; }
  else { g.near = 0; }
  if (g.away > AWAY_TIME) g.armed = true;
  const gap = Number(kit.settings.bdGap) || 8;
  if (g.armed && g.near > NEAR_TIME) {
    // Every hand-to-mouth uses up the "armed" state, also a fast one inside the gap:
    // the next bite needs the hand down again, so eating fast never moves the car faster.
    g.armed = false;
    return kit.elapsed - g.lastBite > gap;
  }
  return false;
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'bite-drive',
  title: 'Bite and Drive',      // translations: web/lang/<code>.js games['bite-drive'].title
  icon: '🥄',
  art: new URL('./card.svg', import.meta.url).href,
  cardColor: '#fff4e5',
  setup: 'mirror',
  handMarks: false,                // no glowing mittens over the face while eating
  ageMin: 2,
  voiceClips: [
    'yum', 'bite', 'bravo', // texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['bite-drive'].opt.<key> (choices: <key>_<value>)
    { key: 'bdSteps', type: 'select', icon: '🏠', default: 5, choices: [{ value: 3 }, { value: 5 }, { value: 8 }] },
    { key: 'bdGap', type: 'select', icon: '🐢', default: 8, choices: [{ value: 4 }, { value: 8 }, { value: 15 }] },
    { key: 'bdAuto', type: 'checkbox', icon: '📷', default: true },
    { key: 'bdRemind', type: 'checkbox', icon: '🔔', default: true },
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1400,
  debug: g,

  start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    g.steps = Number(kit.settings.bdSteps) || 5;
    Object.assign(g, {
      step: 0, moveT: -1, phase: 'eat', phaseT: 0, doorOpen: 1, near: 0, away: 0, armed: false, mouthAt: null, dist: null,
      bites: 0, lastBite: -99, lastTap: -99, lastPrompt: 0, hintUntil: 12, carHex: pick(COLORS).hex,
    });
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
  },

  update(dt, kit) {
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }
    g.phaseT += dt;

    // A bite seen by the camera (always tracked, so "armed" stays right; counted only when on).
    const seen = detectBite(dt, kit);
    if (seen && kit.settings.bdAuto) bite(kit);

    // A soft reminder after a long quiet time: the car hops and honks, "one bite?".
    if (kit.settings.bdRemind && g.phase === 'eat' && g.moveT < 0 && kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
      g.lastPrompt = kit.elapsed;
      if (g.car) g.car.hop = 0;
      kit.sound.horn(0.25);
      kit.voice.say(['bite']);
    }

    updateCar(dt);
    updateGarage(dt);
    updateDots(dt);
  },

  // The parent counts a bite with a tap anywhere (no hitCircle zones in this game).
  onTouch(touch, kit) {
    if (kit.elapsed - g.lastTap < TAP_GAP) return;
    g.lastTap = kit.elapsed;
    if (!bite(kit)) {
      if (Number.isFinite(touch.x)) kit.fx.burst(kit.view.toWorld(touch.x, touch.y, 0.5), { n: 8, power: 0.35 });
      kit.sound.blip();
    }
  },

  resize(kit) {
    kit.view.update();
    const moving = g.moveT >= 0;
    if (moving) { g.moveT = -1; }
    destroyScene();
    buildScene();
    if (moving && g.step >= g.steps) arrived();
  },

  canEnd: () => g.moveT < 0,
  celebrateAt: () => (g.garage ? g.garage.root.position.clone().setZ(1) : new THREE.Vector3(0, 0, 1)),

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
