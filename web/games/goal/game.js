// Goal!: a football game for the TV.
//
// TV + camera game. The child sees himself like in a mirror. Two goals stand at
// the left and right edges, each with a friendly robot goalkeeper (blue and
// red). A football pops in at the child's feet.
//
// Kick round: the child kicks the ball. The ball flies to the side his foot
// moved to (foot speed and direction from body tracking), into that goal. The
// keeper dives, but always a little too late: goal! The net shakes, confetti,
// "goal!", a star. After 13 s without a kick, the ball shows a kick by itself
// (a demo: same goal, no star), so the child sees what to do.
//
// Keeper round (after 3 goals, option glKeeper): "goalkeeper!". A goal frame
// grows around the child. One robot walks to the front and kicks the ball
// slowly toward him: "catch!". A hand, foot or body touch on the ball = caught,
// a star. A ball he does not catch rolls softly into the net (no star, nothing
// bad). After 3 shots the robot walks back and the kick round starts again.
//
// Ready-made parts: the ball, nets and posts move with the cannon-es physics
// engine (web/vendor/cannon-es, MIT, through kit/physics.js); the keepers are the RobotExpressive
// glTF model with its own animations (web/models/robot, CC0). Both are local
// files: nothing is loaded from the internet by this game.
//
// Detection: a foot or hand point in the ball zone that moves fast, or motion
// in the ball zone, or a parent tap on the ball. No fail state.
// Languages: no text here; see web/lang/<code>.js games['goal'] and words.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { CANNON, createWorld, floaty, contact, addFloor, addBox, aimVelocity, stepWorld, clearWorld } from '../../kit/physics.js';
import { makeShadow, toyPaint, disposeTree } from '../../kit/toys.js';
import { popIn, ease } from '../../kit/anim.js';

const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const READY_AFTER = 1.0;       // s after a ball pops in before it can be kicked
const PROMPT_AFTER = 9;        // s without a kick -> the ball wiggles, the voice invites
const DEMO_AFTER = 13;         // s without a kick -> the ball shows a kick by itself (option glDemo)
const MAX_DEMOS = 3;           // demos in a row without a real kick, then only prompts
const KICK_SPEED = 2.2;        // a foot/hand faster than 2.2 shoulder widths per second = a kick
const GOALS_PER_ROUND = 3;     // goals before the roles switch
const SHOTS_PER_ROUND = 3;     // robot shots in the keeper round
const SCORED_WAIT = 2.4;       // s of "goal!" before the next ball
const SHOT_FLIGHT = 1.9;       // s for a robot shot to reach the child (slow, toddler speed)
const GRAVITY = 14;            // world units / s^2 (slower than real: floaty, easy to follow)
const SHOT_GRAVITY = 3;        // the robot's shot floats (slow and low, easy to catch)

const HINT = {
  icon: '⚽',
  middle: true,
  textKey: 'hint',             // web/lang/<code>.js games['goal'].hint
};

const ROBOT_COLORS = [0x2f7de1, 0xe5483f];   // left keeper blue, right keeper red

let K = null;
const g = {
  root: null,          // static scene (pitch, goals)
  world: null,         // CANNON.World
  mats: null,          // physics materials
  goals: [],           // [{ side, group, net: {back, sides, roof}, center, yaw, normal, shake, bodies }]
  robots: [],          // [{ side, root, lean, model, mixer, actions, cur, after, faces, mats, ... }]
  ball: null,          // { root, mesh, shadow, body, k, pop, wiggle }
  keeperGoal: null,    // the goal frame around the child in the keeper round { group, body, x, pop }
  round: 'kick',       // kick | keeper
  phase: 'loading',    // loading | ready | flight | scored | toKeeper | shoot | incoming | caught | missed | toKick
  phaseT: 0,
  readyAt: 0,
  prompted: false,
  demos: 0,
  demo: false,
  goalsInRound: 0,
  shotsInRound: 0,
  shooter: 0,          // index of the robot that shoots in the keeper round
  target: null,        // goal index the ball flies to
  kickDir: 0,
  lastDir: 1,
  scoredGoal: -1,
  hintUntil: 0,
  L: null,
};

// ---------------------------------------------------------------- layout
function layout() {
  const B = K.view.bounds;
  const H = B.height, W = B.width;
  const floorY = B.bottom + 0.1 * H;
  const ballR = Math.min(0.055 * H, 0.04 * W);
  const goalW = Math.min(0.5 * H, 0.3 * W);       // mouth width (along the goal line)
  const goalH = 0.34 * H;
  const goalD = 0.32 * goalW;                     // depth of the net
  const goalX = W / 2 - 0.15 * W;                 // goal mouth center, x > 0 (times side)
  const goalYaw = 0.95;                           // the mouth looks to the middle and a bit to the child
  const robotH = 0.3 * H;
  return {
    B, H, W, floorY, ballR, goalW, goalH, goalD, goalX, goalYaw, robotH,
    ballZ: 0.5,
    frontZ: 1.2,                                   // where the shooter robot stands in the keeper round
  };
}

// ---------------------------------------------------------------- the ball
let ballTex = null;
function footballTexture() {
  if (ballTex) return ballTex;
  // Equirectangular map: white leather with 12 dark patches at the icosahedron corners.
  const c = document.createElement('canvas');
  c.width = 512; c.height = 256;
  const x = c.getContext('2d');
  x.fillStyle = '#ffffff';
  x.fillRect(0, 0, 512, 256);
  const t = (1 + Math.sqrt(5)) / 2;
  const verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]];
  x.fillStyle = '#1d2b3a';
  for (const [vx, vy, vz] of verts) {
    const len = Math.hypot(vx, vy, vz);
    const lat = Math.asin(vy / len);
    const lon = Math.atan2(vz, vx);
    const cx = ((lon / (2 * Math.PI)) + 0.5) * 512;
    const cy = (0.5 - lat / Math.PI) * 256;
    const ry = 22, rx = Math.min(ry / Math.max(Math.cos(lat), 0.2), 200);
    for (const dx of [-512, 0, 512]) {
      x.beginPath();
      // A rounded pentagon
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 2 + (i * 2 * Math.PI) / 5;
        const px = cx + dx + Math.cos(a) * rx, py = cy + Math.sin(a) * ry;
        if (i === 0) x.moveTo(px, py); else x.lineTo(px, py);
      }
      x.closePath();
      x.fill();
    }
  }
  ballTex = new THREE.CanvasTexture(c);
  ballTex.colorSpace = THREE.SRGBColorSpace;
  return ballTex;
}

function makeFootball(r) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(r, 40, 24),
    toyPaint(0xffffff, { map: footballTexture(), roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 }),
  );
  return mesh;
}

function newBall(x, y, z) {
  const L = g.L;
  removeBall();
  const root = new THREE.Group();
  const mesh = makeFootball(L.ballR);
  root.add(mesh);
  root.position.set(x, y, z);
  root.scale.setScalar(0.001);
  K.scene.add(root);
  const shadow = makeShadow(L.ballR * 1.1);
  shadow.position.set(x, L.floorY + 0.01, z);
  K.scene.add(shadow);
  const body = new CANNON.Body({
    mass: 1,
    type: CANNON.Body.KINEMATIC,          // held in place until the kick
    shape: new CANNON.Sphere(L.ballR),
    material: g.mats.ball,
    linearDamping: 0.12,
    angularDamping: 0.25,
    position: new CANNON.Vec3(x, y, z),
  });
  g.world.addBody(body);
  g.ball = { root, mesh, shadow, body, pop: 0, wiggle: -1 };
  K.sound.pop();
}

function removeBall() {
  const b = g.ball;
  if (!b) return;
  floaty(g.world, b.body, null);
  g.world.removeBody(b.body);
  K.scene.remove(b.root);
  K.scene.remove(b.shadow);
  b.mesh.geometry.dispose();
  b.mesh.material.dispose();             // the shared ball texture stays
  b.shadow.geometry.dispose();
  b.shadow.material.dispose();
  g.ball = null;
}

function launch(vel, gravity = GRAVITY) {
  const b = g.ball.body;
  floaty(g.world, b, gravity);           // a lower gravity = a slow, floaty flight
  b.type = CANNON.Body.DYNAMIC;
  b.mass = 1;
  b.updateMassProperties();
  b.velocity.set(vel.x, vel.y, vel.z);
  // Spin around the axis across the flight, like a real kick.
  b.angularVelocity.set(-vel.z * 2, 0, vel.x * 2).scale(1 / g.L.ballR * 0.15, b.angularVelocity);
  b.wakeUp();
}

function updateBall(dt) {
  const b = g.ball;
  if (!b) return;
  const L = g.L;
  b.pop += dt;
  let s = popIn(b.pop);
  if (b.wiggle >= 0) {
    b.wiggle += dt;
    s *= 1 + Math.sin(b.wiggle * 18) * 0.08 * (1 - b.wiggle / 0.9);
    if (b.wiggle > 0.9) b.wiggle = -1;
  }
  b.root.scale.setScalar(s);
  b.root.position.copy(b.body.position);
  b.root.quaternion.copy(b.body.quaternion);
  // Shadow on the floor under the ball: smaller and lighter when the ball is high.
  const h = Math.max(0, b.body.position.y - L.ballR - L.floorY);
  b.shadow.position.set(b.body.position.x, L.floorY + 0.01, b.body.position.z);
  const k = 1 / (1 + h * 0.5);
  b.shadow.scale.setScalar(k * s);
  b.shadow.material.opacity = k;
}

function ballZone() {
  const p = K.view.toScreen(g.ball.root.position);
  const rPx = g.L.ballR * K.view.pxPerUnit();
  return { x: p.x, y: p.y, r: Math.max(rPx * 2.4, window.innerHeight * 0.14) };
}

// ---------------------------------------------------------------- physics
function buildWorld() {
  const L = g.L;
  const world = createWorld({ gravity: GRAVITY });
  const ball = new CANNON.Material('ball');
  const ground = new CANNON.Material('ground');
  const net = new CANNON.Material('net');
  const post = new CANNON.Material('post');
  contact(world, ball, ground, { friction: 0.35, restitution: 0.55 });
  contact(world, ball, net, { friction: 0.9, restitution: 0.05 });
  contact(world, ball, post, { friction: 0.2, restitution: 0.6 });
  g.world = world;
  g.mats = { ball, ground, net, post };

  // Floor, and invisible walls so the ball always stays on the screen.
  addFloor(world, L.floorY, ground);
  addBox(world, -(L.W / 2 + 0.5), L.floorY + L.H, 0, 0.5, L.H, 6, net);
  addBox(world, L.W / 2 + 0.5, L.floorY + L.H, 0, 0.5, L.H, 6, net);
  addBox(world, 0, L.floorY + L.H, -3.5, L.W, L.H, 0.5, net);
  addBox(world, 0, L.floorY + L.H, 2.6, L.W, L.H, 0.5, net);
}

// ---------------------------------------------------------------- goals
let netTex = null;
function netTexture() {
  if (netTex) return netTex;
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const x = c.getContext('2d');
  x.strokeStyle = 'rgba(255,255,255,0.9)';
  x.lineWidth = 3;
  x.strokeRect(0, 0, 64, 64);
  netTex = new THREE.CanvasTexture(c);
  netTex.wrapS = netTex.wrapT = THREE.RepeatWrapping;
  return netTex;
}

function netPanel(w, h) {
  const tex = netTexture().clone();
  tex.needsUpdate = true;
  tex.repeat.set(Math.max(1, Math.round(w / 0.28)), Math.max(1, Math.round(h / 0.28)));
  const m = new THREE.MeshBasicMaterial({ map: tex, transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false });
  return new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
}

// A goal frame in local space: mouth on the z = 0 line, the net behind (z < 0).
function makeGoalFrame(w, h, d, postR) {
  const group = new THREE.Group();
  const white = toyPaint(0xffffff, { roughness: 0.3 });
  const postGeo = new THREE.CylinderGeometry(postR, postR, h, 16);
  for (const s of [-1, 1]) {
    const p = new THREE.Mesh(postGeo, white);
    p.position.set(s * w / 2, h / 2, 0);
    group.add(p);
  }
  const bar = new THREE.Mesh(new THREE.CylinderGeometry(postR, postR, w + postR * 2, 16).rotateZ(Math.PI / 2), white);
  bar.position.set(0, h, 0);
  group.add(bar);
  const net = {};
  if (d > 0) {
    net.back = netPanel(w, h);
    net.back.position.set(0, h / 2, -d);
    group.add(net.back);
    net.sides = [];
    for (const s of [-1, 1]) {
      const side = netPanel(d, h);
      side.rotation.y = Math.PI / 2;
      side.position.set(s * w / 2, h / 2, -d / 2);
      group.add(side);
      net.sides.push(side);
    }
    net.roof = netPanel(w, d);
    net.roof.rotation.x = Math.PI / 2;
    net.roof.position.set(0, h, -d / 2);
    group.add(net.roof);
  }
  return { group, net };
}

function buildGoal(side) {
  const L = g.L;
  const yaw = -side * L.goalYaw;                  // left goal (side -1) looks right, right goal looks left
  const center = new THREE.Vector3(side * L.goalX, L.floorY, -0.6);
  const { group, net } = makeGoalFrame(L.goalW, L.goalH, L.goalD, L.goalH * 0.035);
  group.position.copy(center);
  group.rotation.y = yaw;
  g.root.add(group);
  const q = new CANNON.Quaternion();
  q.setFromEuler(0, yaw, 0);
  // Physics: posts and crossbar (bouncy), net walls (soft).
  const body = new CANNON.Body({ type: CANNON.Body.STATIC });
  const pr = L.goalH * 0.035;
  for (const s of [-1, 1]) body.addShape(new CANNON.Box(new CANNON.Vec3(pr, L.goalH / 2, pr)), new CANNON.Vec3(s * L.goalW / 2, L.goalH / 2, 0));
  body.addShape(new CANNON.Box(new CANNON.Vec3(L.goalW / 2, pr, pr)), new CANNON.Vec3(0, L.goalH, 0));
  body.material = g.mats.post;
  body.position.set(center.x, center.y, center.z);
  body.quaternion.copy(q);
  g.world.addBody(body);
  const netBody = new CANNON.Body({ type: CANNON.Body.STATIC, material: g.mats.net });
  const t = 0.06;
  netBody.addShape(new CANNON.Box(new CANNON.Vec3(L.goalW / 2, L.goalH / 2, t)), new CANNON.Vec3(0, L.goalH / 2, -L.goalD - t));
  for (const s of [-1, 1]) netBody.addShape(new CANNON.Box(new CANNON.Vec3(t, L.goalH / 2, L.goalD / 2)), new CANNON.Vec3(s * (L.goalW / 2 + t), L.goalH / 2, -L.goalD / 2));
  netBody.addShape(new CANNON.Box(new CANNON.Vec3(L.goalW / 2, t, L.goalD / 2)), new CANNON.Vec3(0, L.goalH + t, -L.goalD / 2));
  netBody.position.set(center.x, center.y, center.z);
  netBody.quaternion.copy(q);
  g.world.addBody(netBody);
  const normal = new THREE.Vector3(0, 0, 1).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  const along = new THREE.Vector3(1, 0, 0).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
  g.goals.push({ side, group, net, center, yaw, normal, along, shake: -1 });
}

// Is the ball inside the goal (behind the mouth line, between the posts, under the bar)?
function ballInGoal(goal) {
  const L = g.L;
  const p = g.ball.body.position;
  const rel = new THREE.Vector3(p.x - goal.center.x, p.y - goal.center.y, p.z - goal.center.z);
  const lx = rel.dot(goal.along);
  const lz = rel.dot(goal.normal);
  return lz < -L.ballR * 0.6 && Math.abs(lx) < L.goalW / 2 && rel.y < L.goalH;
}

function shakeNets(dt) {
  for (const goal of g.goals) {
    const n = goal.net;
    let k = 0;
    if (goal.shake >= 0) {
      goal.shake += dt;
      k = Math.sin(goal.shake * 16) * Math.exp(-goal.shake * 3) * 0.6;
      if (goal.shake > 1.6) goal.shake = -1;
    }
    n.back.position.z = -g.L.goalD - Math.abs(k) * g.L.goalD * 0.5;
    n.back.scale.set(1 + Math.abs(k) * 0.05, 1 + k * 0.08, 1);
    for (const s of n.sides) s.scale.set(1 + Math.abs(k) * 0.25, 1, 1);
  }
}

// ---------------------------------------------------------------- the keeper robots
let gltfPromise = null;
let robotBase = null;     // { gltf, height }
function loadRobot() {
  gltfPromise ??= new GLTFLoader().loadAsync(new URL('../../models/robot/RobotExpressive.glb', import.meta.url).href)
    .then((gltf) => {
      gltf.scene.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(gltf.scene);
      robotBase = { gltf, height: box.max.y - box.min.y, minY: box.min.y };
      return robotBase;
    })
    .catch((e) => { gltfPromise = null; throw e; });
  return gltfPromise;
}

const ONCE = new Set(['Jump', 'ThumbsUp', 'Wave', 'Yes', 'Punch', 'Sitting', 'Standing', 'WalkJump', 'No']);

function makeRobot(i) {
  const L = g.L;
  const { gltf, height, minY } = robotBase;
  const model = cloneSkinned(gltf.scene);
  const mats = [];
  const faces = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.material.clone();
    if (m.name === 'Main') m.color.setHex(ROBOT_COLORS[i]);
    o.material = m;
    mats.push(m);
    if (o.morphTargetDictionary) faces.push(o);
  });
  const k = L.robotH / height;
  model.scale.multiplyScalar(k);
  model.position.y = -minY * k;
  const lean = new THREE.Group();          // dive: lean and slide without touching the animation
  lean.add(model);
  const root = new THREE.Group();
  root.add(lean);
  K.scene.add(root);
  const mixer = new THREE.AnimationMixer(model);
  const actions = {};
  for (const clip of gltf.animations) {
    const a = mixer.clipAction(clip);
    if (ONCE.has(clip.name)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    actions[clip.name] = a;
  }
  const r = { i, side: i === 0 ? -1 : 1, root, lean, model, mixer, actions, cur: null, after: null, faces, mats, surprise: 0, wantSurprise: 0, dive: null, walk: null };
  mixer.addEventListener('finished', (e) => { if (e.action === r.cur && r.after) play(r, r.after); });
  play(r, 'Idle', { fade: 0 });
  return r;
}

function play(r, name, { fade = 0.25, then = 'Idle' } = {}) {
  const next = r.actions[name];
  if (!next) return;
  if (r.cur === next && !ONCE.has(name)) return;
  next.reset();
  next.setEffectiveTimeScale(1);
  next.setEffectiveWeight(1);
  next.fadeIn(fade).play();
  if (r.cur && r.cur !== next) r.cur.fadeOut(fade);
  r.cur = next;
  r.after = ONCE.has(name) ? then : null;
}

function setFace(r, name, v) {
  for (const f of r.faces) {
    const idx = f.morphTargetDictionary[name];
    if (idx !== undefined) f.morphTargetInfluences[idx] = v;
  }
}

// The robot's place in its goal: just in front of the goal line, facing out of the mouth.
function homeOf(r) {
  const goal = g.goals[r.i];
  const p = goal.center.clone().addScaledVector(goal.normal, g.L.goalD * 0.15);
  return { pos: p, yaw: goal.yaw };
}

function placeHome(r) {
  const h = homeOf(r);
  r.root.position.copy(h.pos);
  r.root.rotation.y = h.yaw;
  r.lean.position.set(0, 0, 0);
  r.lean.rotation.set(0, 0, 0);
}

// Dive toward the ball, but too late: a funny fall, then up again.
function startDive(r, dirLocal) {
  r.dive = { t: 0, dir: dirLocal };
  play(r, 'Jump', { fade: 0.1, then: 'Idle' });
  r.wantSurprise = 1;
}

function updateRobot(r, dt) {
  r.mixer.update(dt);
  if (r.dive) {
    const d = r.dive;
    d.t += dt;
    const L = g.L;
    let k;
    if (d.t < 0.45) k = ease.outCubic(d.t / 0.45);          // fly to the side
    else if (d.t < 1.25) k = 1;                             // lie on the grass
    else k = 1 - ease.inOutSine(Math.min((d.t - 1.25) / 0.55, 1)); // get up
    r.lean.position.x = d.dir * k * L.goalW * 0.3;
    r.lean.position.y = Math.sin(Math.min(d.t / 0.45, 1) * Math.PI) * L.robotH * 0.25 * (d.t < 0.45 ? 1 : 0);
    r.lean.rotation.z = -d.dir * k * 1.25;
    if (d.t > 1.8) {
      r.dive = null;
      r.lean.position.set(0, 0, 0);
      r.lean.rotation.set(0, 0, 0);
      r.wantSurprise = 0;
      play(r, 'ThumbsUp');
    }
  }
  if (r.walk) {
    const w = r.walk;
    w.t += dt;
    const k = ease.inOutSine(Math.min(w.t / w.dur, 1));
    r.root.position.lerpVectors(w.from, w.to, k);
    const dx = w.to.x - w.from.x, dz = w.to.z - w.from.z;
    const walkYaw = Math.atan2(dx, dz);
    // Turn toward the walk direction first, then to the final direction at the end.
    const turnIn = Math.min(w.t / 0.3, 1);
    const turnOut = Math.max(0, (w.t - (w.dur - 0.35)) / 0.35);
    r.root.rotation.y = turnOut > 0 ? lerpAngle(walkYaw, w.yaw, Math.min(turnOut, 1)) : lerpAngle(w.fromYaw, walkYaw, turnIn);
    if (w.t >= w.dur) {
      r.walk = null;
      r.root.position.copy(w.to);
      r.root.rotation.y = w.yaw;
      play(r, 'Idle');
    }
  }
  r.surprise += (r.wantSurprise - r.surprise) * Math.min(1, dt * 8);
  setFace(r, 'Surprised', r.surprise);
}

function lerpAngle(a, b, k) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return a + d * k;
}

function walkTo(r, to, yaw, dur) {
  r.walk = { t: 0, dur, from: r.root.position.clone(), to: to.clone(), fromYaw: r.root.rotation.y, yaw };
  play(r, 'Walking');
}

function removeRobot(r) {
  r.mixer.stopAllAction();
  r.mixer.uncacheRoot(r.model);
  K.scene.remove(r.root);
  for (const m of r.mats) m.dispose();      // geometry is shared with the cached model
}

// ---------------------------------------------------------------- the keeper goal (around the child)
function buildKeeperGoal(x) {
  const L = g.L;
  const w = Math.min(0.36 * L.W, 0.7 * L.H);
  const h = Math.min(0.7 * L.H, L.B.top - 0.16 * L.H - L.floorY);
  const { group } = makeGoalFrame(w, h, 0, L.goalH * 0.03);
  // A light net far behind the child: only a hint, he must see himself.
  const back = netPanel(w, h);
  back.material.opacity = 0.35;
  back.position.set(0, h / 2, -1.4);
  group.add(back);
  group.position.set(x, L.floorY, -0.3);
  group.scale.setScalar(0.001);
  g.root.add(group);
  const body = new CANNON.Body({ type: CANNON.Body.STATIC, material: g.mats.net });
  body.addShape(new CANNON.Box(new CANNON.Vec3(w / 2 + 1, h, 0.1)));
  body.position.set(x, L.floorY + h / 2, -1.9);
  g.world.addBody(body);
  g.keeperGoal = { group, body, x, w, h, pop: 0, out: -1 };
}

function removeKeeperGoal() {
  const kg = g.keeperGoal;
  if (!kg) return;
  g.world.removeBody(kg.body);
  g.root.remove(kg.group);
  disposeTree(kg.group);
  g.keeperGoal = null;
}

function updateKeeperGoal(dt) {
  const kg = g.keeperGoal;
  if (!kg) return;
  kg.pop += dt;
  let s = popIn(kg.pop, 0.6);
  if (kg.out >= 0) {
    kg.out += dt;
    s = Math.max(0.001, 1 - kg.out / 0.5);
    if (kg.out > 0.5) { removeKeeperGoal(); return; }
  }
  kg.group.scale.setScalar(s);
}

// ---------------------------------------------------------------- scene
function buildScene() {
  const L = (g.L = layout());
  const root = new THREE.Group();
  g.root = root;
  K.scene.add(root);
  buildWorld();

  // Grass strip at the bottom (semi-transparent: the child still sees his feet).
  const grassH = L.floorY - L.B.bottom + 0.05 * L.H;
  const grass = new THREE.Mesh(
    new THREE.PlaneGeometry(L.W * 1.3, grassH),
    new THREE.MeshBasicMaterial({ color: 0x4caf50, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  grass.position.set(0, L.B.bottom + grassH / 2, -0.7);
  grass.renderOrder = -2;
  root.add(grass);
  const line = new THREE.Mesh(
    new THREE.PlaneGeometry(L.W * 1.3, 0.035 * L.H),
    new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.8, depthWrite: false }),
  );
  line.position.set(0, L.floorY + 0.015 * L.H, -0.69);
  line.renderOrder = -1;
  root.add(line);

  g.goals = [];
  buildGoal(-1);
  buildGoal(1);
  K.fx.defaults = { size: L.ballR * 3, floor: L.floorY };
}

function destroyScene() {
  removeBall();
  removeKeeperGoal();
  for (const r of g.robots) removeRobot(r);
  g.robots = [];
  if (g.root) {
    K.scene.remove(g.root);
    disposeTree(g.root);
  }
  g.root = null;
  g.goals = [];
  clearWorld(g.world);
  g.world = null;
}

function addRobots() {
  g.robots = [makeRobot(0), makeRobot(1)];
  for (const r of g.robots) placeHome(r);
}

// ---------------------------------------------------------------- kick round
function ballSpotX() {
  const L = g.L;
  const c = K.body.center;
  const x = c ? K.view.toWorld(c.x, c.y, 0).x : 0;
  return clamp(x, -0.22 * L.W, 0.22 * L.W);
}

function serveKickBall() {
  const L = g.L;
  newBall(ballSpotX(), L.floorY + L.ballR, L.ballZ);
  g.phase = 'ready';
  g.phaseT = 0;
  g.readyAt = K.elapsed;
  g.prompted = false;
}

// The child kicked (or the demo). dir = -1 left goal, +1 right goal; power 0..1; lift 0..1.
function kick(dir, power, lift, demo) {
  const L = g.L;
  const goalIdx = dir < 0 ? 0 : 1;
  const goal = g.goals[goalIdx];
  g.target = goalIdx;
  g.demo = demo;
  g.lastDir = dir;
  // Aim help: the direction comes from the foot; the ball always lands inside the goal.
  const off = rand(-0.22, 0.22) * L.goalW;
  const h = L.ballR + lift * (L.goalH - 3 * L.ballR);
  const q = goal.center.clone()
    .addScaledVector(goal.along, off)
    .addScaledVector(goal.normal, -L.goalD * 0.45);
  q.y = L.floorY + h;
  const p = g.ball.body.position;
  const tf = 1.35 - 0.4 * power;
  launch(aimVelocity(p, q, tf, GRAVITY));
  g.phase = 'flight';
  g.phaseT = 0;
  g.flightTime = tf;
  K.sound.boing(0.55);
  // The keeper dives to the right side, but late. dirLocal: + = along the goal line.
  const r = g.robots[goalIdx];
  g.diveAt = tf * 0.5;
  g.diveDir = Math.sign(off) || 1;
  g.diver = r;
}

function scored() {
  const L = g.L;
  const goal = g.goals[g.target];
  goal.shake = 0;
  g.phase = 'scored';
  g.phaseT = 0;
  K.sound.sparkle();
  K.sound.clap();
  const at = goal.center.clone().addScaledVector(goal.normal, -L.goalD * 0.4);
  at.y = L.floorY + L.goalH * 0.6;
  K.fx.burst(at, { n: g.demo ? 24 : 46, hex: ROBOT_COLORS[1 - g.target], power: 0.9 });
  K.voice.say(['goal']);
  if (!g.demo) {
    K.reward.star();
    g.goalsInRound++;
    g.demos = 0;
  } else {
    g.demos++;
  }
  // The other robot cheers.
  play(g.robots[1 - g.target], 'Yes');
}

function updateKickRound(dt, kit) {
  const L = g.L;
  if (g.phase === 'ready' && g.ball) {
    const idle = kit.elapsed - g.readyAt;
    if (idle > READY_AFTER) {
      const z = ballZone();
      const t = kit.input.hitCircle(z.x, z.y, z.r, { kinds: ['foot', 'hand'], motion: true, minMotion: 0.28 });
      if (t) {
        const size = kit.body.size || 0.12 * window.innerHeight;
        let dir = 0, power = 0.5, lift = rand(0.1, 0.5), ok = true;
        if (t.source === 'body') {
          const speed = Math.hypot(t.vx, t.vy) / size;
          ok = speed > KICK_SPEED;
          power = clamp((speed - KICK_SPEED) / 6, 0, 1);
          if (Math.abs(t.vx) > 0.8 * size) dir = Math.sign(t.vx);
          lift = clamp(-t.vy / (6 * size), 0, 1) * 0.8 + 0.1;
        }
        if (!dir) {
          // No clear side move: push away from the touch (a foot left of the ball sends it right).
          const dx = z.x - t.x;
          dir = Math.abs(dx) > 0.15 * z.r ? Math.sign(dx) : -g.lastDir;
        }
        if (ok) kick(dir, power, lift, false);
      }
    }
    if (g.phase === 'ready') {
      if (!g.prompted && idle > PROMPT_AFTER) {
        g.prompted = true;
        g.ball.wiggle = 0;
        kit.sound.blip();
        kit.voice.say(['kick']);
        for (const r of g.robots) play(r, 'Wave');
      }
      if (kit.settings.glDemo && g.demos < MAX_DEMOS && idle > DEMO_AFTER) {
        // Show what happens: a little magic kick, same goal, no star.
        kit.fx.burst(g.ball.root.position.clone(), { n: 12, power: 0.4 });
        kick(-g.lastDir, 0.4, rand(0.2, 0.6), true);
      } else if (idle > 2 * PROMPT_AFTER) {
        g.readyAt = kit.elapsed - PROMPT_AFTER + 0.01;   // no demo: prompt again every 9 s
        g.prompted = false;
      }
    }
  } else if (g.phase === 'flight') {
    if (g.diver && g.phaseT > g.diveAt) {
      startDive(g.diver, g.diveDir);
      g.diver = null;
    }
    if (g.ball && ballInGoal(g.goals[g.target])) scored();
    else if (g.phaseT > g.flightTime + 2.5) scored();   // a post bounce: count it anyway, nothing fails
  } else if (g.phase === 'scored') {
    if (g.phaseT > SCORED_WAIT) {
      removeBall();
      if (kit.settings.glKeeper && g.goalsInRound >= GOALS_PER_ROUND) startKeeperRound(kit);
      else serveKickBall();
    }
  }
}

// ---------------------------------------------------------------- keeper round
function startKeeperRound(kit) {
  const L = g.L;
  g.round = 'keeper';
  g.phase = 'toKeeper';
  g.phaseT = 0;
  g.shotsInRound = 0;
  g.goalsInRound = 0;
  buildKeeperGoal(ballSpotX());
  kit.sound.ding();
  kit.voice.say(['keeper']);
  const r = g.robots[g.shooter];
  const to = new THREE.Vector3(r.side * 0.33 * L.W, L.floorY, L.frontZ);
  const yaw = Math.atan2(g.keeperGoal.x - to.x, 0 - to.z);
  walkTo(r, to, yaw, 2.2);
}

function shoot(kit) {
  const L = g.L;
  const r = g.robots[g.shooter];
  // The ball pops in at the robot's feet, a bit toward the child.
  const p = r.root.position.clone();
  const dirX = Math.sign(g.keeperGoal.x - p.x) || -r.side;
  newBall(p.x + dirX * L.robotH * 0.3, L.floorY + L.ballR, p.z - 0.2);
  g.phase = 'shoot';
  g.phaseT = 0;
  kit.voice.say(['catch']);
}

function updateKeeperRound(dt, kit) {
  const L = g.L;
  const r = g.robots[g.shooter];
  if (g.phase === 'toKeeper') {
    if (!r.walk && g.phaseT > 2.4) shoot(kit);
  } else if (g.phase === 'shoot') {
    if (g.phaseT > 0.5 && !g.kicked) {
      g.kicked = true;
      play(r, 'WalkJump', { fade: 0.1 });
    }
    if (g.phaseT > 0.95) {
      g.kicked = false;
      // Slow shot to the child's hands: between knee and shoulder height, near his middle.
      const kg = g.keeperGoal;
      const q = new THREE.Vector3(kg.x + rand(-0.25, 0.25) * kg.w, L.floorY + rand(0.25, 0.45) * L.H, 0);
      launch(aimVelocity(g.ball.body.position, q, SHOT_FLIGHT, SHOT_GRAVITY), SHOT_GRAVITY);
      kit.sound.boing(0.45);
      g.phase = 'incoming';
      g.phaseT = 0;
    }
  } else if (g.phase === 'incoming') {
    const b = g.ball;
    const z = ballZone();
    const near = b.body.position.z < 0.9 && b.body.position.z > -0.6;
    if (near) {
      const t = kit.input.hitCircle(z.x, z.y, z.r, { kinds: ['hand', 'foot'], motion: true, minMotion: 0.25 });
      if (t) return caught(kit);
    } else {
      // Parent tap on the ball at any moment of the flight.
      const t = kit.input.hitCircle(z.x, z.y, z.r, { kinds: [], motion: false });
      if (t) return caught(kit);
    }
    if (g.phaseT > SHOT_FLIGHT + 0.4) floaty(g.world, b.body, null);   // past the child: fall into the net
    if (g.phaseT > SHOT_FLIGHT + 1.6) {
      g.phase = 'missed';
      g.phaseT = 0;
      kit.sound.blip();
      play(r, 'Wave');
    }
  } else if (g.phase === 'caught' || g.phase === 'missed') {
    const b = g.ball;
    if (g.phase === 'caught' && b) {
      // The caught ball floats softly up to the child's hands and stays.
      b.body.velocity.scale(Math.max(0, 1 - dt * 6), b.body.velocity);
      b.body.angularVelocity.scale(Math.max(0, 1 - dt * 4), b.body.angularVelocity);
    }
    if (g.phaseT > 1.9) {
      removeBall();
      g.shotsInRound++;
      if (g.shotsInRound >= SHOTS_PER_ROUND) endKeeperRound(kit);
      else shoot(kit);
    }
  } else if (g.phase === 'toKick') {
    if (!r.walk && g.phaseT > 1.0) {
      g.round = 'kick';
      g.shooter = 1 - g.shooter;            // the other robot shoots next time
      serveKickBall();
      kit.voice.say(['kick']);
    }
  }
}

function caught(kit) {
  const b = g.ball;
  // Catch: the ball stops in the air (no gravity) and glows; confetti, a star.
  b.body.type = CANNON.Body.KINEMATIC;
  b.body.velocity.scale(0.15, b.body.velocity);
  b.wiggle = 0;
  g.phase = 'caught';
  g.phaseT = 0;
  kit.sound.ding();
  kit.fx.burst(b.root.position.clone(), { n: 44, hex: 0xffd54f, power: 0.85 });
  kit.reward.star();
  kit.voice.say(['bravo']);
  for (const r of g.robots) play(r, 'ThumbsUp');
}

function endKeeperRound(kit) {
  g.phase = 'toKick';
  g.phaseT = 0;
  if (g.keeperGoal) g.keeperGoal.out = 0;
  const r = g.robots[g.shooter];
  const h = homeOf(r);
  walkTo(r, h.pos, h.yaw, 2.2);
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'goal',
  title: 'Football', // translations: web/lang/<code>.js games['goal'].title
  icon: '⚽',
  art: new URL('./card.svg', import.meta.url).href,
  cardColor: '#e8f6e3',
  setup: 'mirror',
  ageMin: 2,
  voiceClips: ['goal', 'kick', 'keeper', 'catch', 'bravo'],
  options: [
    // labels: web/lang/<code>.js games['goal'].opt.<key>
    { key: 'glDemo', type: 'checkbox', icon: '✨', default: true },
    { key: 'glKeeper', type: 'checkbox', icon: '🧤', default: true },
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1500,
  debug: g,

  async start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    Object.assign(g, {
      round: 'kick', phase: 'loading', phaseT: 0, demos: 0, demo: false, goalsInRound: 0,
      shotsInRound: 0, shooter: 0, lastDir: 1, hintUntil: 10, kicked: false, diver: null,
    });
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
    await loadRobot();
    if (!kit.running || !g.root) return;
    addRobots();
    serveKickBall();
  },

  update(dt, kit) {
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }
    if (!g.world) return;
    g.phaseT += dt;
    stepWorld(g.world, dt);
    if (g.round === 'kick') updateKickRound(dt, kit);
    else updateKeeperRound(dt, kit);
    updateBall(dt);
    for (const r of g.robots) updateRobot(r, dt);
    shakeNets(dt);
    updateKeeperGoal(dt);
  },

  // A tap that missed the ball: a small sparkle where the finger touched.
  onTouch(touch, kit) {
    if (!Number.isFinite(touch.x)) return;
    kit.fx.burst(kit.view.toWorld(touch.x, touch.y, 0.5), { n: 8, power: 0.35 });
    kit.sound.blip();
  },

  resize(kit) {
    kit.view.update();
    destroyScene();
    buildScene();
    g.round = 'kick';
    if (robotBase) {
      addRobots();
      serveKickBall();
    }
  },

  canEnd: () => !['flight', 'shoot', 'incoming'].includes(g.phase),

  celebrateAt() {
    for (const r of g.robots) if (!r.dive && !r.walk) play(r, 'Dance', { fade: 0.3 });
    K.delay(() => { for (const r of g.robots) if (r.cur === r.actions.Dance) play(r, 'Idle'); }, 3300);
    return new THREE.Vector3(0, g.L ? g.L.floorY + 0.55 * g.L.H : 0, 0.5);
  },

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
