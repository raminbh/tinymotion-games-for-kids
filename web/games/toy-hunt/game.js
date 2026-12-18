// Toy Hunt: the first game. A car or ball appears on the real
// floor (phone AR) or on the camera picture. The child taps it, it honks or
// bounces away, and the parent's voice says its name and color.
//
// Ready-made part: the balls and cars are cannon-es bodies (kit/physics.js).
// The floor the phone found is the physics floor: a tapped ball jumps and
// bounces on it, rolls, and stays there for a few seconds. A car that drives
// away (a kinematic body) can bump a ball that still lies there.

import * as THREE from 'three';
import { COLORS, makeCar, makeBall, makeShadow, disposeTree } from '../../kit/toys.js';
import { createBlink, squash } from '../../kit/anim.js';
import { CANNON, createWorld, contact, addFloor, stepWorld, clearWorld } from '../../kit/physics.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const UP = new THREE.Vector3(0, 1, 0);
const elasticOut = (k) =>
  k <= 0 ? 0 : k >= 1 ? 1 : Math.pow(2, -10 * k) * Math.sin((k * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1;

const GRAVITY = 6;             // m/s^2: lower than real, a floaty ball the child can follow
const LINGER = 7;              // s a bounced ball stays on the floor
const MAX_REST = 3;            // balls on the floor at the same time (the oldest fades first)

const HINT = {
  icon: '📱',
  tilt: true,
  textKey: 'hint',       // text in web/lang/<code>.js: games['toy-hunt'].hint
};

let K = null; // the kit, set in start()
const g = {
  mode: null,            // 'xr' | 'cam'
  floorY: 0,
  floorFound: false,
  stableFrames: 0,
  toy: null,
  nextSpawnAt: 0,
  lastColor: null,
  lastNudgeAt: -10,
  reticle: null,
  lastHit: new THREE.Vector3(),
  lastHitTime: -1e9,
  world: null,           // physics (meters)
  floorBody: null,
  mats: null,
  rest: [],              // bounced balls that still lie on the floor
};

// ---------------------------------------------------------------- helpers
function camPos() {
  const v = new THREE.Vector3();
  K.camera.getWorldPosition(v);
  return v;
}
function camForwardFlat() {
  const v = new THREE.Vector3();
  K.camera.getWorldDirection(v);
  v.y = 0;
  if (v.lengthSq() < 1e-4) v.set(0, 0, -1);
  return v.normalize();
}
const yawFor = (dir) => Math.atan2(-dir.z, dir.x);
const localForward = (yaw) => new THREE.Vector3(1, 0, 0).applyAxisAngle(UP, yaw);
const say = (keys) => K.voice.say(keys);
function setFloor(y) {
  g.floorY = y;
  K.fx.defaults.floor = y;
  if (g.floorBody) g.floorBody.position.y = y;
}

// ---------------------------------------------------------------- physics
function buildWorld() {
  const world = createWorld({ gravity: GRAVITY });
  const ball = new CANNON.Material('ball');
  const floor = new CANNON.Material('floor');
  const car = new CANNON.Material('car');
  contact(world, ball, floor, { friction: 0.4, restitution: 0.7 });   // a few bounces at toddler gravity
  contact(world, ball, ball, { friction: 0.2, restitution: 0.6 });
  contact(world, ball, car, { friction: 0.2, restitution: 0.5 });
  g.world = world;
  g.mats = { ball, floor, car };
  g.floorBody = addFloor(world, g.floorY, floor);
}

// A physics body for a new toy. Waiting toys are kinematic (they do not fall,
// but a rolling ball bumps into them).
function addToyBody(t) {
  const s = t.scale;
  const yawQ = new CANNON.Quaternion();
  yawQ.setFromEuler(0, t.root.rotation.y, 0);
  let body;
  if (t.kind === 'ball') {
    body = new CANNON.Body({
      mass: 0, type: CANNON.Body.KINEMATIC, material: g.mats.ball,
      shape: new CANNON.Sphere(t.radius * s),
      linearDamping: 0.45, angularDamping: 0.4,
    });
    body.position.set(t.root.position.x, t.root.position.y + t.radius * s, t.root.position.z);
    body.addEventListener('collide', (e) => {
      // A bounce on the floor: squash and a soft boing. A car bumped it: boing.
      const v = Math.abs(e.contact.getImpactVelocityAlongNormal());
      if (e.body === g.floorBody && v > 0.6) {
        t.squashT = 0;
        t.squashK = Math.min(1, v / 2.5);
        if (v > 1) K.sound.boing(Math.min(0.4, v * 0.12));
      } else if (e.body.isCar && v > 0.2 && K.elapsed - (t.bumpAt || -10) > 0.6) {
        t.bumpAt = K.elapsed;
        K.sound.boing(0.45);
      }
    });
  } else {
    body = new CANNON.Body({
      mass: 0, type: CANNON.Body.KINEMATIC, material: g.mats.car,
      shape: new CANNON.Box(new CANNON.Vec3(0.17 * s, 0.1 * s, 0.09 * s)),
    });
    body.isCar = true;
    body.position.set(t.root.position.x, t.root.position.y + 0.1 * s, t.root.position.z);
  }
  body.quaternion.copy(yawQ);
  body.allowSleep = false;     // a waiting or driving toy must always meet the balls (sleeping bodies do not collide)
  g.world.addBody(body);
  t.phys = body;
}

function removeToyBody(t) {
  if (t.phys && g.world) g.world.removeBody(t.phys);
  t.phys = null;
}

// Show a physics ball: the toy root sits under the ball (its shadow stays on
// the floor), the ball mesh turns like the physics body.
const qInv = new THREE.Quaternion();
const qPhys = new THREE.Quaternion();
function syncBall(t, dt) {
  const p = t.phys.position;
  const rr = t.radius * t.scale;
  t.root.position.set(p.x, p.y - rr, p.z);
  qInv.copy(t.root.quaternion).invert();
  qPhys.set(t.phys.quaternion.x, t.phys.quaternion.y, t.phys.quaternion.z, t.phys.quaternion.w);
  t.ball.quaternion.copy(qInv.multiply(qPhys));
  const h = Math.max(0, p.y - rr - g.floorY);
  t.shadow.position.y = -h / t.scale + 0.002;
  setShadow(t, h / t.scale);
  let sq = 0;
  if (t.squashT >= 0) {
    t.squashT += dt;
    const k = t.squashT / 0.2;
    sq = Math.sin(Math.min(k, 1) * Math.PI) * 0.25 * t.squashK;
    if (k >= 1) t.squashT = -1;
  }
  squash(t.body, sq);
}

// Bounced balls that still lie on the floor: they fade after LINGER seconds.
function updateRest(dt) {
  for (let i = g.rest.length - 1; i >= 0; i--) {
    const t = g.rest[i];
    t.restT += dt;
    if (g.rest.length > MAX_REST && i === 0) t.restT = Math.max(t.restT, LINGER - 0.5);
    syncBall(t, dt);
    const k = (t.restT - (LINGER - 0.5)) / 0.5;
    if (k > 0) t.root.scale.setScalar(t.scale * Math.max(0.001, 1 - k));
    if (k >= 1) {
      removeToyBody(t);
      K.scene.remove(t.root);
      disposeTree(t.root);
      g.rest.splice(i, 1);
    }
  }
}

// ---------------------------------------------------------------- toys
function chooseSpawnPoint() {
  const cp = camPos();
  const fwd = camForwardFlat();
  const right = new THREE.Vector3(-fwd.z, 0, fwd.x);

  if (g.mode === 'xr' && performance.now() - g.lastHitTime < 1500) {
    const p = g.lastHit.clone()
      .addScaledVector(right, rand(-0.25, 0.25))
      .addScaledVector(fwd, rand(-0.05, 0.2));
    const flat = p.clone().sub(cp);
    flat.y = 0;
    let d = flat.length();
    if (d < 0.05) { flat.copy(fwd); d = 0; }
    if (d < 0.6) flat.setLength(0.6);
    else if (d > 2.5) flat.setLength(2.5);
    p.x = cp.x + flat.x;
    p.z = cp.z + flat.z;
    setFloor(p.y);
    return p;
  }

  const cam = K.camera;
  const dist = g.mode === 'xr' ? rand(0.9, 1.4) : rand(1.4, 1.9);
  const halfW = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2)) * cam.aspect * dist;
  const side = g.mode === 'xr' ? rand(-0.3, 0.3) : rand(-halfW * 0.45, halfW * 0.45);
  const p = cp.addScaledVector(fwd, dist).addScaledVector(right, side);
  p.y = g.floorY;
  return p;
}

function spawnToy() {
  const s = K.settings;
  const kinds = [];
  if (s.cars) kinds.push('car');
  if (s.balls) kinds.push('ball');
  if (!kinds.length) kinds.push('car', 'ball');
  const kind = pick(kinds);

  let color = pick(COLORS);
  if (color.key === g.lastColor) color = pick(COLORS.filter((c) => c.key !== g.lastColor));
  g.lastColor = color.key;

  const model = kind === 'car' ? makeCar(color.hex) : makeBall(color.hex);
  const root = new THREE.Group();
  root.add(model.body);
  const shadow = makeShadow(kind === 'car' ? 0.24 : 0.14);
  root.add(shadow);

  const pos = chooseSpawnPoint();
  root.position.copy(pos);

  // Turn the car so we see its smiling face and its side.
  const toCam = camPos().sub(pos);
  toCam.y = 0;
  toCam.normalize();
  const facing = toCam.applyAxisAngle(UP, pick([-1, 1]) * THREE.MathUtils.degToRad(60));
  root.rotation.y = yawFor(facing);

  const scale = g.mode === 'xr' ? 1.3 : 1.6;
  root.scale.setScalar(0.001);
  K.scene.add(root);

  g.toy = {
    kind, color, root, shadow, scale,
    body: model.body,
    wheels: model.wheels || [],
    eyes: model.eyes || null,
    blink: createBlink(),
    ball: model.ball || null,
    radius: model.radius,
    state: 'spawn', t: 0, idle: 0, nudge: -1, nudges: 0, speed: 0, squashT: -1, squashK: 0, phys: null,
  };
  addToyBody(g.toy);

  K.sound.pop();
  K.delay(() => {
    const t = g.toy;
    if (t && t.state !== 'hit') say(K.voice.phrase('askWhere', { thing: t.kind }));
  }, 550);
}

function removeToy() {
  const t = g.toy;
  if (!t) return;
  removeToyBody(t);
  K.scene.remove(t.root);
  disposeTree(t.root);
  g.toy = null;
}

function setShadow(t, h) {
  const k = Math.min(h * 2.5, 0.6);
  t.shadow.scale.setScalar(1 - k);
  t.shadow.material.opacity = 1 - k;
}

function nudgeToy(t, withVoice) {
  if (t.nudge >= 0) return;
  t.nudge = 0;
  g.lastNudgeAt = K.elapsed;
  if (t.kind === 'car') K.sound.horn(0.5);
  else K.sound.boing(0.5);
  if (withVoice) say(K.voice.phrase('askWhere', { thing: t.kind }));
}

function hitToy(t) {
  t.state = 'hit';
  t.t = 0;
  t.speed = 0;
  t.body.rotation.set(0, 0, 0);
  t.root.scale.setScalar(t.scale);       // tapped while it still pops in: full size now

  if (t.kind === 'ball') {
    // Jump up and away (to the left or right, not toward the child), with spin.
    const away = t.root.position.clone().sub(camPos());
    away.y = 0;
    away.normalize().applyAxisAngle(UP, pick([-1, 1]) * rand(0.9, 1.3));
    t.body.position.y = 0;
    squash(t.body, 0);
    const b = t.phys;
    b.type = CANNON.Body.DYNAMIC;
    b.mass = 0.3;
    b.updateMassProperties();
    b.allowSleep = true;                  // it may rest when it lies still (a car wakes it up)
    b.position.y = g.floorY + t.radius * t.scale + 0.01;
    b.velocity.set(away.x * 0.8, 2.6, away.z * 0.8);
    b.angularVelocity.set(away.z * 6, 0, -away.x * 6);
    b.wakeUp();
    K.sound.boing();
  } else {
    K.sound.horn();
    K.delay(() => K.sound.engine(), 380);
  }

  const c = new THREE.Vector3();
  t.body.getWorldPosition(c);
  c.y += 0.1 * t.scale;
  K.fx.burst(c, { n: 45, hex: t.color.hex });

  K.reward.star();
  K.voice.cancel();
  K.delay(() => say(K.voice.phrase('thingColor', { thing: t.kind, color: t.color.key })), 450);
}

function updateToy(t, dt) {
  t.t += dt;
  t.blink(t.eyes, dt);

  if (t.state === 'spawn') {
    const k = Math.min(t.t / 0.7, 1);
    t.root.scale.setScalar(t.scale * Math.max(0.001, elasticOut(k)));
    if (k >= 1) { t.state = 'idle'; t.t = 0; }
    return;
  }

  if (t.state === 'idle') {
    t.idle += dt;
    let y = 0;
    if (t.nudge >= 0) {
      t.nudge += dt;
      const k = t.nudge / 0.55;
      if (k >= 1) { t.nudge = -1; t.body.rotation.y = 0; }
      else {
        y = Math.sin(Math.PI * k) * 0.14;
        t.body.rotation.y = Math.sin(Math.PI * 2 * k) * 0.4;
      }
    }
    if (t.kind === 'car') {
      y += Math.abs(Math.sin(t.t * 9)) * 0.006;
      t.body.rotation.x = Math.sin(t.t * 2.2) * 0.03;
    } else {
      const hop = Math.abs(Math.sin(t.t * 3.2));
      y += hop * 0.05;
      // Squash a little when it touches the floor.
      squash(t.body, hop < 0.25 ? (1 - hop / 0.25) * 0.12 : 0);
    }
    t.body.position.y = y;
    setShadow(t, y);
    if (t.idle > 6) {
      t.idle = 0;
      t.nudges++;
      nudgeToy(t, t.nudges % 2 === 0);
    }
    return;
  }

  // state === 'hit'
  const fwd = localForward(t.root.rotation.y);
  let end = 2.1;
  if (t.kind === 'car') {
    const hop = 0.35;
    if (t.t < hop) {
      t.body.position.y = Math.sin((Math.PI * t.t) / hop) * 0.16;
    } else {
      t.body.position.y = 0;
      t.speed = Math.min(t.speed + dt * 3.5, 2.2);
      t.root.position.addScaledVector(fwd, t.speed * dt);
      // The kinematic body follows (with its speed, so it pushes balls it meets).
      t.phys.position.set(t.root.position.x, t.root.position.y + 0.1 * t.scale, t.root.position.z);
      t.phys.velocity.set(fwd.x * t.speed, 0, fwd.z * t.speed);
      for (const w of t.wheels) w.rotation.z -= (t.speed / 0.045) * dt;
      t.body.rotation.z = Math.min(t.speed * 0.04, 0.07);
    }
    setShadow(t, t.body.position.y);
  } else {
    // The physics moves the ball. After its jump it stays on the floor for a
    // while (g.rest), and the next toy comes.
    syncBall(t, dt);
    if (t.t > 2.4) {
      t.state = 'rest';
      t.restT = 0;
      g.rest.push(t);
      g.toy = null;
      g.nextSpawnAt = K.elapsed + (K.reward.stars >= 5 ? 2.2 : 0.9);
    }
    return;
  }
  const fadeStart = end - 0.5;
  if (t.t > fadeStart) t.root.scale.setScalar(t.scale * Math.max(0.001, 1 - (t.t - fadeStart) / 0.5));
  if (t.t > end) {
    removeToy();
    g.nextSpawnAt = K.elapsed + (K.reward.stars >= 5 ? 2.2 : 0.9);
  }
}

// ---------------------------------------------------------------- AR floor
function xrFrame(frame) {
  const src = K.xr.hitTestSource;
  if (!src) return;
  const results = frame.getHitTestResults(src);
  const pose = results.length ? results[0].getPose(K.xr.referenceSpace) : null;
  // Only accept surfaces that face up (floor, table), not walls.
  if (pose && pose.transform.matrix[5] > 0.85) {
    g.reticle.matrix.fromArray(pose.transform.matrix);
    g.lastHit.setFromMatrixPosition(g.reticle.matrix);
    g.lastHitTime = performance.now();
    if (!g.floorFound) {
      g.reticle.visible = true;
      if (++g.stableFrames > 15) {
        g.floorFound = true;
        setFloor(g.lastHit.y);
        g.reticle.visible = false;
        K.hud.hint(false);
        g.nextSpawnAt = K.elapsed + 0.3;
      }
    }
  } else if (!g.floorFound) {
    g.reticle.visible = false;
    g.stableFrames = 0;
  }
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'toy-hunt',
  title: 'Cars & Balls', // translations: web/lang/<code>.js games['toy-hunt'].title
  icon: '🚗',
  art: new URL('./card.svg', import.meta.url).href, // start-screen picture (else the icon)
  cardColor: '#e8f3ff',             // soft card color on the start screen
  setup: 'phone-ar',          // phone AR, with a camera-picture fallback (also on a PC)
  ageMin: 2,
  voiceClips: [
    'car', 'ball', 'where', 'red', 'blue', 'yellow', 'green', // word texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['toy-hunt'].opt.<key>
    { key: 'cars',  type: 'checkbox', icon: '🚗', default: true },
    { key: 'balls', type: 'checkbox', icon: '⚽', default: true },
    {
      key: 'useXR', type: 'checkbox', icon: '📷', default: true,
      note: (kit) => kit.t(kit.xr.supported ? 'games.toy-hunt.xrYes' : 'games.toy-hunt.xrNo'),
    },
  ],

  // Short status under the game button on the start screen.
  status: (kit) => kit.t(kit.xr.supported && kit.settings.useXR ? 'ui.statusAR' : 'ui.statusCam'),
  debug: g,

  async start(kit) {
    K = kit;
    Object.assign(g, {
      mode: null, floorY: 0, floorFound: false, stableFrames: 0, toy: null,
      nextSpawnAt: 0.6, lastColor: null, lastNudgeAt: -10, lastHitTime: -1e9, rest: [],
    });
    buildWorld();
    kit.fx.defaults = { size: 1, floor: 0 };
    g.reticle = new THREE.Mesh(
      new THREE.RingGeometry(0.1, 0.14, 40).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.85 }),
    );
    g.reticle.matrixAutoUpdate = false;
    g.reticle.visible = false;
    kit.scene.add(g.reticle);

    if (kit.xr.supported && kit.settings.useXR) {
      try {
        await kit.xr.start();
        g.mode = 'xr';
        kit.hud.hint(true, HINT);
        return;
      } catch (e) {
        console.warn('[toy-hunt] could not start AR, using camera mode', e);
      }
    }
    // Camera mode: do not wait for the camera permission. The game starts on
    // the cartoon background and the camera picture appears when it is allowed.
    document.documentElement.requestFullscreen?.().catch(() => {});
    const cam = kit.camera;
    cam.fov = 60;
    cam.aspect = window.innerWidth / window.innerHeight;
    cam.updateProjectionMatrix();
    cam.position.set(0, 1.1, 0);
    cam.lookAt(0, 0, -1.6);
    cam.updateMatrixWorld();
    setFloor(0);
    g.floorFound = true;
    g.mode = 'cam';
    kit.video.open({ facing: 'environment', mirror: false });
  },

  update(dt, kit, frame) {
    if (frame && g.mode === 'xr') xrFrame(frame);
    if (g.world) stepWorld(g.world, dt);
    updateRest(dt);
    if (g.toy) updateToy(g.toy, dt);
    else if (g.floorFound && kit.elapsed >= g.nextSpawnAt) spawnToy();
  },

  // Every tap (finger, mouse, or AR screen tap) comes here with a 3D ray.
  onTouch(touch, kit) {
    const ray = touch.ray;
    if (!ray) return;
    kit.sound.unlock();
    const t = g.toy;
    if (t && (t.state === 'idle' || t.state === 'spawn')) {
      const center = new THREE.Vector3();
      t.body.getWorldPosition(center);
      center.y += t.radius * 0.6 * t.scale;
      const r = 0.3 * t.scale; // generous: small fingers miss a lot
      if (ray.distanceSqToPoint(center) < r * r) {
        hitToy(t);
        return;
      }
    }
    // Missed: sparkle where the finger touched, and the toy says "I'm here!"
    if (ray.direction.y < -0.01) {
      const k = (g.floorY - ray.origin.y) / ray.direction.y;
      if (k > 0 && k < 10) {
        const p = ray.origin.clone().addScaledVector(ray.direction, k);
        p.y += 0.02;
        kit.fx.burst(p, { n: 8, power: 0.35 });
      }
    }
    kit.sound.blip();
    if (t && t.state === 'idle' && kit.elapsed - g.lastNudgeAt > 1.5) {
      nudgeToy(t, kit.elapsed - kit.voice.lastAt > 3);
    }
  },

  // The play-time limit ends the session only between toys.
  canEnd: () => !g.toy,

  celebrateAt(kit) {
    const p = camPos().addScaledVector(camForwardFlat(), 1.1);
    p.y = g.floorY + 0.1;
    return p;
  },

  stop(kit) {
    removeToy();
    for (const t of g.rest) { K.scene.remove(t.root); disposeTree(t.root); }
    g.rest = [];
    clearWorld(g.world);
    g.world = null;
    g.floorBody = null;
    if (g.reticle) {
      kit.scene.remove(g.reticle);
      disposeTree(g.reticle);
      g.reticle = null;
    }
    g.mode = null;
  },
};
