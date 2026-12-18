// Road Trip: drive down a 3D street from the driver's seat and catch balls.
//
// TV + camera game with a driver's view. The street runs from the bottom of
// the screen to the horizon; trees, houses and lamp posts pass by at the sides.
// Nothing is drawn above the horizon: the camera picture is the sky, so the
// child still sees himself in the middle of the screen. The road and the grass
// are see-through near the child's feet.
//
// The car drives forward by itself, calm and slow. A ball waits on the road,
// on the left or the right. The child steers:
//   1. Arms: both hands wide apart, tilted like a steering wheel. The car goes
//      to the side of the lower hand; level arms bring it back to the middle.
//      The steering wheel at the bottom turns with the arms.
//   2. Walk / lean: when the arms are not spread, the car follows the body
//      center left and right.
//   3. Parent tap: a tap on the left or right part of the screen steers there.
// Nothing is missed: when the car is not in line with the ball, it slows down
// and stops in front of the ball and waits. In line, it drives on and catches
// the ball: a hop, a soft horn, confetti, the voice says the ball and its color,
// a star. After 9 s without a catch the ball wiggles and the voice asks
// "ball, where?". Every few balls a traffic light turns red: the car stops by
// itself ("red, stop"), then green ("green, go").
//
// Languages: this file has NO text for people. Title, hint and option labels
// are in web/lang/<code>.js games['road-trip']; voice words are in words.

import * as THREE from 'three';
import { COLORS, makeBall, makeShadow, disposeTree, toyPaint } from '../../kit/toys.js';
import { popIn } from '../../kit/anim.js';
import { makeRoad } from '../../kit/street.js';
import { buildTrafficLight, showLamp, animateLamps, disposeGroup } from '../../kit/lights.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const clamp = THREE.MathUtils.clamp;

// World (units are about meters). The car drives toward -z; the world moves
// toward the camera (+z), the camera only moves left and right.
const ROAD_W = 7;             // road width (two lanes)
const MAX_X = 2.1;            // the car center stays this far from the middle
const EYE = 1.2;              // driver's eye height
const PITCH = 0.11;           // the view looks up a bit: the horizon sits low (~62% from the top), the sky (camera) is big
const FOV = 50;
const FAR = 110;              // things appear this far away
const NEAR_END = 6;           // things behind the camera are recycled here
const VMAX = 8;               // forward speed, units / s (calm)
const BALL_R = 0.45;
const BALL_FAR = 50;          // a new ball appears this far ahead (~6 s to reach it)
const STOP_D = 7;             // the car stops this far before a ball it is not in line with
const SLOW_LEN = 16;          // distance over which it slows down
const CATCH_D = 4.6;          // the ball is caught at this distance ahead
const REACH = 1.0;            // car to ball, across the road, for "in line"
const MAGNET = 1.8;           // a close ball rolls toward the car inside this distance
const LIGHT_EVERY = 3;        // a traffic light after this many balls (when on)
const LIGHT_STOP_D = 13;      // the car stops this far before the traffic light (it stays below the star bar and the ✕ button)
const RED_WAIT = 2.6;         // s at red after the car has stopped

const PROMPT_AFTER = 9;       // s without a catch -> invite the child
const NEXT_BALL = 1.2;        // s after a catch -> the next ball appears
const TAP_HOLD = 2.5;         // s a parent tap keeps the car's target
const ARMS_HOLD = 0.6;        // s the arm steering stays active when the hands drop out for a moment
const LOST_HOLD = 1.5;        // s the last target stays when nobody is seen
const DEAD_ANGLE = 0.09;      // rad (~5°): small tilts do nothing
const FULL_ANGLE = 0.45;      // rad (~26°): full steer
const SPREAD_MIN = 1.1;       // hands at least this many shoulder widths apart = "arms out"
const WALK_RANGE = 0.22;      // share of the screen width from the middle for a full steer by walking

const HINT = {
  icon: '🛣️',
  middle: true,
  textKey: 'hint',       // web/lang/<code>.js games['road-trip'].hint
};

let K = null;
const g = {
  root: null,            // the whole world (ground, road, scenery, ball, light, dashboard)
  mats: null,            // shared materials of the scenery
  fade: null,            // alpha texture: the ground fades out at the horizon
  roadTex: null,         // asphalt texture (scrolls)
  scenery: [],           // { obj, z, kind } recycled along the road
  dashes: [],            // middle line pieces
  dash: null,            // { root, wheel }
  carHex: 0,
  ball: null,            // { root, toy, k, shadow, color, hex, x, z, state, t, wiggle }
  light: null,           // { root, lamps, line, z, state, t }
  carX: 0, carV: 0,      // across the road
  speed: 0,              // forward
  targetX: 0,
  steer: 0,              // -1..1, for the steering wheel
  mode: 'none',          // tap | arms | walk | none (what steers now)
  tapX: 0, tapAt: -99,
  armsAt: -99, seenAt: -99,
  side: 1,
  lastColor: null,
  nextBallAt: 0,
  sinceLight: 0,
  lastPrompt: 0,
  hop: -1,
  catches: 0,
  hintUntil: 0,
  odo: 0,                // distance driven (for the road bounce)
};

// ---------------------------------------------------------------- textures + materials
// Opaque near the car, transparent at the horizon (white = opaque).
function fadeTexture() {
  const c = document.createElement('canvas');
  c.width = 4; c.height = 256;
  const x = c.getContext('2d');
  const grad = x.createLinearGradient(0, 0, 0, 256);   // top of the picture = far end
  grad.addColorStop(0, '#000');
  grad.addColorStop(0.2, '#000');
  grad.addColorStop(0.5, '#fff');
  grad.addColorStop(1, '#fff');
  x.fillStyle = grad;
  x.fillRect(0, 0, 4, 256);
  return new THREE.CanvasTexture(c);
}

function makeMats() {
  return {
    trunk: toyPaint(0x8d6e63),
    leaves: [toyPaint(0x43a047), toyPaint(0x66bb6a), toyPaint(0x2e7d32)],
    walls: [toyPaint(0xfff3e0), toyPaint(0xffe0b2), toyPaint(0xe3f2fd), toyPaint(0xf8bbd0), toyPaint(0xdcedc8)],
    roofs: [toyPaint(0xe53935), toyPaint(0x1e88e5), toyPaint(0xfb8c00)],
    window: toyPaint(0x90caf9),
    door: toyPaint(0x6d4c41),
    pole: toyPaint(0xb0bec5),
    lamp: toyPaint(0xfff59d),
    flower: [toyPaint(0xff5277), toyPaint(0xffd54f), toyPaint(0xba68c8)],
  };
}

// ---------------------------------------------------------------- scenery models
function makeTree() {
  const m = g.mats;
  const grp = new THREE.Group();
  const h = rand(1.0, 1.6);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, h, 10), m.trunk);
  trunk.position.y = h / 2;
  grp.add(trunk);
  const leaf = pick(m.leaves);
  if (Math.random() < 0.5) {
    const r = rand(0.9, 1.3);
    const top = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), leaf);
    top.position.y = h + r * 0.8;
    grp.add(top);
  } else {
    for (let i = 0; i < 2; i++) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(1.2 - i * 0.3, 1.6, 14), leaf);
      cone.position.y = h + 0.6 + i * 0.9;
      grp.add(cone);
    }
  }
  return grp;
}

function makeHouse() {
  const m = g.mats;
  const grp = new THREE.Group();
  const w = rand(3, 4.4), h = rand(2.2, 3), d = rand(3, 4);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), pick(m.walls));
  wall.position.y = h / 2;
  grp.add(wall);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(Math.max(w, d) * 0.78, 1.6, 4), pick(m.roofs));
  roof.rotation.y = Math.PI / 4;
  roof.position.y = h + 0.8;
  grp.add(roof);
  // Windows and a door on the side that faces the road (set by the caller with rotation.y).
  for (const wx of [-w * 0.27, w * 0.27]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.6, 0.06), m.window);
    win.position.set(wx, h * 0.62, d / 2 + 0.02);
    grp.add(win);
  }
  const door = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.1, 0.06), m.door);
  door.position.set(0, 0.55, d / 2 + 0.02);
  grp.add(door);
  return grp;
}

function makeLampPost() {
  const m = g.mats;
  const grp = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 3, 8), m.pole);
  pole.position.y = 1.5;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.22, 14, 10), m.lamp);
  head.position.y = 3.1;
  grp.add(pole, head);
  return grp;
}

function makeFlowers() {
  const m = g.mats;
  const grp = new THREE.Group();
  for (let i = 0; i < 5; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), pick(m.flower));
    f.position.set(rand(-0.7, 0.7), 0.16, rand(-0.7, 0.7));
    grp.add(f);
  }
  return grp;
}

// One scenery thing at distance z on one side of the road.
function placeScenery(item, z) {
  const s = item.side;
  const edge = ROAD_W / 2;
  item.z = z;
  if (item.kind === 'house') item.x = s * (edge + rand(5.5, 9));
  else if (item.kind === 'lamp') item.x = s * (edge + 0.5);
  else if (item.kind === 'flowers') item.x = s * (edge + rand(1.2, 3));
  else item.x = s * (edge + rand(1.8, 8));
  if (item.kind === 'house') item.obj.rotation.y = s > 0 ? -Math.PI / 2 : Math.PI / 2;
  item.obj.position.set(item.x, 0, z);
}

function buildScenery(root) {
  const span = FAR + NEAR_END;
  const add = (kind, side, z) => {
    const obj = kind === 'tree' ? makeTree() : kind === 'house' ? makeHouse() : kind === 'lamp' ? makeLampPost() : makeFlowers();
    root.add(obj);
    const item = { obj, kind, side, z: 0, x: 0 };
    placeScenery(item, z);
    g.scenery.push(item);
  };
  for (const side of [-1, 1]) {
    for (let z = NEAR_END; z > -FAR; z -= rand(5, 9)) add('tree', side, z);
    for (let z = NEAR_END - rand(0, 20); z > -FAR; z -= rand(26, 40)) add('house', side, z);
    for (let z = NEAR_END - (side > 0 ? 0 : 7); z > -FAR; z -= 14) add('lamp', side, z);
    for (let z = NEAR_END - rand(0, 10); z > -FAR; z -= rand(12, 20)) add('flowers', side, z);
  }
  return span;
}

// ---------------------------------------------------------------- dashboard
// The car's hood at the bottom edge and a steering wheel that turns with the arms.
function makeDashboard(hex) {
  const grp = new THREE.Group();
  const paint = toyPaint(hex);
  const hood = new THREE.Mesh(new THREE.SphereGeometry(1, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), paint);
  hood.scale.set(1.8, 0.2, 0.6);
  hood.position.set(0, 0.68, -1.2);     // only its top shows: a thin band at the bottom edge
  grp.add(hood);
  const wheel = new THREE.Group();
  const rim = toyPaint(0x2b2f36);
  wheel.add(new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.017, 12, 40), rim));
  for (const a of [Math.PI / 2, Math.PI / 2 + (2 * Math.PI) / 3, Math.PI / 2 - (2 * Math.PI) / 3]) {
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.016, 0.012), rim);
    spoke.position.set(Math.cos(a) * 0.052, Math.sin(a) * 0.052, 0);
    spoke.rotation.z = a;
    wheel.add(spoke);
  }
  wheel.add(new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.024, 20).rotateX(Math.PI / 2), paint));
  const holder = new THREE.Group();
  holder.position.set(0, EYE - 0.26, -0.75);
  holder.rotation.x = -0.35;              // leans back toward the driver
  holder.add(wheel);
  grp.add(holder);
  return { root: grp, wheel, hood };
}

// ---------------------------------------------------------------- scene
function buildScene() {
  const root = new THREE.Group();
  g.root = root;
  g.mats = makeMats();
  g.fade = fadeTexture();
  const len = FAR + NEAR_END;
  const midZ = NEAR_END - len / 2;

  // Grass: soft and see-through near the child's feet, gone at the horizon.
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(90, len),
    new THREE.MeshBasicMaterial({ color: 0x8bd17c, transparent: true, opacity: 0.55, alphaMap: g.fade, depthWrite: false }),
  );
  grass.rotation.x = -Math.PI / 2;
  grass.position.set(0, -0.01, midZ);
  grass.renderOrder = -5;
  root.add(grass);

  // The kit road, laid flat; the same fade at the far end.
  const road = makeRoad({ length: len, width: ROAD_W, vertical: true, curb: 0.35, opacity: 0.8 });
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0, midZ);
  road.traverse((o) => {
    if (!o.material) return;
    o.material.alphaMap = g.fade;
    o.material.transparent = true;
    o.material.needsUpdate = true;
    if (o.material.map) g.roadTex = o.material.map;
  });
  root.add(road);

  // Dashed middle line.
  const dashMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false });
  const dashGeo = new THREE.PlaneGeometry(0.18, 2).rotateX(-Math.PI / 2);
  g.dashes = [];
  for (let z = NEAR_END; z > -FAR; z -= 5) {
    const d = new THREE.Mesh(dashGeo, dashMat);
    d.position.set(0, 0.01, z);
    d.renderOrder = -1;
    root.add(d);
    g.dashes.push(d);
  }

  g.scenery = [];
  buildScenery(root);

  g.dash = makeDashboard(g.carHex);
  root.add(g.dash.root);

  K.scene.add(root);
  K.fx.defaults = { size: 1.3, floor: 0 };
}

function destroyScene() {
  removeBall();
  removeLight();
  if (g.root) { K.scene.remove(g.root); disposeTree(g.root); g.root = null; }
  if (g.mats) {
    for (const v of Object.values(g.mats)) (Array.isArray(v) ? v : [v]).forEach((m) => m.dispose());
    g.mats = null;
  }
  g.fade?.dispose();
  g.fade = null;
  g.roadTex = null;
  g.scenery = [];
  g.dashes = [];
  g.dash = null;
}

// ---------------------------------------------------------------- camera (the driver's eyes)
function placeCamera(dt) {
  const cam = K.camera;
  // A small road bounce, a hop after a catch, a slight turn toward the steering.
  let lift = Math.sin(g.odo * 1.7) * 0.012 * (g.speed / VMAX);
  if (g.hop >= 0) {
    g.hop += dt;
    const k = Math.min(g.hop / 0.6, 1);
    lift += Math.sin(k * Math.PI) * 0.12;
    if (g.hop > 0.6) g.hop = -1;
  }
  const yaw = clamp(g.carV / 4, -1, 1) * 0.06;
  cam.position.set(g.carX, EYE + lift, 0);
  cam.rotation.set(PITCH, -yaw, 0, 'YXZ');
  g.dash.root.position.set(g.carX, lift * 0.6, 0);
  g.dash.root.rotation.y = -yaw;
  // Steering wheel: follows the arms; when walking it shows the driving direction.
  const show = g.mode === 'arms' ? g.steer : clamp(g.carV / 3, -1, 1) * 0.6;
  g.dash.wheel.rotation.z += (-show * 1.4 - g.dash.wheel.rotation.z) * Math.min(1, dt * 10);
}

// ---------------------------------------------------------------- driving
function updateDrive(dt) {
  // Across the road: position control, soft start and stop.
  const want = clamp((g.targetX - g.carX) * 3, -4, 4);
  g.carV += (want - g.carV) * Math.min(1, dt * 6);
  g.carX = clamp(g.carX + g.carV * dt, -MAX_X, MAX_X);

  // Forward: full speed, but stop before a ball that is not in line,
  // and before a red traffic light.
  let vTarget = VMAX;
  const b = g.ball;
  if (b && b.state !== 'got' && Math.abs(b.x - g.carX) > REACH) {
    vTarget = Math.min(vTarget, VMAX * clamp((-b.z - STOP_D) / SLOW_LEN, 0, 1));
  }
  const L = g.light;
  if (L && (L.state === 'yellow' || L.state === 'red')) {
    vTarget = Math.min(vTarget, VMAX * clamp((-L.z - LIGHT_STOP_D) / SLOW_LEN, 0, 1));
  }
  g.speed += (vTarget - g.speed) * Math.min(1, dt * (vTarget < g.speed ? 3 : 1.5));
  if (g.speed < 0.05 && vTarget < 0.05) g.speed = 0;
  const dz = g.speed * dt;
  g.odo += dz;

  // The world moves toward the camera.
  const span = FAR + NEAR_END;
  for (const it of g.scenery) {
    it.z += dz;
    if (it.z > NEAR_END) placeScenery(it, it.z - span);
    it.obj.position.z = it.z;
    it.obj.scale.setScalar(clamp((it.z + FAR) / 20, 0.001, 1));   // grows in at the horizon
  }
  for (const d of g.dashes) {
    d.position.z += dz;
    if (d.position.z > NEAR_END) d.position.z -= span;
  }
  if (g.roadTex) g.roadTex.offset.y -= dz / 1.6;
  if (b) b.z += dz;
  if (L) L.z += dz;
}

// ---------------------------------------------------------------- the ball
function newBall() {
  removeBall();
  const color = pick(COLORS.filter((c) => c.key !== g.lastColor));
  g.lastColor = color.key;
  const toy = makeBall(color.hex);
  const k = BALL_R / toy.radius;
  toy.body.scale.setScalar(k);
  const root = new THREE.Group();
  root.add(toy.body);
  const shadow = makeShadow(BALL_R * 1.2);
  root.add(shadow);
  // Away from the car, so the child has to steer.
  let side = g.side;
  let x = side * rand(0.55, 1) * MAX_X;
  if (Math.abs(x - g.carX) < 1.4) { side = -side; x = side * rand(0.55, 1) * MAX_X; }
  g.side = -side;
  const z = -BALL_FAR;
  root.position.set(x, 0, z);
  g.root.add(root);
  g.ball = { root, toy, k, shadow, color: color.key, hex: color.hex, x, z, state: 'come', t: 0, wiggle: -1 };
  g.lastPrompt = K.elapsed;
}

function removeBall() {
  const b = g.ball;
  if (!b) return;
  b.root.parent?.remove(b.root);
  disposeTree(b.root);
  g.ball = null;
}

function updateBall(dt) {
  const b = g.ball;
  if (!b) return;
  b.t += dt;
  const d = -b.z;
  let s = clamp((b.z + FAR) / 20, 0.001, 1) * (b.state === 'come' ? popIn(Math.min(b.t, 1)) : 1);
  let hop = 0, rz = 0;
  if (b.state === 'come') {
    // A happy hop now and then: "here I am". A close ball rolls toward the car.
    hop = Math.abs(Math.sin(b.t * 2.6)) * BALL_R * 0.35;
    if (d < 14 && Math.abs(b.x - g.carX) < MAGNET) b.x += (g.carX - b.x) * Math.min(1, dt * 1.5);
    if (b.wiggle >= 0) {
      b.wiggle += dt;
      rz = Math.sin(b.wiggle * 18) * 0.35 * (1 - b.wiggle / 0.9);
      s *= 1 + 0.18 * Math.sin(Math.min(b.wiggle / 0.9, 1) * Math.PI);
      if (b.wiggle > 0.9) b.wiggle = -1;
    }
  } else if (b.state === 'got') {
    // Jumps up and pops.
    hop = b.t * 5;
    s = Math.max(0.001, 1 + b.t * 1.5 - (b.t > 0.25 ? (b.t - 0.25) * 8 : 0));
    if (b.t > 0.45) { removeBall(); return; }
  }
  b.root.position.set(b.x, 0, b.z);
  b.toy.body.position.y = hop;
  b.toy.body.rotation.z = rz;
  b.toy.body.scale.setScalar(b.k * s);
  b.shadow.scale.setScalar(Math.max(0.001, (b.state === 'got' ? 0 : 1) * (1 - hop / (BALL_R * 3))));
}

// ---------------------------------------------------------------- traffic light
function newLight() {
  removeLight();
  const tl = buildTrafficLight({ x: 0, y: 0, lampR: 0.34, step: 0.8, vertical: true });
  const root = new THREE.Group();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 10), toyPaint(0xb0bec5));   // own material: disposeGroup frees it
  pole.position.set(0, 1.3, -0.25);
  tl.root.position.set(0, 3.7, 0);
  root.add(pole, tl.root);
  // A wide white stop line across the road, in front of the light.
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(ROAD_W - 0.7, 0.5).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  line.renderOrder = -1;
  line.position.set(-(ROAD_W / 2 + 0.5), 0.012, 0.5);
  root.add(line);
  const z = -BALL_FAR - 10;
  root.position.set(ROAD_W / 2 + 0.5, 0, z);
  g.root.add(root);
  showLamp(tl.lamps, 'green', false);
  g.light = { root, lamps: tl.lamps, z, state: 'green', t: 0, stopped: 0, on: 'green' };
}

function removeLight() {
  const L = g.light;
  if (!L) return;
  disposeGroup(L.root.parent || K.scene, L.root, L.lamps);
  g.light = null;
}

function setLamp(L, key) {
  L.on = key;
  showLamp(L.lamps, key, true);
}

function updateLight(dt, kit) {
  const L = g.light;
  if (!L) return;
  L.t += dt;
  const d = -L.z;
  if (L.state === 'green' && !L.passed && d < LIGHT_STOP_D + 22) {
    L.state = 'yellow'; L.t = 0;
    setLamp(L, 'yellow');
    kit.sound.blip();
  } else if (L.state === 'yellow' && L.t > 1.1) {
    L.state = 'red'; L.t = 0;
    setLamp(L, 'red');
    kit.voice.say(['red', 'stop']);
  } else if (L.state === 'red') {
    if (g.speed < 0.3) {
      if (!L.stopped) kit.sound.brake?.();
      L.stopped += dt;
    }
    if (L.stopped > RED_WAIT) {
      L.state = 'green'; L.passed = true; L.t = 0;
      setLamp(L, 'green');
      kit.sound.ding();
      kit.voice.say(['green', 'go']);
      g.hop = 0;
      g.lastPrompt = kit.elapsed;
    }
  }
  L.root.position.z = L.z;
  L.root.scale.setScalar(clamp((L.z + FAR) / 20, 0.001, 1));
  animateLamps(L.lamps, L.on, kit.elapsed, dt);
  if (L.z > NEAR_END) {
    removeLight();
    g.nextBallAt = kit.elapsed + 0.6;
  }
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
  const t = K.elapsed;
  const how = K.settings.rtSteer || 'both';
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
    g.targetX = arms * MAX_X;
    return;
  }
  if (g.mode === 'arms' && t - g.armsAt < ARMS_HOLD) return;   // a hand dropped out for a moment
  const c = K.body.center;
  if (c && how !== 'arms') {
    g.seenAt = t;
    g.mode = 'walk';
    g.steer = 0;
    const off = clamp((c.x - window.innerWidth / 2) / (WALK_RANGE * window.innerWidth), -1, 1);
    g.targetX = off * MAX_X;
    return;
  }
  if (t - g.seenAt > LOST_HOLD) { g.mode = 'none'; g.steer = 0; }   // the car keeps its place on the road
}

// ---------------------------------------------------------------- rules
function caught(kit) {
  const b = g.ball;
  b.state = 'got';
  b.t = 0;
  g.hop = 0;
  g.catches++;
  g.sinceLight++;
  g.lastPrompt = kit.elapsed;
  g.nextBallAt = kit.elapsed + NEXT_BALL;
  kit.sound.sparkle();
  kit.sound.horn(0.35);
  kit.fx.burst(new THREE.Vector3(b.x, BALL_R * 1.5, b.z), { n: 40, hex: b.hex, power: 0.9 });
  kit.voice.say(kit.voice.phrase('thingColor', { thing: 'ball', color: b.color }));
  kit.reward.star();
}

function nextThing(kit) {
  g.nextBallAt = 0;
  if (kit.settings.rtLights !== false && g.sinceLight >= LIGHT_EVERY) {
    g.sinceLight = 0;
    newLight();
  } else {
    newBall();
  }
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'road-trip',
  title: 'Road Trip',              // translations: web/lang/<code>.js games['road-trip'].title
  icon: '🛣️',
  art: new URL('./card.svg', import.meta.url).href,
  cardColor: '#eaf6ff',
  setup: 'mirror',
  ageMin: 2,
  voiceClips: [
    'car', 'go', 'ball', 'where', 'red', 'blue', 'yellow', 'green', 'stop', 'bravo', // texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['road-trip'].opt.<key> (choices: rtSteer_<value>)
    { key: 'rtSteer', type: 'select', icon: '🕹️', default: 'both', choices: [{ value: 'both' }, { value: 'arms' }, { value: 'walk' }] },
    { key: 'rtLights', type: 'checkbox', icon: '🚦', default: true },
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1400,
  debug: g,                        // browser tests: __app.games.find(x => x.id === 'road-trip').debug

  start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    kit.camera.fov = FOV;
    kit.camera.far = FAR + 20;
    kit.camera.updateProjectionMatrix();
    Object.assign(g, {
      ball: null, light: null, carHex: pick(COLORS).hex, carX: 0, carV: 0, speed: 0, targetX: 0, steer: 0, mode: 'none',
      tapX: 0, tapAt: -99, armsAt: -99, seenAt: -99, side: Math.random() < 0.5 ? -1 : 1, lastColor: null,
      nextBallAt: 2.2, sinceLight: 0, lastPrompt: 0, hop: -1, catches: 0, hintUntil: 10, odo: 0,
    });
    buildScene();
    placeCamera(0);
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
    updateDrive(dt);

    if (!g.ball && !g.light && g.nextBallAt && kit.elapsed > g.nextBallAt) nextThing(kit);
    const b = g.ball;
    if (b && b.state === 'come' && -b.z <= CATCH_D && Math.abs(b.x - g.carX) <= REACH) caught(kit);

    // Invite the child after a quiet time: the ball wiggles, the voice asks.
    if (b && b.state === 'come' && kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
      g.lastPrompt = kit.elapsed;
      b.wiggle = 0;
      kit.sound.blip();
      kit.voice.say(kit.voice.phrase('askWhere', { thing: 'ball' }));
    }
    updateBall(dt);
    updateLight(dt, kit);
    placeCamera(dt);
  },

  // Parent help: a tap on the left or right part of the screen steers there.
  onTouch(touch, kit) {
    if (!Number.isFinite(touch.x)) return;
    const off = clamp((touch.x / window.innerWidth - 0.5) / 0.3, -1, 1);
    g.tapX = off * MAX_X;
    g.tapAt = kit.elapsed;
    kit.sound.blip();
  },

  resize(kit) {
    kit.camera.fov = FOV;
    kit.camera.updateProjectionMatrix();
  },

  canEnd: () => g.ball?.state !== 'got',
  celebrateAt: () => new THREE.Vector3(g.carX, EYE + 0.4, -6),

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    kit.view.setup();              // back to the normal mirror camera for the next game
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
