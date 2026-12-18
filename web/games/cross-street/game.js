// Cross the Street, game B: red light, green light.
//
// TV + camera game. A road with a zebra crossing runs down the middle of the
// screen. The child is the walker: he stands on one side of the room.
//   RED (6–8 s): cars drive. "red! stop!". If he waits on the sidewalk: a star.
//   YELLOW (2 s): "yellow... ready!". Cars stop before the crossing.
//   GREEN: "green! go!". A big star waits on the other side. He walks across the
//   room; when his body reaches the other sidewalk: star + "well done!". Next round
//   he crosses back.
// Safety rule: if he steps onto the road on red, every car stops at once
// (soft brake) and the voice says "stop! red!". Never a crash, never a fail.
//
// Detection: body center x (hips, else shoulders, else motion). Parent taps
// always help: tap the light to skip red, tap the far side to finish a crossing.

import * as THREE from 'three';
import { COLORS, makeCar, disposeTree } from '../../kit/toys.js';
import { buildTrafficLight, showLamp, animateLamps, disposeGroup, LAMP_HEX } from '../../kit/lights.js';
import { createBlink, popIn } from '../../kit/anim.js';
import { makeRoad } from '../../kit/street.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const YELLOW_TIME = 2;       // s
const DONE_TIME = 1.6;       // s of celebration after a crossing, then red again
const PROMPT_AFTER = 8;      // s on green without arriving -> "go!" again
const WARN_EVERY = 5;        // s between "stop! red!" warnings
const STILL_TIME = 2.5;      // s standing still on red = a star
const STILL_MOVE = 0.03;     // "still" = body center moves less than 3% of the screen width

const HINT = {
  icon: '🚸',
  middle: true,
  textKey: 'hint',       // text in web/lang/<code>.js: games['cross-street'].hint
};

let K = null;
const g = {
  root: null,          // road, zebra, light
  lamps: {},
  star: null,          // target marker { mesh, side, wiggle }
  arrows: null,        // chevrons on the zebra (green only)
  cars: [],
  L: null,
  phase: 'red',        // red | yellow | green | done
  phaseT: 0,
  redTime: 7,
  side: null,          // where the child is: left | right | road | null (not seen)
  sideAt: -99,         // kit.elapsed when the body center was last seen
  target: 'right',     // the sidewalk he walks to on green
  intruding: false,
  lastWarn: -99,
  lastPrompt: 0,
  still: null,         // { x, t } reference for "standing still"
  praised: false,
  nextCarAt: 0,
  hintUntil: 0,
};

// ---------------------------------------------------------------- layout + scene
function layout() {
  const B = K.view.bounds;
  const H = B.height, W = B.width;
  const roadW = Math.min(Math.max(0.28 * W, 0.4 * H), 0.4 * W);
  const lampR = Math.min(0.07 * H, 0.05 * W);
  const step = 2.4 * lampR;
  const housingH = lampR * 2.7;
  const lightY = B.top - housingH / 2 - 0.11 * H;   // below the star bar
  const roadTop = lightY - housingH / 2 - 0.02 * H;
  const zebraY = B.bottom + 0.3 * H;
  const zebraH = 0.17 * H;
  const carS = Math.min((0.55 * roadW) / 0.2, (0.2 * H) / 0.34);
  return {
    B, roadW, lampR, step, lightY, roadTop, zebraY, zebraH, carS,
    stopY: zebraY + zebraH / 2 + 0.12,       // car fronts stop here
    carH: 0.34 * carS,                        // visible car height at full size
    vmax: 0.3 * H,
    sideX: roadW / 2 + (W / 2 - roadW / 2) / 2,  // middle of a sidewalk
  };
}

function buildScene() {
  const L = (g.L = layout());
  const B = L.B;
  const root = new THREE.Group();
  const basic = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false });
  const plane = (w, h, mat, x, y, z, order) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    m.position.set(x, y, z);
    m.renderOrder = order;
    root.add(m);
    return m;
  };

  // Road (semi-transparent so the child still sees himself) and curbs.
  const roadLen = L.roadTop - B.bottom + 0.5;
  const roadMidY = (L.roadTop + B.bottom - 0.5) / 2;
  const road = makeRoad({ vertical: true, length: roadLen, width: L.roadW, curb: L.roadW * 0.035, opacity: 0.8 });
  road.position.set(0, roadMidY, -0.6);
  root.add(road);
  // Zebra: bars along the road, side by side across it.
  const bars = 6;
  const bw = (L.roadW * 0.86) / (bars * 2 - 1);
  for (let i = 0; i < bars; i++) {
    plane(bw, L.zebraH, basic(0xffffff, 0.92), -L.roadW * 0.43 + bw / 2 + i * 2 * bw, L.zebraY, -0.5, -2);
  }
  // Stop line
  plane(L.roadW * 0.86, 0.1, basic(0xffffff, 0.95), 0, L.stopY - 0.06, -0.5, -2);

  // Traffic light above the road (red left, yellow middle, green right, like game A).
  const light = buildTrafficLight({ y: L.lightY, lampR: L.lampR, step: L.step, cableTop: B.top });
  root.add(light.root);
  g.lamps = light.lamps;

  // Chevrons on the zebra that point to the target side (shown on green).
  const arrows = new THREE.Group();
  const chev = new THREE.Shape();
  const a = L.zebraH * 0.32;
  chev.moveTo(-a * 0.5, a); chev.lineTo(a * 0.5, 0); chev.lineTo(-a * 0.5, -a);
  chev.lineTo(-a * 0.15, -a); chev.lineTo(a * 0.85, 0); chev.lineTo(-a * 0.15, a);
  const chevGeo = new THREE.ShapeGeometry(chev);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(chevGeo, basic(0x2ee05a, 0.95));
    m.position.set((i - 1) * a * 1.3, 0, 0);
    arrows.add(m);
  }
  arrows.position.set(0, L.zebraY, -0.4);
  arrows.visible = false;
  root.add(arrows);
  g.arrows = arrows;

  // The target star on a sidewalk.
  const mesh = new THREE.Mesh(starGeometry(L.lampR * 1.5), new THREE.MeshStandardMaterial({
    color: 0xffd23f, emissive: 0xffb300, emissiveIntensity: 0.55, roughness: 0.35,
  }));
  mesh.visible = false;
  root.add(mesh);
  g.star = { mesh, wiggle: -1 };

  K.scene.add(root);
  g.root = root;
  K.fx.defaults = { size: L.carS * 0.6, floor: B.bottom + 0.05 * B.height };
  showLamp(g.lamps, g.phase === 'done' ? 'green' : g.phase, false);
  placeTarget();
}

function starGeometry(r) {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * 0.48 : r;
    const ang = Math.PI / 2 + (i * Math.PI) / 5;
    const x = Math.cos(ang) * rr, y = Math.sin(ang) * rr;
    if (i === 0) s.moveTo(x, y); else s.lineTo(x, y);
  }
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, { depth: r * 0.25, bevelEnabled: true, bevelSize: r * 0.06, bevelThickness: r * 0.06, bevelSegments: 2 });
  geo.center();
  return geo;
}

function destroyScene() {
  for (const c of g.cars) { K.scene.remove(c.root); disposeTree(c.root); }
  g.cars = [];
  disposeGroup(K.scene, g.root, g.lamps);
  g.root = null;
  g.lamps = {};
  g.star = null;
  g.arrows = null;
}

function placeTarget() {
  const L = g.L;
  if (!g.star) return;
  const s = g.target === 'right' ? 1 : -1;
  g.star.mesh.position.set(s * L.sideX, L.zebraY + 0.12 * L.B.height, 0.4);
  g.arrows.rotation.z = s > 0 ? 0 : Math.PI;
  const show = g.phase === 'green';
  g.star.mesh.visible = show;
  g.arrows.visible = show;
}

// ---------------------------------------------------------------- cars
// Cars drive DOWN the screen, face toward the child, and grow as they come closer.
function depthScale(y) {
  const L = g.L;
  const k = THREE.MathUtils.clamp((L.roadTop - y) / (L.roadTop - L.B.bottom), 0, 1);
  return 0.45 + 0.55 * k;
}

function spawnCar() {
  const L = g.L;
  const color = pick(COLORS);
  const model = makeCar(color.hex);
  const tilt = new THREE.Group();
  tilt.rotation.x = 0.45;                  // see the roof
  tilt.position.y = 0.09;                  // the tilt pushes the front bumper down; lift it back to y = 0
  model.body.rotation.y = -Math.PI / 2;    // the smiling face looks at the child
  tilt.add(model.body);
  const root = new THREE.Group();
  root.add(tilt);
  const y = L.roadTop - L.carH * 0.45;
  root.position.set(0, y, 0.3);
  root.scale.setScalar(0.001);             // pops in (updateCars)
  K.scene.add(root);
  g.cars.push({ root, body: model.body, wheels: model.wheels, eyes: model.eyes, blink: createBlink(), age: 0, y, v: L.vmax * 0.7, stopped: false, honked: true });
}

function carHeight(c) { return g.L.carH * depthScale(c.y); }

function updateCars(dt) {
  const L = g.L;
  const holdAtLine = g.phase !== 'red';     // yellow, green, done: stop before the crossing
  const freeze = g.intruding;               // the child is on the road on red: everybody stops
  g.cars.sort((a, b) => a.y - b.y);         // lowest (front) first
  for (let i = 0; i < g.cars.length; i++) {
    const c = g.cars[i];
    let limit = -Infinity;                  // lowest y the front may reach
    if (holdAtLine && c.y >= L.stopY - 0.05) limit = L.stopY;
    if (i > 0) { const p = g.cars[i - 1]; limit = Math.max(limit, p.y + carHeight(p) * 0.85 + L.carH * 0.12); }
    let want = L.vmax;
    if (limit !== -Infinity) want = Math.max(0, Math.min(L.vmax, (c.y - limit) * 2.2));
    if (freeze) want = 0;
    const prevV = c.v;
    const acc = want > c.v ? L.vmax * 0.9 : L.vmax * (freeze ? 4 : 3.5);
    c.v += Math.sign(want - c.v) * Math.min(Math.abs(want - c.v), acc * dt);
    c.y -= c.v * dt;
    const sc = depthScale(c.y);
    c.root.position.y = c.y;
    c.root.position.z = 0.3 + sc * 0.6;     // closer cars are drawn in front
    c.age += dt;
    c.root.scale.setScalar(L.carS * sc * popIn(c.age));
    for (const w of c.wheels) w.rotation.z -= (c.v / (0.045 * L.carS * sc)) * dt;
    // Nose dips when braking.
    const a = (c.v - prevV) / Math.max(dt, 1e-3);
    c.body.rotation.x += ((a / L.vmax) * 0.05 - c.body.rotation.x) * Math.min(1, dt * 8);
    c.body.position.y = c.v > 0.05 ? Math.abs(Math.sin(K.elapsed * 12 + i)) * 0.008 * Math.min(1, c.v / L.vmax + 0.3) : 0;
    c.blink(c.eyes, dt);
    if (c.v < 0.03) c.stopped = true;
    else if (c.stopped && c.v > 0.2 * L.vmax) {
      c.stopped = false;
      if (!c.honked) { c.honked = true; K.delay(() => K.sound.horn(0.4), i * 240); }
    }
  }
  for (let i = g.cars.length - 1; i >= 0; i--) {
    const c = g.cars[i];
    if (c.y + carHeight(c) < L.B.bottom - 0.2) {
      K.scene.remove(c.root);
      disposeTree(c.root);
      g.cars.splice(i, 1);
    }
  }
  // New cars when there is room at the top (on green they queue at the line and wait for the child).
  const top = g.cars.reduce((m, c) => Math.max(m, c.y), -Infinity);
  if (!freeze && K.elapsed >= g.nextCarAt && g.cars.length < 4 && top < L.roadTop - L.carH * 1.3) {
    spawnCar();
    g.nextCarAt = K.elapsed + rand(1.4, 2.8);
  }
}

// Cars that passed the stop line are still on the crossing or below it.
function crossingClear() {
  return !g.cars.some((c) => c.y < g.L.stopY - 0.05);
}

// ---------------------------------------------------------------- the child
function updateSide() {
  const c = K.body.center;
  // Tracking can drop out for a moment: keep the last side for 1 s.
  if (!c) { if (K.elapsed - g.sideAt > 1) g.side = null; return; }
  g.sideAt = K.elapsed;
  const L = g.L;
  const left = K.view.toScreen(new THREE.Vector3(-L.roadW / 2, L.zebraY, 0)).x;
  const right = K.view.toScreen(new THREE.Vector3(L.roadW / 2, L.zebraY, 0)).x;
  const m = window.innerWidth * 0.02;       // hysteresis
  if (c.x < left - m) g.side = 'left';
  else if (c.x > right + m) g.side = 'right';
  else if (c.x > left + m && c.x < right - m) g.side = 'road';
  else if (!g.side) g.side = 'road';
}

function checkStill(kit) {
  if (g.praised || !kit.settings.csWaitStar || g.phaseT < 2.5) return;
  const c = kit.body.center;
  if (!c || (g.side !== 'left' && g.side !== 'right')) { g.still = null; return; }
  if (!g.still || Math.abs(c.x - g.still.x) > STILL_MOVE * window.innerWidth) {
    g.still = { x: c.x, t: kit.elapsed };
    return;
  }
  if (kit.elapsed - g.still.t > STILL_TIME) {
    g.praised = true;
    kit.reward.star();
    kit.sound.sparkle();
    kit.voice.say(['bravo']);
    kit.fx.burst(kit.view.toWorld(c.x, c.y, 0.5), { n: 24, hex: LAMP_HEX.red, power: 0.6 });
  }
}

// ---------------------------------------------------------------- phases
function setPhase(phase, kit) {
  g.phase = phase;
  g.phaseT = 0;
  const lamp = phase === 'done' ? 'green' : phase;
  showLamp(g.lamps, lamp, true);
  if (phase !== 'done') {
    kit.sound.ding();
    kit.fx.burst(g.lamps[lamp].group.position.clone().setZ(0.5), { n: 30, hex: LAMP_HEX[lamp], power: 0.7 });
  }
  if (phase === 'red') {
    g.redTime = kit.settings.csRedSecs + rand(-1, 1);
    g.praised = false;
    g.still = null;
    for (const c of g.cars) c.honked = false;
    kit.voice.say(['red', 'stop']);
  } else if (phase === 'yellow') {
    kit.voice.say(['yellow', 'ready']);
  } else if (phase === 'green') {
    if (g.side === 'left') g.target = 'right';
    else if (g.side === 'right') g.target = 'left';
    g.lastPrompt = kit.elapsed;
    kit.voice.say(['green', 'go']);
  }
  placeTarget();
}

function arrive(kit) {
  setPhase('done', kit);
  const p = g.star.mesh.position.clone().setZ(0.6);
  kit.fx.burst(p, { n: 60, power: 1 });
  kit.sound.sparkle();
  kit.reward.star();
  kit.voice.say(['bravo']);
  g.star.mesh.visible = false;
  g.arrows.visible = false;
}

function updateMarkers(dt) {
  const t = K.elapsed;
  if (g.star?.mesh.visible) {
    const m = g.star.mesh;
    let s = 1 + Math.sin(t * 5) * 0.08;
    let rz = Math.sin(t * 1.5) * 0.15;
    if (g.star.wiggle >= 0) {
      g.star.wiggle += dt;
      s += 0.25 * Math.sin(Math.min(g.star.wiggle / 0.8, 1) * Math.PI);
      rz += Math.sin(g.star.wiggle * 18) * 0.3;
      if (g.star.wiggle > 0.8) g.star.wiggle = -1;
    }
    m.scale.setScalar(s);
    m.rotation.set(0, Math.sin(t * 2) * 0.4, rz);
  }
  if (g.arrows?.visible) {
    g.arrows.children.forEach((c, i) => {
      const dir = g.target === 'right' ? i : 2 - i;
      c.material.opacity = 0.35 + 0.6 * Math.max(0, Math.sin(t * 6 - dir * 1.2));
    });
  }
}

function lightZone() {
  const p = K.view.toScreen(g.lamps.yellow.group.position);
  const rPx = (g.L.step + g.L.lampR * 1.4) * K.view.pxPerUnit();
  return { x: p.x, y: p.y, r: rPx };
}

function targetZone() {
  const p = K.view.toScreen(g.star.mesh.position);
  return { x: p.x, y: p.y, r: Math.max(window.innerHeight * 0.3, g.L.lampR * 3 * K.view.pxPerUnit()) };
}

// ---------------------------------------------------------------- plugin
export default {
  id: 'cross-street',
  title: 'Cross the Street', // translations: web/lang/<code>.js games['cross-street'].title
  icon: '🚸',
  art: new URL('./card.svg', import.meta.url).href, // start-screen picture (else the icon)
  cardColor: '#fff7e0',             // soft card color on the start screen
  setup: 'mirror',
  ageMin: 2,
  voiceClips: [
    'red', 'yellow', 'green', 'stop', 'go', 'ready', 'bravo', // word texts: web/lang/<code>.js words
  ],
  options: [
    // labels: web/lang/<code>.js games['cross-street'].opt.<key> (choices: <key>_<value>)
    { key: 'csWaitStar', type: 'checkbox', icon: '⭐', default: true },
    { key: 'csRedSecs', type: 'select', icon: '🔴', default: 7, choices: [{ value: 4 }, { value: 7 }, { value: 10 }] },
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1400,

  start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    Object.assign(g, {
      phase: 'red', phaseT: 0, side: null, sideAt: -99, target: 'right', intruding: false, lastWarn: -99,
      lastPrompt: 0, still: null, praised: false, nextCarAt: 0.2, hintUntil: 10,
    });
    kit.settings.csRedSecs = Number(kit.settings.csRedSecs) || 7;
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
    kit.delay(() => { if (g.phase === 'red') setPhase('red', kit); }, 1200);
  },

  update(dt, kit) {
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }
    g.phaseT += dt;
    updateSide();

    // Safety: on the road while the light is not green -> all cars stop.
    const onRoad = g.side === 'road' && (g.phase === 'red' || g.phase === 'yellow');
    if (onRoad && !g.intruding) {
      g.intruding = true;
      if (g.cars.some((c) => c.v > 0.1)) kit.sound.brake(0.6);
    }
    if (!onRoad) g.intruding = false;
    if (g.intruding && kit.elapsed - g.lastWarn > WARN_EVERY) {
      g.lastWarn = kit.elapsed;
      g.lamps.red.wiggle = 0;
      kit.voice.say(['stop', 'red']);
    }

    // Parent help: tap the light to skip red / yellow.
    const lz = lightZone();
    const lightTap = kit.input.hitCircle(lz.x, lz.y, lz.r, { kinds: [], motion: false });

    if (g.phase === 'red') {
      checkStill(kit);
      if (g.phaseT > g.redTime || lightTap) setPhase('yellow', kit);
    } else if (g.phase === 'yellow') {
      if ((g.phaseT > YELLOW_TIME || lightTap) && crossingClear()) setPhase('green', kit);
    } else if (g.phase === 'green') {
      const tz = targetZone();
      const tap = kit.input.hitCircle(tz.x, tz.y, tz.r, { kinds: [], motion: false });
      if (g.side === g.target || tap) arrive(kit);
      else if (kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
        g.lastPrompt = kit.elapsed;
        g.star.wiggle = 0;
        g.lamps.green.wiggle = 0;
        kit.sound.blip();
        kit.voice.say(['go']);
      }
    } else if (g.phase === 'done') {
      if (g.phaseT > DONE_TIME) {
        g.target = g.target === 'right' ? 'left' : 'right';
        setPhase('red', kit);
      }
    }

    animateLamps(g.lamps, g.phase === 'done' ? 'green' : g.phase, kit.elapsed, dt);
    updateMarkers(dt);
    updateCars(dt);
  },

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

  canEnd: () => g.phase === 'red',
  debug: g,                       // for tests in the browser console: __app.games[i].debug
  celebrateAt: () => new THREE.Vector3(0, g.L ? g.L.zebraY + 0.15 * g.L.B.height : 0, 0.8),

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
