// Hungry Truck: "feed the truck with balls".
//
// TV + camera game. The child sees himself like in a mirror. A big, friendly dump
// truck with a face parks at one side of the screen. It is hungry ("hungry!").
// A ball lies on the floor at the other side. The child walks to the ball (or
// kicks it, or touches it with a hand): the ball rolls to the truck and jumps
// into its open bed, bounces and settles on the other balls. The truck chews
// ("nom nom nom"), the voice says "yum yum!", and a star fills. When the bed is
// full ("full!"), the truck honks, opens its tailgate and tips the bed: all
// balls roll out behind it and pop into sparkles. Then it drives away and comes
// back at the OTHER side, so the child walks across the room for the next balls.
//
// Ready-made part: the balls in the bed and the tipping bed use the cannon-es
// physics engine (kit/physics.js), in the truck's own model units. The jump
// from the floor into the bed stays a scripted path (aim help: it never misses).
//
// Detection: body center x (walk to the ball), hands and feet near the ball,
// motion near the ball, or a parent tap on the ball. No fail state: a ball never
// misses the truck.
// Languages: no text here; see web/lang/<code>.js games['hungry-truck'] and words.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { COLORS, makeBall, disposeTree, toyPaint } from '../../kit/toys.js';
import { createBlink, popIn, squash, ease } from '../../kit/anim.js';
import { CANNON, createWorld, contact, addFloor, addBox, stepWorld, syncObject, clearWorld } from '../../kit/physics.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const PROMPT_AFTER = 9;        // s without a ball -> the ball wiggles, the voice invites
const READY_AFTER = 0.8;       // s after a ball appears before it can be kicked
const JUMP_TIME = 0.6;         // s for the jump from the floor into the bed
const CHEW_TIME = 1.2;         // s of chewing
const NEW_BALL_AFTER = 0.7;    // s after the chewing -> the next ball pops in
const FULL_WAIT = 1.3;         // s of "full!" before the truck drives away
const TURN_TIME = 0.6;         // s to turn the truck
const WALK_ZONE = 0.08;        // body center within 8% of the screen width of the ball = a push
const DROP_MAX = 0.8;          // s: a dropped ball counts as eaten at the latest after this
const TIP_MAX = 0.78;          // rad: how far the bed tips when full
const TIP_SPEED = 1.1;         // rad / s
const POUR_TIME = 2.4;         // s for the balls to roll out before they pop
const POP_GAP = 0.22;          // s between two popping balls
const POUR_PULL = 3;           // model units / s^2: pull of the poured balls toward the camera side
const BED_G = 16;              // gravity in world units / s^2 (lower than real: soft bounces)

const HINT = {
  icon: '🚚',
  middle: true,
  textKey: 'hint',       // web/lang/<code>.js games['hungry-truck'].hint
};

let K = null;
const g = {
  truck: null,          // { root, turn, body, bed, wheels, eyes, blink, mouth, smile }
  side: 1,              // where the truck parks: 1 = right, -1 = left
  ball: null,           // { root, color, x, t, state: 'wait'|'roll'|'jump', wiggle, jump }
  load: [],             // balls in the bed: { root, body, color, floor }
  dump: null,           // { stage: 'open'|'tip'|'pour'|'pop'|'lower', t }
  drop: null,           // a ball falling into the bed: { item, t }
  capacity: 3,          // option htLoad
  phase: 'hungry',      // hungry | eat | full | dump | drive
  phaseT: 0,
  chewT: -1,
  hop: -1,
  mouth: 0.3,
  truckX: 0,
  truckV: 0,
  turnFrom: 0,
  turnTo: 0,
  turnT: -1,
  driveStage: '',
  nextBallAt: 0,
  lastPrompt: 0,
  promptN: 0,
  hintUntil: 0,
  L: null,
};

// Truck turn angles (rotation.y of the model, which faces +X).
const LOOK = 0.64;                                   // how much the face turns toward the child
const parkAngle = (side) => (side > 0 ? -Math.PI + LOOK : -LOOK);   // face the middle of the screen, a bit toward the child
const driveAngle = (dir) => (dir > 0 ? 0 : -Math.PI);

// ---------------------------------------------------------------- layout
function layout() {
  const B = K.view.bounds;
  const H = B.height, W = B.width;
  const truckS = Math.min(0.3 * W, 0.5 * H) / 1.25;     // the model is ~1.25 long
  const floorY = B.bottom + 0.13 * H;
  const ballR = Math.min(0.075 * H, 0.055 * W);
  return {
    B, truckS, floorY, ballR,
    parkX: W / 2 - 0.19 * W,                              // truck center, x > 0 (times g.side)
    ballY: floorY + ballR,
    vmax: 0.3 * W,
    rollV: 0.32 * W,
  };
}

// ---------------------------------------------------------------- the truck
const rbox = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2));
const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, ...extra });

// A dump truck about 1.25 long, facing +X, sitting on y = 0.
function makeTruck() {
  const body = new THREE.Group();
  const cabPaint = toyPaint(0xff9800);
  const bedPaint = toyPaint(0x1e88e5);
  const dark = std(0x2e3640, { roughness: 0.6 });
  const white = std(0xffffff, { roughness: 0.3 });
  const black = std(0x15181c, { roughness: 0.25 });
  const glass = toyPaint(0xbfe6ff, { roughness: 0.1, clearcoat: 1 });

  const chassis = new THREE.Mesh(rbox(1.18, 0.12, 0.5, 0.05), dark);
  chassis.position.set(0, 0.2, 0);
  body.add(chassis);

  // Cab with a big friendly face on the front (+X).
  const cab = new THREE.Mesh(rbox(0.36, 0.46, 0.52, 0.1), cabPaint);
  cab.position.set(0.41, 0.49, 0);
  body.add(cab);
  for (const s of [-1, 1]) {
    const win = new THREE.Mesh(rbox(0.16, 0.14, 0.01, 0.03), glass);
    win.position.set(0.4, 0.58, s * 0.262);
    body.add(win);
  }
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.592, 0.6, s * 0.11);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.07, 20, 14), white);
    ball.scale.set(0.45, 1, 1);
    eye.add(ball);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.036, 16, 12), black);
    pupil.position.set(0.022, -0.012, 0);
    eye.add(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 6), white);
    shine.position.set(0.055, 0.004, 0.012);
    eye.add(shine);
    body.add(eye);
    eyes.push(eye);
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.08, 0.016, 8, 22, Math.PI), black);
  smile.rotation.set(0, Math.PI / 2, Math.PI);
  smile.position.set(0.594, 0.42, 0);
  body.add(smile);
  const mouth = new THREE.Group();
  mouth.position.set(0.594, 0.4, 0);
  mouth.rotation.y = Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.CircleGeometry(0.1, 28), std(0x5a1222, { roughness: 0.6 }));
  mouth.add(inner);
  const tongue = new THREE.Mesh(new THREE.CircleGeometry(0.058, 20), std(0xff7d93, { roughness: 0.5 }));
  tongue.position.set(0, -0.042, 0.002);
  tongue.scale.set(1, 0.6, 1);
  mouth.add(tongue);
  body.add(mouth);
  const lamp = std(0xfff6c0, { emissive: 0xfff3a0, emissiveIntensity: 0.6 });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.04, 14, 10), lamp);
    hl.position.set(0.585, 0.33, s * 0.19);
    body.add(hl);
  }
  const bumper = new THREE.Mesh(rbox(0.05, 0.07, 0.5, 0.03), std(0xe8edf2, { roughness: 0.3, metalness: 0.2 }));
  bumper.position.set(0.6, 0.2, 0);
  body.add(bumper);

  // The open bed (the balls go in here). Its origin is the bed floor center.
  // It sits on a tip pivot at its rear bottom edge; the rear end is a tailgate.
  const tip = new THREE.Group();
  tip.position.set(BED_X - BED_L / 2, BED_Y, 0);
  const bed = new THREE.Group();
  bed.position.set(BED_L / 2, 0, 0);
  tip.add(bed);
  const bl = BED_L, bw = BED_W, bh = BED_H, t = BED_T;
  const floor = new THREE.Mesh(rbox(bl, t, bw, 0.02), bedPaint);
  floor.position.y = t / 2;
  bed.add(floor);
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(rbox(bl, bh, t, 0.02), bedPaint);
    side.position.set(0, bh / 2, s * (bw / 2 - t / 2));
    bed.add(side);
  }
  const front = new THREE.Mesh(rbox(t, bh, bw, 0.02), bedPaint);
  front.position.set(bl / 2 - t / 2, bh / 2, 0);
  bed.add(front);
  const tailgate = new THREE.Group();          // hinge at the top of the rear end
  tailgate.position.set(-bl / 2, bh, 0);
  const gate = new THREE.Mesh(rbox(t, bh, bw, 0.02), bedPaint);
  gate.position.set(t / 2, -bh / 2, 0);
  tailgate.add(gate);
  bed.add(tailgate);
  const rim = std(0xffd54f, { roughness: 0.4 });
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(rbox(bl + 0.02, 0.03, 0.06, 0.015), rim);
    r.position.set(0, bh, s * (bw / 2 - t / 2));
    bed.add(r);
  }
  body.add(tip);

  // Wheels: tire (torus) + hub. Turn around local z.
  const tire = std(0x22252a, { roughness: 0.8 });
  const tireGeo = new THREE.TorusGeometry(0.085, 0.045, 12, 26);
  const hubGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.09, 18).rotateX(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.11, 0.018, 0.095);
  const wheels = [];
  for (const x of [0.38, -0.36]) {
    for (const z of [0.25, -0.25]) {
      const w = new THREE.Group();
      w.add(new THREE.Mesh(tireGeo, tire));
      w.add(new THREE.Mesh(hubGeo, white));
      w.add(new THREE.Mesh(spokeGeo, cabPaint));
      w.position.set(x, 0.13, z);
      body.add(w);
      wheels.push(w);
    }
  }
  return { body, tip, bed, tailgate, wheels, eyes, mouth, smile };
}

// Bed size and place in the truck model (the bed origin is its floor center).
const BED_L = 0.74, BED_W = 0.52, BED_H = 0.3, BED_T = 0.05;
const BED_X = -0.2, BED_Y = 0.27;

// Slots in the bed (bed-local), where the balls drop in, in this order.
const SLOTS = [[0.17, -0.1], [-0.17, 0.1], [0.17, 0.1], [-0.17, -0.1], [0, 0]];
const BED_BALL_R = 0.1;   // ball radius in the bed (truck model units)

function buildTruck() {
  const L = g.L;
  removeTruck();
  const m = makeTruck();
  const turn = new THREE.Group();
  turn.rotation.y = parkAngle(g.side);
  turn.add(m.body);
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.36;                 // see into the bed
  tilt.add(turn);
  const root = new THREE.Group();
  root.add(tilt);
  root.scale.setScalar(L.truckS);
  root.position.set(g.truckX, L.floorY, -1.2);
  K.scene.add(root);
  g.truck = { root, turn, ...m, blink: createBlink(), ...buildBedWorld(L) };
}

// Physics in the frame of the truck model (m.body: model units, +X = front).
// The bed balls are children of m.body, so they move with the truck.
function buildBedWorld(L) {
  const world = createWorld({ gravity: BED_G / L.truckS });
  const ballMat = new CANNON.Material('ball');
  const truckMat = new CANNON.Material('truck');
  const groundMat = new CANNON.Material('ground');
  contact(world, ballMat, truckMat, { friction: 0.3, restitution: 0.35 });
  contact(world, ballMat, ballMat, { friction: 0.3, restitution: 0.3 });
  contact(world, ballMat, groundMat, { friction: 0.5, restitution: 0.45 });

  // The road under the truck, and an invisible yard: the poured balls stay near
  // (the rear of the parked truck is at the screen edge).
  addFloor(world, 0, groundMat);
  addBox(world, -1.1, 0.5, 0, 0.1, 0.5, 1.2, groundMat);
  addBox(world, 0.35, 0.5, 0, 0.1, 0.5, 1.2, groundMat);
  for (const s of [-1, 1]) addBox(world, -0.4, 0.5, s * 0.85, 0.8, 0.5, 0.1, groundMat);
  // Chassis and cab (static).
  addBox(world, 0, 0.2, 0, 0.59, 0.06, 0.25, truckMat);
  addBox(world, 0.41, 0.49, 0, 0.18, 0.23, 0.26, truckMat);

  // The bed: kinematic (moved by our code, pushes the balls). Its walls are
  // higher than the drawn ones (invisible), so no ball falls out by itself.
  const wallH = 0.65;
  const bed = new CANNON.Body({ type: CANNON.Body.KINEMATIC, material: truckMat });
  bed.allowSleep = false;
  bed.addShape(new CANNON.Box(new CANNON.Vec3(BED_L / 2, BED_T / 2, BED_W / 2)), new CANNON.Vec3(0, BED_T / 2, 0));
  for (const s of [-1, 1]) {
    bed.addShape(new CANNON.Box(new CANNON.Vec3(BED_L / 2, wallH / 2, BED_T / 2)), new CANNON.Vec3(0, wallH / 2, s * (BED_W / 2 - BED_T / 2)));
  }
  bed.addShape(new CANNON.Box(new CANNON.Vec3(BED_T / 2, wallH / 2, BED_W / 2)), new CANNON.Vec3(BED_L / 2 - BED_T / 2, wallH / 2, 0));
  const gateShape = new CANNON.Box(new CANNON.Vec3(BED_T / 2, wallH / 2, BED_W / 2));
  const gateOffset = new CANNON.Vec3(-BED_L / 2 + BED_T / 2, wallH / 2, 0);
  bed.addShape(gateShape, gateOffset);
  bed.position.set(BED_X, BED_Y, 0);
  world.addBody(bed);

  // Tipping: turn the bed around its rear bottom edge with angular speed tipW.
  // The velocities are set before every physics step, so the bed pushes the balls.
  const pivotX = BED_X - BED_L / 2;
  world.addEventListener('preStep', () => {
    const tr = g.truck;
    if (!tr || tr.world !== world) return;
    // Poured balls on the road roll gently around the rear corner to the camera
    // side of the truck (model -Z when parked right, +Z when parked left), so the
    // child sees them: a soft pull (preStep force), no scripted path.
    if (g.dump) {
      const cam = -g.side;
      for (const it of g.load) {
        const p = it.body.position;
        if (p.y > 0.2) continue;
        if (p.z * cam < 0.5) it.body.force.z += it.body.mass * POUR_PULL * cam;
        if (p.z * cam > 0.35) it.body.force.x += it.body.mass * POUR_PULL * 0.8;
      }
    }
    const a = tipAngle(bed);
    let w = tr.tipW;
    if ((w > 0 && a >= TIP_MAX) || (w < 0 && a <= 0)) w = 0;
    if (w === 0 && tr.tipW < 0) {
      // Down again: put the bed back exactly in its place.
      bed.quaternion.set(0, 0, 0, 1);
      bed.position.set(BED_X, BED_Y, 0);
      tr.tipW = 0;
    }
    const r = BED_L / 2;
    bed.angularVelocity.set(0, 0, w);
    bed.velocity.set(-w * r * Math.sin(a), w * r * Math.cos(a), 0);
    if (w === 0 && tr.tipW > 0) {
      bed.position.set(pivotX + r * Math.cos(a), BED_Y + r * Math.sin(a), 0);
    }
  });
  return { world, ballMat, bedBody: bed, gateShape, gateOffset, tipW: 0, gateOpen: false };
}

const tipAngle = (body) => 2 * Math.atan2(body.quaternion.z, body.quaternion.w);

function removeTruck() {
  if (!g.truck) return;
  clearWorld(g.truck.world);
  K.scene.remove(g.truck.root);
  disposeTree(g.truck.root);
  g.truck = null;
  g.load = [];                            // the bed balls were children of the truck
  g.dump = null;
}

// A ball in the truck frame: a dynamic sphere + its mesh (a child of the truck body).
function addBedBall(color, pos, vel) {
  const tr = g.truck;
  const toy = makeBall(color.hex);
  toy.ball.position.y = 0;
  const root = toy.body;
  root.scale.setScalar(BED_BALL_R / toy.radius);
  tr.body.add(root);
  const body = new CANNON.Body({
    mass: 1,
    shape: new CANNON.Sphere(BED_BALL_R),
    material: tr.ballMat,
    linearDamping: 0.25,
    angularDamping: 0.35,
    position: new CANNON.Vec3(pos.x, pos.y, pos.z),
  });
  if (vel) body.velocity.set(vel.x, vel.y, vel.z);
  tr.world.addBody(body);
  const item = { root, body, color, floor: false, touched: false };
  body.addEventListener('collide', (e) => {
    item.touched = true;
    // First touch of the road after the pour: a soft bounce sound.
    if (!item.floor && g.dump && e.body.material?.name === 'ground' && e.body.mass === 0 && body.position.y < 0.2) {
      item.floor = true;
      K.sound.boing(0.25);
    }
  });
  syncObject(body, root);
  return item;
}

function removeBedBall(item) {
  if (g.truck) {
    g.truck.world.removeBody(item.body);
    g.truck.body.remove(item.root);
  }
  disposeTree(item.root);
}

const tmpV = new THREE.Vector3();
// World position of a point above bed slot i (where a jumping ball goes).
function bedSlotWorld(i, above = 0.2) {
  const [x, z] = SLOTS[i % SLOTS.length];
  g.truck.root.updateMatrixWorld(true);
  return g.truck.bed.localToWorld(tmpV.set(x, BED_H + BED_BALL_R + above, z)).clone();
}

function turnTo(angle) {
  g.turnFrom = g.truck.turn.rotation.y;
  g.turnTo = angle;
  g.turnT = 0;
}

function updateTruck(dt) {
  const tr = g.truck;
  if (!tr) return;
  const coming = (g.ball && (g.ball.state === 'roll' || g.ball.state === 'jump')) || !!g.drop;
  let want = g.phase === 'hungry' ? 0.3 + 0.1 * Math.sin(K.elapsed * 2) : 0;
  if (coming) want = 1;
  if (g.chewT >= 0) {
    g.chewT += dt;
    want = 0.15 + 0.45 * Math.abs(Math.sin(g.chewT * Math.PI * 2.3));
    if (g.chewT > CHEW_TIME) g.chewT = -1;
  }
  if (g.phase === 'full' || g.phase === 'dump' || g.phase === 'drive') want = 0;
  g.mouth += (want - g.mouth) * Math.min(1, dt * 12);
  const open = g.mouth > 0.06;
  tr.mouth.visible = open;
  tr.mouth.scale.set(1, Math.max(0.05, g.mouth) * 0.8, 1);
  tr.smile.visible = !open;

  let sq = g.chewT >= 0 ? 0.05 * Math.sin(g.chewT * Math.PI * 4.6) : 0;
  let lift = 0;
  if (g.hop >= 0) {
    g.hop += dt;
    const k = Math.min(g.hop / 0.7, 1);
    lift = Math.sin(k * Math.PI) * 0.12;
    sq = k < 0.15 ? 0.1 : k > 0.85 ? 0.08 : -0.06;
    if (g.hop > 0.7) g.hop = -1;
  }
  squash(tr.body, sq);
  tr.body.position.y = lift + (Math.abs(g.truckV) > 0.05 ? Math.abs(Math.sin(K.elapsed * 10)) * 0.012 : 0);
  tr.blink(tr.eyes, dt);

  // Physics of the bed and its balls, then show the result.
  stepWorld(tr.world, dt);
  tr.tip.rotation.z = tipAngle(tr.bedBody);
  const gateWant = tr.gateOpen ? -1.3 : 0;
  tr.tailgate.rotation.z += (gateWant - tr.tailgate.rotation.z) * Math.min(1, dt * 7);
  for (const it of g.load) syncObject(it.body, it.root);

  if (g.turnT >= 0) {
    g.turnT += dt;
    const k = ease.inOutSine(Math.min(g.turnT / TURN_TIME, 1));
    tr.turn.rotation.y = g.turnFrom + (g.turnTo - g.turnFrom) * k;
    if (g.turnT >= TURN_TIME) g.turnT = -1;
  }
  g.truckX += g.truckV * dt;
  tr.root.position.x = g.truckX;
  for (const w of tr.wheels) w.rotation.z -= (g.truckV / (0.13 * g.L.truckS)) * dt * Math.sign(Math.cos(tr.turn.rotation.y) || 1);
}

// Full: open the tailgate, tip the bed, the balls roll out and pop. Then drive.
function updateDump(dt) {
  const tr = g.truck;
  if (g.phase === 'full' && g.phaseT > FULL_WAIT) {
    g.phase = 'dump';
    g.phaseT = 0;
    g.dump = { stage: 'open', t: 0, popAt: 0 };
    tr.gateOpen = true;
    tr.bedBody.removeShape(tr.gateShape);
    for (const it of g.load) it.body.wakeUp();
    K.sound.blip();
  }
  if (g.phase !== 'dump' || !g.dump) return;
  const d = g.dump;
  d.t += dt;
  if (d.stage === 'open' && d.t > 0.35) {
    d.stage = 'tip';
    d.t = 0;
    tr.tipW = TIP_SPEED;
    K.sound.engine();
  } else if (d.stage === 'tip' && tipAngle(tr.bedBody) >= TIP_MAX - 0.01) {
    d.stage = 'pour';
    d.t = 0;
  } else if (d.stage === 'pour' && d.t > POUR_TIME) {
    d.stage = 'pop';
    d.t = 0;
    tr.tipW = -TIP_SPEED;
  } else if (d.stage === 'pop') {
    // Every ball pops into sparkles of its color, one after the other.
    if (g.load.length && d.t >= d.popAt) {
      d.popAt = d.t + POP_GAP;
      const it = g.load.shift();
      tr.root.updateMatrixWorld(true);
      const at = it.root.getWorldPosition(new THREE.Vector3()).setZ(0.5);
      K.fx.burst(at, { n: 26, hex: it.color.hex, power: 0.7 });
      K.sound.pop();
      removeBedBall(it);
    }
    if (!g.load.length && tr.tipW === 0) {
      d.stage = 'lower';
      d.t = 0;
      tr.gateOpen = false;
      tr.bedBody.addShape(tr.gateShape, tr.gateOffset);
    }
  } else if (d.stage === 'lower' && d.t > 0.35) {
    g.dump = null;
    g.phase = 'drive';
    g.phaseT = 0;
    g.driveStage = 'turnOut';
    turnTo(driveAngle(g.side));
    K.sound.engine();
  }
}

// Drive out at the parking side, come back empty at the other side.
function updateDrive(dt) {
  const L = g.L;
  if (g.phase !== 'drive') return;
  const off = L.B.right + 0.75 * L.truckS;
  const accel = (want) => { g.truckV += Math.sign(want - g.truckV) * Math.min(Math.abs(want - g.truckV), L.vmax * 1.6 * dt); };
  if (g.driveStage === 'turnOut') {
    if (g.turnT < 0) g.driveStage = 'out';
  } else if (g.driveStage === 'out') {
    accel(g.side * L.vmax);
    if (Math.abs(g.truckX) > off) {
      // Off the screen: empty the bed, come back from the other edge.
      g.side = -g.side;
      g.truckX = g.side * off;               // enter at the edge of the new parking side
      g.truckV = 0;
      buildTruck();
      g.truck.turn.rotation.y = driveAngle(-g.side);
      g.driveStage = 'in';
    }
  } else if (g.driveStage === 'in') {
    const target = g.side * L.parkX;
    const dist = (target - g.truckX) * -g.side;    // > 0 while still outside the parking spot
    const want = -g.side * Math.min(L.vmax, Math.max(0, dist) * 1.6 + 0.05 * L.vmax);
    accel(want);
    if (dist <= 0.02) {
      g.truckX = target;
      g.truckV = 0;
      g.driveStage = 'turnIn';
      turnTo(parkAngle(g.side));
    }
  } else if (g.driveStage === 'turnIn') {
    if (g.turnT < 0) {
      g.phase = 'hungry';
      g.phaseT = 0;
      g.driveStage = '';
      g.lastPrompt = K.elapsed;
      g.nextBallAt = K.elapsed + 0.3;
      K.sound.horn(0.35);
      K.voice.say(['hungry']);
    }
  }
}

// ---------------------------------------------------------------- the ball
function newBall() {
  const L = g.L;
  removeBall();
  const color = pick(COLORS.filter((c) => c.key !== g.lastColor));
  g.lastColor = color.key;
  const toy = makeBall(color.hex);
  toy.ball.position.y = 0;
  const root = toy.body;
  const k = L.ballR / toy.radius;
  root.scale.setScalar(0.001);
  // On the half away from the truck, not where the child stands now.
  const W = L.B.width;
  const lo = -g.side * 0.38 * W, hi = -g.side * 0.04 * W;
  const [a, b] = lo < hi ? [lo, hi] : [hi, lo];
  let x = rand(a, b);
  const c = K.body.center;
  if (c) {
    const cx = K.view.toWorld(c.x, c.y, 0).x;
    for (let i = 0; i < 8 && Math.abs(x - cx) < 0.22 * W; i++) x = rand(a, b);
  }
  root.position.set(x, L.ballY, 0.5);
  K.scene.add(root);
  g.ball = { root, color, x, k, t: 0, state: 'wait', wiggle: -1, spin: 0 };
  K.sound.pop();
}

function removeBall() {
  if (!g.ball) return;
  K.scene.remove(g.ball.root);
  disposeTree(g.ball.root);
  g.ball = null;
}

function ballZone() {
  const p = K.view.toScreen(g.ball.root.position);
  const rPx = g.L.ballR * K.view.pxPerUnit();
  return { x: p.x, y: p.y, r: Math.max(rPx * 2, window.innerHeight * 0.14) };
}

function kick(kit) {
  const b = g.ball;
  b.state = 'roll';
  b.t = 0;
  g.phase = 'eat';
  g.phaseT = 0;
  g.lastPrompt = kit.elapsed;
  kit.sound.boing(0.7);
  kit.voice.say(kit.voice.phrase('thingColor', { thing: 'ball', color: b.color.key }));
}

// End of the jump: the ball becomes a physics ball above the bed and drops in.
function dropIn() {
  const b = g.ball;
  const tr = g.truck;
  tr.root.updateMatrixWorld(true);
  const local = tr.body.worldToLocal(b.root.position.clone());
  const item = addBedBall(b.color, local, { x: rand(-0.3, 0.3), y: -1.2, z: rand(-0.25, 0.25) });
  g.load.push(item);
  removeBall();
  g.drop = { item, t: 0 };
}

// The ball touched the bed (or another ball): yum.
function land(kit) {
  const it = g.drop.item;
  g.drop = null;
  g.truck.root.updateMatrixWorld(true);
  const at = it.root.getWorldPosition(new THREE.Vector3());
  g.chewT = 0;
  kit.sound.munch();
  kit.fx.burst(at, { n: 36, hex: it.color.hex, power: 0.8 });
  kit.reward.star();
  kit.delay(() => kit.voice.say(['yum']), 900);
  g.nextBallAt = kit.elapsed + CHEW_TIME + NEW_BALL_AFTER;
}

function updateBall(dt, kit) {
  const b = g.ball;
  if (!b) return;
  const L = g.L;
  b.t += dt;
  if (b.state === 'wait') {
    let s = popIn(b.t);
    let rz = 0;
    if (b.wiggle >= 0) {
      b.wiggle += dt;
      rz = Math.sin(b.wiggle * 18) * 0.35 * (1 - b.wiggle / 0.8);
      s *= 1 + 0.12 * Math.sin(Math.min(b.wiggle / 0.8, 1) * Math.PI);
      if (b.wiggle > 0.8) b.wiggle = -1;
    }
    const bounce = Math.abs(Math.sin(b.t * 2.4)) * L.ballR * 0.18;
    b.root.position.set(b.x, L.ballY + bounce, 0.5);
    b.root.rotation.z = rz;
    b.root.scale.setScalar(b.k * s);
  } else if (b.state === 'roll') {
    // Roll to the side of the truck.
    const stopX = g.truckX - g.side * 0.62 * L.truckS;
    const dir = Math.sign(stopX - b.x) || g.side;
    b.x += dir * L.rollV * dt;
    b.root.rotation.z -= (dir * L.rollV * dt) / L.ballR;
    b.root.position.set(b.x, L.ballY + Math.abs(Math.sin(b.t * 7)) * L.ballR * 0.25, 0.5);
    if ((stopX - b.x) * dir <= 0) {
      b.state = 'jump';
      b.jump = { from: b.root.position.clone(), t: 0, slot: g.load.length };
    }
  } else if (b.state === 'jump') {
    b.jump.t += dt;
    const k = Math.min(b.jump.t / JUMP_TIME, 1);
    const to = bedSlotWorld(b.jump.slot);   // above the bed: physics does the last bit
    const p = b.jump.from.clone().lerp(to, ease.inOutSine(k));
    p.y += Math.sin(k * Math.PI) * L.B.height * 0.16;
    b.root.position.copy(p);
    b.root.rotation.z -= dt * 8 * g.side;
    const kBed = (BED_BALL_R * L.truckS) / (L.ballR / b.k);   // the ball shrinks to fit the bed
    b.root.scale.setScalar(b.k + (kBed - b.k) * ease.inOutSine(k));
    if (k >= 1) dropIn();
  }
}

function updateDrop(dt, kit) {
  if (!g.drop) return;
  g.drop.t += dt;
  if (g.drop.item.touched || g.drop.t > DROP_MAX) land(kit);
}

function walkedInto(c) {
  if (!c || !g.ball) return false;
  const bx = K.view.toScreen(g.ball.root.position).x;
  return Math.abs(c.x - bx) < WALK_ZONE * window.innerWidth;
}

// ---------------------------------------------------------------- scene
function buildScene() {
  g.L = layout();
  g.truckX = g.side * g.L.parkX;
  g.truckV = 0;
  buildTruck();
  K.fx.defaults = { size: g.L.ballR * 5, floor: g.L.floorY };
}

function destroyScene() {
  removeBall();
  removeTruck();
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'hungry-truck',
  title: 'Hungry Truck',        // translations: web/lang/<code>.js games['hungry-truck'].title
  icon: '🚚',
  art: new URL('./card.svg', import.meta.url).href,
  cardColor: '#e8f3ff',
  setup: 'mirror',
  ageMin: 2,
  voiceClips: [
    'ball', 'red', 'blue', 'yellow', 'green', 'where', 'hungry', 'yum', 'full', // texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['hungry-truck'].opt.<key> (choices: <key>_<value>)
    { key: 'htLoad', type: 'select', icon: '🏐', default: 3, choices: [{ value: 3 }, { value: 5 }] },
    { key: 'htWalk', type: 'checkbox', icon: '🚶', default: true },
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
      side: 1, load: [], dump: null, drop: null, phase: 'hungry', phaseT: 0, chewT: -1, hop: -1, mouth: 0.3, turnT: -1, driveStage: '',
      nextBallAt: 1.0, lastPrompt: 0, promptN: 0, hintUntil: 10, lastColor: null,
    });
    g.capacity = Number(kit.settings.htLoad) || 3;
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
    kit.delay(() => { if (g.phase === 'hungry') kit.voice.say(['hungry']); }, 1200);
  },

  update(dt, kit) {
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }
    g.phaseT += dt;

    if (g.phase === 'hungry' && !g.ball && g.nextBallAt && kit.elapsed >= g.nextBallAt) {
      g.nextBallAt = 0;
      newBall();
    }

    // Push the ball: hand, foot, motion or tap on it, or walk into it.
    const b = g.ball;
    if (g.phase === 'hungry' && b && b.state === 'wait' && b.t > READY_AFTER) {
      const z = ballZone();
      const touch = kit.input.hitCircle(z.x, z.y, z.r);
      if (touch || (kit.settings.htWalk && walkedInto(kit.body.center))) kick(kit);
    }

    // After the chewing: full, or wait for the next ball.
    if (g.phase === 'eat' && !g.ball && !g.drop && g.chewT < 0) {
      if (g.load.length >= g.capacity) {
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

    // Invite the child: the ball wiggles, the voice asks for it, or the truck says it is hungry.
    if (g.phase === 'hungry' && g.ball && kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
      g.lastPrompt = kit.elapsed;
      g.promptN++;
      g.ball.wiggle = 0;
      kit.sound.blip();
      if (g.promptN % 2) kit.voice.say(kit.voice.phrase('askWhere', { thing: 'ball' }));
      else { g.hop = 0; kit.voice.say(['hungry']); }
    }

    updateBall(dt, kit);
    updateDrop(dt, kit);
    updateDump(dt);
    updateDrive(dt);
    updateTruck(dt);
  },

  onTouch(touch, kit) {
    if (!Number.isFinite(touch.x)) return;
    kit.fx.burst(kit.view.toWorld(touch.x, touch.y, 0.5), { n: 8, power: 0.35 });
    kit.sound.blip();
  },

  resize(kit) {
    kit.view.update();
    const loaded = g.load.length;
    destroyScene();
    buildScene();
    // Put the loaded balls back into the new bed (after a dump: an empty bed).
    const keep = g.phase === 'full' || g.phase === 'dump' ? 0 : loaded;
    for (let i = 0; i < keep; i++) {
      const [x, z] = SLOTS[i % SLOTS.length];
      g.load.push(addBedBall(pick(COLORS), { x: BED_X + x, y: BED_Y + 0.25 + 0.22 * Math.floor(i / SLOTS.length), z }));
    }
    g.drop = null;
    if (g.phase !== 'hungry') { g.phase = 'hungry'; g.driveStage = ''; g.chewT = -1; }
    g.nextBallAt = kit.elapsed + 0.5;
  },

  canEnd: () => g.phase === 'hungry',
  celebrateAt: () => (g.truck ? bedSlotWorld(0).setZ(1) : new THREE.Vector3(0, 0, 1)),

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
