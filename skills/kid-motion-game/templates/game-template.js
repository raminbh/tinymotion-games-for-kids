// __TITLE_EN__: __ONE_LINE_IDEA__
//
// Languages: this file has NO text for people. The title, the parent hint, the option
// labels and the voice words are in web/lang/<code>.js (en.js is the master file):
//   games['__ID__'] = { title, hint, opt: { <optionKey>: label } }   and   words: { <key>: text }
//
// TEMPLATE: a minimal, working TV + camera ("mirror") game for the kit.
// The child sees himself like in a mirror. A big friendly ball floats in the
// air. He touches it (hand, foot, motion, or a parent tap): it bounces, confetti
// flies, the parent's voice says the color, and he gets a star. Then the ball
// moves to a new place. After PROMPT_AFTER seconds without a touch, the ball
// wiggles and the voice asks "where is it?".
//
// To make a new game: copy this file to web/games/<id>/game.js, replace every
// __PLACEHOLDER__, change the scene and the rules. Keep the structure:
// state in `g`, layout() in world units from kit.view.bounds, buildScene() /
// destroyScene(), hit zones in screen pixels, stop() removes everything.

import * as THREE from 'three';
import { COLORS, makeBall, disposeTree } from '../../kit/toys.js';
import { popIn } from '../../kit/anim.js';   // also: createBlink, squash, spring, ease

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const TOUCH_COOLDOWN = 1.2;   // s between two successes (a toddler hand stays in the zone)
const PROMPT_AFTER = 9;       // s without a success -> invite the child
const MOVE_AFTER = 1.0;       // s after a success -> the target moves to a new place

const HINT = {
  icon: '📺',
  middle: true,
  textKey: 'hint',       // web/lang/<code>.js games['__ID__'].hint
};

let K = null;           // the kit, set in start()
const g = {
  root: null,           // everything this game added to the scene
  target: null,         // { root, color, home: Vector3, t, bounce, wiggle }
  lastHit: -10,         // kit.elapsed of the last success
  lastPrompt: 0,        // kit.elapsed of the last prompt or success
  moveAt: 0,            // kit.elapsed when the target moves (0 = not planned)
  hintUntil: 0,
  L: null,              // layout numbers (world units)
};

// ---------------------------------------------------------------- layout + scene
function layout() {
  const B = K.view.bounds;
  // Sizes relative to the visible plane, so the game works on any screen.
  const ballR = Math.min(0.11 * B.height, 0.08 * B.width);
  return {
    B,
    ballR,
    // The target stays in the upper 2/3 (reachable with a raised hand) and away from the edges.
    minX: B.left + 0.15 * B.width, maxX: B.right - 0.15 * B.width,
    minY: B.bottom + 0.35 * B.height, maxY: B.top - 0.22 * B.height,
  };
}

function buildScene() {
  const L = (g.L = layout());
  g.root = new THREE.Group();
  K.scene.add(g.root);
  K.fx.defaults = { size: L.ballR * 3, floor: L.B.bottom };
  newTarget();
}

function destroyScene() {
  if (!g.root) return;
  K.scene.remove(g.root);
  disposeTree(g.root);
  g.root = null;
  g.target = null;
}

function newTarget() {
  const L = g.L;
  if (g.target) { g.root.remove(g.target.root); disposeTree(g.target.root); }
  const color = pick(COLORS.filter((c) => c.key !== g.target?.color));
  const toy = makeBall(color.hex);             // { body, ball, radius }; built in meters, sits on y = 0
  toy.ball.position.y = 0;                     // center the ball on the group origin
  const root = toy.body;
  root.scale.setScalar(L.ballR / toy.radius);
  const home = new THREE.Vector3(rand(L.minX, L.maxX), rand(L.minY, L.maxY), 0.3);
  root.position.copy(home);
  g.root.add(root);
  g.target = { root, color: color.key, home, k: L.ballR / toy.radius, t: 0, bounce: -1, wiggle: -1 };
  K.sound.pop();
}

// Screen circle where a touch counts. Much bigger than the drawing (toddler rule 1).
function targetZone() {
  const t = g.target;
  const p = K.view.toScreen(t.root.position);
  const rPx = g.L.ballR * K.view.pxPerUnit();
  return { x: p.x, y: p.y, r: Math.max(rPx * 1.8, window.innerHeight * 0.12) };
}

// ---------------------------------------------------------------- rules
function success(kit) {
  const t = g.target;
  g.lastHit = kit.elapsed;
  g.lastPrompt = kit.elapsed;
  g.moveAt = kit.elapsed + MOVE_AFTER;
  t.bounce = 0;
  kit.sound.boing();
  kit.fx.burst(t.root.position.clone(), { n: 40, hex: COLORS.find((c) => c.key === t.color).hex, power: 0.9 });
  kit.voice.say(kit.voice.phrase('thingColor', { thing: 'ball', color: t.color })); // word order per language
  kit.reward.star();
}

function animateTarget(dt) {
  const t = g.target;
  if (!t) return;
  t.t += dt;
  let y = t.home.y + Math.sin(t.t * 2) * g.L.ballR * 0.12;   // gentle float
  let s = 1;
  if (t.bounce >= 0) {
    t.bounce += dt;
    y += Math.sin(Math.min(t.bounce / 0.6, 1) * Math.PI) * g.L.ballR * 1.2;
    s = 1 + Math.sin(Math.min(t.bounce / 0.3, 1) * Math.PI) * 0.15;
    if (t.bounce > 0.6) t.bounce = -1;
  }
  let rz = 0;
  if (t.wiggle >= 0) {
    t.wiggle += dt;
    rz = Math.sin(t.wiggle * 20) * 0.3 * (1 - t.wiggle / 0.8);
    s += 0.1;
    if (t.wiggle > 0.8) t.wiggle = -1;
  }
  s *= popIn(t.t);                               // a new target pops in (overshoots a little)
  t.root.position.set(t.home.x, y, t.home.z);
  t.root.rotation.z = rz;
  t.root.scale.setScalar(t.k * s);
}

// ---------------------------------------------------------------- plugin
export default {
  id: '__ID__',                                  // = folder name
  title: '__TITLE_EN__',                         // translations: web/lang/<code>.js games['__ID__'].title
  icon: '__ICON__',
  // art: new URL('./card.svg', import.meta.url).href, // optional drawn start-screen picture (200 x 160 SVG)
  // cardColor: '#e9fbef',                          // optional soft card color
  setup: 'mirror',                               // TV + camera (taps also work on any screen)
  ageMin: 2,
  voiceClips: [                                  // reuse existing keys; add new ones only if needed
    'ball', 'where', 'red', 'blue', 'yellow', 'green', // texts: web/lang/<code>.js words
  ],
  options: [
    // { key: '__PREFIX__Something', type: 'checkbox', icon: '🙂', default: true },
    //   label: web/lang/<code>.js games['__ID__'].opt.__PREFIX__Something
    // { key: '__PREFIX__Speed', type: 'select', icon: '🐢', default: 1, choices: [{ value: 1 }, { value: 2 }] },
    //   labels: opt.__PREFIX__Speed, opt.__PREFIX__Speed_1, opt.__PREFIX__Speed_2
  ],
  status: (kit) => kit.t('ui.statusTV'),
  celebrateDelay: 1400,
  debug: g,                                      // browser tests: __app.games.find(x => x.id === '__ID__').debug

  start(kit) {
    K = kit;
    document.documentElement.requestFullscreen?.().catch(() => {});
    try { screen.orientation?.lock?.('landscape').catch(() => {}); } catch { /* not supported */ }
    kit.view.setup();
    Object.assign(g, { lastHit: -10, lastPrompt: 0, moveAt: 0, hintUntil: 10 });
    buildScene();
    kit.startTracking();
    kit.hud.hint(true, HINT);
    kit.delay(() => { if (g.target) kit.voice.say(kit.voice.phrase('askWhere', { thing: 'ball' })); }, 1200);
  },

  update(dt, kit) {
    // Hide the parent hint when the child is seen (or after 10 s).
    if (g.hintUntil && (kit.elapsed > g.hintUntil || kit.body.seenFor > 1.5)) {
      g.hintUntil = 0;
      kit.hud.hint(false);
    }

    if (g.moveAt && kit.elapsed > g.moveAt) { g.moveAt = 0; newTarget(); }

    // Touch: hands and feet, motion, or a parent tap. Call every frame, use a cooldown.
    if (g.target && !g.moveAt && kit.elapsed - g.lastHit > TOUCH_COOLDOWN) {
      const z = targetZone();
      if (kit.input.hitCircle(z.x, z.y, z.r)) success(kit);
    }

    // Invite the child after a quiet time: wiggle + voice.
    if (g.target && kit.elapsed - g.lastPrompt > PROMPT_AFTER) {
      g.lastPrompt = kit.elapsed;
      g.target.wiggle = 0;
      kit.sound.blip();
      kit.voice.say(kit.voice.phrase('askWhere', { thing: 'ball' }));
    }

    animateTarget(dt);
  },

  // A tap that missed every zone: a small sparkle, never a "wrong" sound.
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

  celebrateAt: () => (g.target ? g.target.root.position.clone() : new THREE.Vector3(0, 0, 0.5)),

  stop(kit) {
    destroyScene();
    kit.hud.hint(false);
    try { screen.orientation?.unlock?.(); } catch { /* not supported */ }
  },
};
