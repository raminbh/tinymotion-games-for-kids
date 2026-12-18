// Traffic Light, game A: "I am the traffic light".
//
// TV + camera game. The child sees himself like in a mirror. Two big, friendly
// lamps hang from the top corners (red left, green right; the middle stays
// free so he always sees himself) and cartoon cars drive along a road at the
// bottom. The child touches the RED lamp: the cars brake and stop
// ("red! stop!"), and a duck crosses the street. He touches the GREEN lamp:
// the cars honk "thank you" and drive on ("green! go!"). Every change = a star.
//
// Each lamp hangs on its cable like a pendulum: a touch makes it swing softly
// (toward the hand's move), then it calms down by itself.
//
// Toddler rules: huge touch zones (hands, motion, or a parent tap), no fail
// state, cars always stop for the duck, voice for every change.
//
// Ready-made part: the swinging lamps use the cannon-es physics engine
// (kit/physics.js: a DistanceConstraint = a rope of fixed length, movement
// only in the screen plane). The cars stay scripted: they must stop exactly
// at the line.

import * as THREE from 'three';
import { COLORS, makeCar, disposeTree } from '../../kit/toys.js';
import { buildTrafficLight, showLamp, animateLamps, disposeGroup, LAMP_HEX } from '../../kit/lights.js';
import { createBlink } from '../../kit/anim.js';
import { makeRoad } from '../../kit/street.js';
import { CANNON, createWorld, stepWorld, clearWorld } from '../../kit/physics.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const CHANGE_COOLDOWN = 1.2;   // s between light changes
const PROMPT_AFTER = 9;        // s without a change -> the other lamp invites the child
const HANDS_UP_TIME = 0.5;     // s with both hands up = red
const SWING_V = 0.8;           // world units / s: push of a lamp on a light change (about 10 degrees)
const SWING_SMALL = 0.4;       // a smaller push (invitation, touching the lamp that is already on)
const SWING_GAP = 1.2;         // s between two small pushes of the same lamp
const SWING_G = 9.8;           // world units / s^2: a ~3 s swing

const HINT = {
  icon: '📺',
  middle: true,
  textKey: 'hint',       // text in web/lang/<code>.js: games['traffic-light'].hint
};

let K = null;
const g = {
  root: null,           // static scene (road, light)
  lamps: {},            // red / green: { group, hang, disc, onTex, offTex, glow, pop, wiggle }
  swing: null,          // { world, bobs: { red, green }: { bob, anchor, pushedAt } }
  cars: [],
  duck: null,
  light: 'green',
  lastChange: -10,
  lastPrompt: 0,
  handsUpFor: 0,
  nextCarAt: 0,
  hintUntil: 0,
  L: null,              // layout numbers (world units)
};

// ---------------------------------------------------------------- scene
function layout() {
  const B = K.view.bounds;
  const roadH = B.height * 0.2;
  const roadY = B.bottom + roadH * 0.62;
  const carS = Math.min(0.13 * B.width, 0.27 * B.height) / 0.34;
  const lampR = Math.min(0.095 * B.height, 0.075 * B.width);
  // Lamps sit left and right of a free middle column (the child stands there).
  const lampDX = Math.max(0.22 * B.width, 3.2 * lampR);
  const lightY = B.top - Math.max(0.26 * B.height, 1.9 * lampR);
  const zebraW = Math.max(1.4, 0.11 * B.width);
  return {
    B, roadH, roadY, carS, lampR, lampDX, lightY, zebraW,
    stopX: -zebraW / 2 - 0.25,          // front bumpers stop here (cars come from the left)
    carLen: 0.36 * carS,
    vmax: 0.2 * B.width,
  };
}

function buildScene() {
  const L = (g.L = layout());
  const root = new THREE.Group();
  const B = L.B;

  // Road (semi-transparent so the child still sees his feet)
  const basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false });
  const road = makeRoad({ length: B.width * 1.3, width: L.roadH, curb: L.roadH * 0.06, opacity: 0.82 });
  road.position.set(0, L.roadY, -0.6);
  root.add(road);
  // Zebra crossing: bars parallel to the road, stacked across it.
  const bars = 5;
  for (let i = 0; i < bars; i++) {
    const h = (L.roadH * 0.8) / (bars * 2 - 1);
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(L.zebraW, h), basic(0xffffff, 0.92));
    bar.position.set(0, L.roadY + L.roadH * 0.4 - h / 2 - i * 2 * h, -0.5);
    bar.renderOrder = -2;
    root.add(bar);
  }
  // Stop line
  const stop = new THREE.Mesh(new THREE.PlaneGeometry(0.12, L.roadH * 0.85), basic(0xffffff, 0.95));
  stop.position.set(L.stopX + 0.06 - 0.02, L.roadY, -0.5);
  stop.renderOrder = -2;
  root.add(stop);

  // Traffic light: two separate lamps on their own cables (red left, green
  // right), no bar and no yellow lamp, so the middle of the screen stays free.
  const light = buildTrafficLight({ y: L.lightY, lampR: L.lampR, step: L.lampDX, cableTop: B.top, keys: ['red', 'green'], split: true });
  root.add(light.root);
  g.lamps = light.lamps;
  buildSwing();

  K.scene.add(root);
  g.root = root;
  setLamps(false);
  K.fx.defaults = { size: L.carS * 0.75, floor: L.roadY - L.roadH * 0.3 };
}

function destroyScene() {
  for (const c of g.cars) { K.scene.remove(c.root); disposeTree(c.root); }
  g.cars = [];
  removeDuck();
  if (g.swing) clearWorld(g.swing.world);
  g.swing = null;
  disposeGroup(K.scene, g.root, g.lamps);
  g.root = null;
  g.lamps = {};
}

function setLamps(animate) { showLamp(g.lamps, g.light, animate); }

// ---------------------------------------------------------------- swinging lamps
const lampWorld = (key) => g.lamps[key].group.getWorldPosition(new THREE.Vector3());

// One pendulum per lamp: a static anchor at the top of the cable and a ball
// ("bob") at the lamp, joined by a rope of fixed length. No collisions.
function buildSwing() {
  const world = createWorld({ gravity: SWING_G });
  const bobs = {};
  for (const [key, l] of Object.entries(g.lamps)) {
    const top = l.hang.position;
    const at = lampWorld(key);
    const anchor = new CANNON.Body({ type: CANNON.Body.STATIC, position: new CANNON.Vec3(top.x, top.y, 0) });
    const bob = new CANNON.Body({
      mass: 1,
      shape: new CANNON.Sphere(g.L.lampR),
      position: new CANNON.Vec3(at.x, at.y, 0),
      linearDamping: 0.3,
      linearFactor: new CANNON.Vec3(1, 1, 0),   // swing only in the screen plane
      angularFactor: new CANNON.Vec3(0, 0, 0),
      collisionFilterGroup: 0,
      collisionFilterMask: 0,
    });
    world.addBody(anchor);
    world.addBody(bob);
    world.addConstraint(new CANNON.DistanceConstraint(anchor, bob, top.y - at.y));
    bobs[key] = { bob, anchor, pushedAt: -10 };
  }
  g.swing = { world, bobs };
}

// Push a lamp sideways. dir: -1 left, +1 right; 0 = away from the middle.
function pushLamp(key, dir, v) {
  const s = g.swing?.bobs[key];
  if (!s) return;
  const d = dir || Math.sign(s.anchor.position.x) || 1;
  s.bob.wakeUp();
  s.bob.velocity.x += d * v;
  s.pushedAt = K.elapsed;
}

// Direction of a hand move (screen px / s) for the push; 0 = no clear move.
const handDir = (touch) => (touch && Math.abs(touch.vx || 0) > 40 ? Math.sign(touch.vx) : 0);

function updateSwing(dt) {
  if (!g.swing) return;
  stepWorld(g.swing.world, dt);
  for (const [key, s] of Object.entries(g.swing.bobs)) {
    const dx = s.bob.position.x - s.anchor.position.x;
    const dy = s.bob.position.y - s.anchor.position.y;
    g.lamps[key].hang.rotation.z = Math.atan2(dx, -dy);
  }
}

// ---------------------------------------------------------------- cars
function spawnCar() {
  const L = g.L;
  const color = pick(COLORS);
  const model = makeCar(color.hex);
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.22;                    // see a bit of the roof
  model.body.rotation.y = -0.38;             // turn the smiling face toward the child
  tilt.add(model.body);
  const root = new THREE.Group();
  root.add(tilt);
  root.scale.setScalar(L.carS);
  const x = L.B.left - L.carLen;
  root.position.set(x, L.roadY - L.roadH * 0.28, 0.3);
  K.scene.add(root);
  g.cars.push({ root, body: model.body, wheels: model.wheels, eyes: model.eyes, blink: createBlink(), color, x, v: L.vmax * 0.8, stopped: false, honked: false });
}

function updateCars(dt) {
  const L = g.L;
  const red = g.light === 'red' || !!g.duck;
  // Sort front to back (largest x first).
  g.cars.sort((a, b) => b.x - a.x);
  for (let i = 0; i < g.cars.length; i++) {
    const c = g.cars[i];
    const front = c.x + L.carLen / 2;
    let limit = Infinity;
    if (red && front <= L.stopX + 0.05) limit = L.stopX;
    if (i > 0) limit = Math.min(limit, g.cars[i - 1].x - L.carLen / 2 - L.carLen * 0.35);
    let want = L.vmax;
    if (limit !== Infinity) want = Math.max(0, Math.min(L.vmax, (limit - front) * 2.2));
    const prevV = c.v;
    const acc = want > c.v ? L.vmax * 0.9 : L.vmax * 3.5;
    c.v += Math.sign(want - c.v) * Math.min(Math.abs(want - c.v), acc * dt);
    c.x += c.v * dt;
    c.root.position.x = c.x;
    for (const w of c.wheels) w.rotation.z -= (c.v / (0.045 * L.carS)) * dt;
    // Nose dips when braking, lifts when starting.
    const a = (c.v - prevV) / Math.max(dt, 1e-3);
    c.body.rotation.z += ((-a / L.vmax) * 0.04 - c.body.rotation.z) * Math.min(1, dt * 8);
    // Little bounce while driving, blinking eyes all the time.
    c.body.position.y = c.v > 0.05 ? Math.abs(Math.sin(K.elapsed * 12 + i)) * 0.008 * Math.min(1, c.v / L.vmax + 0.3) : 0;
    c.blink(c.eyes, dt);
    const nowStopped = c.v < 0.03;
    if (nowStopped && !c.stopped) c.stopped = true;
    if (!nowStopped && c.stopped && c.v > 0.2 * L.vmax) {
      c.stopped = false;
      if (!c.honked) { c.honked = true; K.delay(() => K.sound.horn(0.45), i * 220); }
    }
  }
  for (let i = g.cars.length - 1; i >= 0; i--) {
    const c = g.cars[i];
    if (c.x - L.carLen > L.B.right) {
      K.scene.remove(c.root);
      disposeTree(c.root);
      g.cars.splice(i, 1);
    }
  }
  const last = g.cars.reduce((m, c) => Math.min(m, c.x), Infinity);
  if (K.elapsed >= g.nextCarAt && g.cars.length < 4 && last > L.B.left + L.carLen * 0.8) {
    spawnCar();
    g.nextCarAt = K.elapsed + rand(2.2, 4.2);
  }
}

// ---------------------------------------------------------------- duck
function makeDuck() {
  const L = g.L;
  const mat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 });
  const d = new THREE.Group();
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.5, 20, 14), mat(0xffd54f));
  body.scale.set(1.25, 0.9, 0.9);
  d.add(body);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 18, 12), mat(0xffd54f));
  head.position.set(0.45, 0.55, 0);
  d.add(head);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.3, 12).rotateZ(-Math.PI / 2), mat(0xff8f00));
  beak.position.set(0.78, 0.5, 0);
  d.add(beak);
  for (const z of [0.18]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), mat(0x1d2b3a));
    eye.position.set(0.6, 0.65, z + 0.1);
    d.add(eye);
  }
  const s = L.carS * 0.14;
  d.scale.setScalar(s);
  d.rotation.y = -Math.PI / 2 + 0.5;   // walks "up" the screen, face toward the child
  return d;
}

function startDuck() {
  if (g.duck || !K.settings.tlDuck) return;
  const L = g.L;
  const root = makeDuck();
  const y0 = L.roadY - L.roadH * 0.55;
  root.position.set(0, y0, 0.6);
  K.scene.add(root);
  g.duck = { root, t: 0, y0, y1: L.roadY + L.roadH * 0.55, dur: 3.2 };
  K.sound.quack();
}

function updateDuck(dt) {
  const d = g.duck;
  if (!d) return;
  // Wait until the cars stand still before walking.
  const moving = g.cars.some((c) => c.v > 0.05 && c.x + g.L.carLen / 2 < g.L.stopX + 0.1);
  if (moving && d.t === 0) return;
  d.t += dt;
  const k = Math.min(d.t / d.dur, 1);
  d.root.position.y = d.y0 + (d.y1 - d.y0) * k;
  d.root.position.x = Math.sin(d.t * 9) * 0.04;
  d.root.rotation.z = Math.sin(d.t * 9) * 0.12;
  if (k >= 1) removeDuck();
}

function removeDuck() {
  if (!g.duck) return;
  K.scene.remove(g.duck.root);
  disposeTree(g.duck.root);
  g.duck = null;
}

// ---------------------------------------------------------------- light changes
function setLight(color, kit, touch) {
  if (color === g.light) {
    g.lamps[color].wiggle = 0;  // already on: just wiggle
    pushLamp(color, handDir(touch), SWING_SMALL);
    kit.sound.blip();
    return;
  }
  g.light = color;
  g.lastChange = kit.elapsed;
  g.lastPrompt = kit.elapsed;
  setLamps(true);
  kit.sound.ding();
  pushLamp(color, handDir(touch), SWING_V);
  kit.fx.burst(lampWorld(color).setZ(0.5), { n: 40, hex: LAMP_HEX[color], power: 0.8 });
  kit.reward.star();
  if (color === 'red') {
    if (g.cars.some((c) => c.v > 0.1 && c.x + g.L.carLen / 2 < g.L.stopX)) kit.sound.brake(0.6);
    kit.voice.say(['red', 'stop']);
    kit.delay(() => { if (g.light === 'red') startDuck(); }, 900);
  } else {
    for (const c of g.cars) c.honked = false;
    kit.voice.say(['green', 'go']);
  }
}

function updateLamps(dt) { animateLamps(g.lamps, g.light, K.elapsed, dt); }

function lampZone(key) {
  const p = K.view.toScreen(lampWorld(key));
  const rPx = g.L.lampR * K.view.pxPerUnit();
  return { x: p.x, y: p.y, r: Math.max(rPx * 1.7, window.innerHeight * 0.1) };
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'traffic-light',
  title: 'Traffic Light', // translations: web/lang/<code>.js games['traffic-light'].title
  icon: '🚦',
  art: new URL('./card.svg', import.meta.url).href, // start-screen picture (else the icon)
  cardColor: '#e9fbef',             // soft card color on the start screen
  setup: 'mirror',               // TV + camera (also works with taps on any screen)
  ageMin: 2,
  voiceClips: [
    'red', 'green', 'stop', 'go', // word texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['traffic-light'].opt.<key>
    { key: 'tlHandsUp', type: 'checkbox', icon: '🙌', default: true },
    { key: 'tlDuck', type: 'checkbox', icon: '🦆', default: true },
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1400,

  start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    Object.assign(g, { light: 'green', lastChange: -10, lastPrompt: 0, handsUpFor: 0, nextCarAt: 0.3, hintUntil: 10 });
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
  },

  update(dt, kit) {
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }

    // Touches on the lamps (hands, motion, or a parent tap).
    if (kit.elapsed - g.lastChange > CHANGE_COOLDOWN) {
      for (const key of ['red', 'green']) {
        const z = lampZone(key);
        const touch = kit.input.hitCircle(z.x, z.y, z.r, { kinds: ['hand'] });
        if (touch) {
          if (key !== g.light || touch.source === 'pointer') setLight(key, kit, touch);
          else if (kit.elapsed - g.swing.bobs[key].pushedAt > SWING_GAP) pushLamp(key, handDir(touch), SWING_SMALL);   // the lamp that is on: it only swings
          break;
        }
      }
      // Gesture: both hands up = stop.
      if (kit.settings.tlHandsUp && kit.body.handsUp) {
        g.handsUpFor += dt;
        if (g.handsUpFor > HANDS_UP_TIME && g.light !== 'red') setLight('red', kit);
      } else {
        g.handsUpFor = 0;
      }
    }

    // Invite the child: the other lamp wiggles and the voice asks for it.
    if (kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
      g.lastPrompt = kit.elapsed;
      const other = g.light === 'red' ? 'green' : 'red';
      g.lamps[other].wiggle = 0;
      pushLamp(other, 0, SWING_SMALL);
      kit.sound.blip();
      kit.voice.say(kit.voice.phrase('askWhere', { thing: other }));
    }

    updateSwing(dt);
    updateLamps(dt);
    updateCars(dt);
    updateDuck(dt);
  },

  // A tap that missed both lamps: small sparkle where the finger touched.
  onTouch(touch, kit) {
    if (!Number.isFinite(touch.x)) return;
    kit.fx.burst(kit.view.toWorld(touch.x, touch.y, 0.5), { n: 8, power: 0.35 });
    kit.sound.blip();
  },

  resize(kit) {
    kit.view.update();
    destroyScene();
    buildScene();
  },

  celebrateAt() {
    if (g.swing) for (const key of Object.keys(g.swing.bobs)) pushLamp(key, 0, SWING_V);   // both lamps swing with joy
    return new THREE.Vector3(0, g.L ? g.L.lightY - g.L.lampR * 2 : 0, 0.5);
  },

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
