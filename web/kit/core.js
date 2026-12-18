// The kit core: one three.js renderer, the animation loop, settings, rewards,
// the play-time limit, and the life cycle of the active game plugin.
//
// A game plugin is a plain object (see games/README.md):
//   { id, title, icon, setup, voiceClips, options, start(kit), update(dt, kit, frame),
//     onTouch(touch, kit), stop(kit), resize?(kit), canEnd?(kit), celebrateAt?(kit) }

import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { Sound } from './audio.js';
import { Voice } from './voice.js';
import { I18n } from './i18n.js';
import { Hud, longPress } from './hud.js';
import { createFx } from './fx.js';
import { createView } from './view.js';
import { Video } from './camera.js';
import { createInput } from './input.js';
import { Pose } from './tracking/pose.js';
import { createHandMarks } from './marks.js';
import { createHolds } from './hold.js';
import { createGoodbye } from './goodbye.js';

const $ = (id) => document.getElementById(id);

// ---------------------------------------------------------------- settings
const SETTINGS_KEY = 'mashin-settings';
const BASE_DEFAULTS = {
  minutes: 10,          // play-time limit, 0 = no limit
  camFacing: 'user',    // camera for TV games: 'user' (front) | 'environment' (back)
  detect: 'both',       // 'both' (body + motion) | 'body' | 'motion'
  showPoints: false,    // debug overlay with tracking points
  trackQuality: 'full', // body tracking model: 'full' (accurate) | 'lite' (fast)
  oneChild: true,       // follow one child; other people do not touch the game
  together: false,      // play with a parent: everybody's hands count, walking and steering follow the child
  handMarks: true,      // glowing mittens on the hands in mirror games (a game can turn them off)
  camSoft: false,       // soft frame + calmer camera picture (costs FPS on weak devices)
  smoothing: 'oneeuro', // 'oneeuro' | 'simple' (old smoothing; console only, for comparison)
  voiceLang: I18n.voice, // what the child hears (lang/index.js has the first-run default)
  uiLang: I18n.ui,       // what the parent reads
};
export const settings = (() => {
  try { return { ...BASE_DEFAULTS, ...JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}') }; }
  catch { return { ...BASE_DEFAULTS }; }
})();
I18n.use({ voice: settings.voiceLang, ui: settings.uiLang });

export function saveSettings() {
  try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* private mode */ }
}
// Add a game's option defaults (keeps values the parent already saved).
export function addOptionDefaults(options = []) {
  for (const o of options) if (!(o.key in settings)) settings[o.key] = o.default;
}

// ---------------------------------------------------------------- three.js
const MAX_PIXEL_RATIO = 2;
// powerPreference asks for the fast (discrete) GPU on dual-GPU computers.
// Browsers may ignore it; on Windows, Chrome mostly follows the Windows
// graphics setting for chrome.exe. The GPU really used is in gpuName.
const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
const gpuName = (() => {
  const gl = renderer.getContext();
  const ext = gl.getExtension('WEBGL_debug_renderer_info');
  const full = String(ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
  console.info(`[core] GPU: ${full}`);
  // "ANGLE (NVIDIA, NVIDIA GeForce RTX 4060 ...)" -> "NVIDIA GeForce RTX 4060 ..."
  const m = full.match(/ANGLE \([^,]+, (.+?)(?: \(0x| Direct3D| OpenGL| Vulkan|,|\)$)/);
  return (m ? m[1] : full).trim().slice(0, 40);
})();
renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.xr.enabled = true;
$('stage').appendChild(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.01, 40);

// Light. Toy look: strong, clear colors. No tone mapping (it turns bright
// yellow into cream and dims the traffic lamps); soft studio reflections for
// shine instead. The ground light is warm: a bluish one made yellow look olive.
const ENV_STRENGTH = 0.45;
scene.add(new THREE.HemisphereLight(0xffffff, 0xd8c8b0, 1.3));
const sun = new THREE.DirectionalLight(0xffffff, 1.9);
sun.position.set(1, 3, 2);
scene.add(sun);
scene.environment = studioReflections(ENV_STRENGTH);

// A built-in studio room (no download) as a reflection map, dimmed to `k`.
function studioReflections(k) {
  const room = new RoomEnvironment(renderer);
  room.traverse((o) => {
    if (o.isLight) o.intensity *= k;
    if (o.material?.color) o.material.color.multiplyScalar(k);
  });
  const pmrem = new THREE.PMREMGenerator(renderer);
  const tex = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => { o.geometry?.dispose(); o.material?.dispose(); });
  pmrem.dispose();
  return tex;
}

const raycaster = new THREE.Raycaster();
const clock = new THREE.Clock();
const fx = createFx(scene);
const view = createView(camera);
const input = createInput(settings);
const marks = createHandMarks(scene, view);
const holds = createHolds(scene, view, input);
const goodbye = createGoodbye(scene, view);
const debugCanvas = $('debug');

// Automatic resolution: when drawing alone stays under LOW_FPS for LOW_SECS,
// draw with fewer pixels (pixel ratio -0.25, not below 1). Reset when a game stops.
// Only frames without a tracking update count: a slow detection is not a
// drawing problem, and fewer pixels would not help it.
const LOW_FPS = 28;
const LOW_SECS = 3;
const perf = { t: 0, fps: 60, drawMs: 0, lowFor: 0, lastStart: 0, lastTracked: false };
function adaptResolution(now, tracked) {
  const frameMs = now - perf.lastStart;
  if (perf.lastStart && !perf.lastTracked && frameMs < 500) {
    perf.drawMs = perf.drawMs ? perf.drawMs + 0.1 * (frameMs - perf.drawMs) : frameMs;
  }
  perf.lastStart = now;
  perf.lastTracked = tracked;
  if (now - perf.t < 1000 || !perf.drawMs) return;
  perf.t = now;
  perf.fps = 1000 / perf.drawMs;
  // Not in the first seconds of a game: models and textures are still loading.
  if (!state.running || renderer.xr.isPresenting || kit.elapsed < 5 || Pose.status === 'loading') { perf.lowFor = 0; return; }
  perf.lowFor = perf.fps < LOW_FPS ? perf.lowFor + 1 : 0;
  const pr = renderer.getPixelRatio();
  if (perf.lowFor >= LOW_SECS && pr > 1) {
    const next = Math.max(1, pr - 0.25);
    console.info(`[core] drawing at ${perf.fps.toFixed(0)} fps: pixel ratio ${pr} -> ${next}`);
    renderer.setPixelRatio(next);
    perf.lowFor = 0;
  }
}

// ---------------------------------------------------------------- state
const state = {
  game: null,
  running: false,
  ended: false,
  stars: 0,
  wakeLock: null,
  lastVoiceAt: -10,
};

// The next game shares the same kit, so checking kit.running alone cannot
// distinguish a delayed action from an earlier game.
const gameTimers = new Set();
function delay(fn, ms) {
  const timer = setTimeout(() => {
    gameTimers.delete(timer);
    fn();
  }, ms);
  gameTimers.add(timer);
}

function clearGameTimers() {
  for (const timer of gameTimers) clearTimeout(timer);
  gameTimers.clear();
}

// ---------------------------------------------------------------- WebXR (phone AR)
const xr = {
  supported: false,
  session: null,
  hitTestSource: null,
  // Start an immersive-ar session with hit-test. The HUD is the DOM overlay.
  async start() {
    const session = await navigator.xr.requestSession('immersive-ar', {
      requiredFeatures: ['hit-test'],
      optionalFeatures: ['dom-overlay'],
      domOverlay: { root: $('hud') },
    });
    renderer.xr.setReferenceSpaceType('local');
    await renderer.xr.setSession(session);
    xr.session = session;
    const viewer = await session.requestReferenceSpace('viewer');
    xr.hitTestSource = await session.requestHitTestSource({ space: viewer });
    session.addEventListener('end', () => {
      xr.hitTestSource = null;
      xr.session = null;
      stopGame();
    });
  },
  get referenceSpace() { return renderer.xr.getReferenceSpace(); },
};

// ---------------------------------------------------------------- rewards
function star() {
  if (!state.running) return;
  state.stars = Math.min(state.stars + 1, 5);
  Hud.renderStars(state.stars, true);
  if (navigator.vibrate) navigator.vibrate(40);
  if (state.stars >= 5) delay(celebrate, state.game?.celebrateDelay ?? 1700);
}

function celebrate() {
  if (!state.running || state.ended) return;
  const pos = state.game?.celebrateAt?.(kit);
  if (pos) fx.burst(pos, { n: 140, power: 1.3 });
  Sound.fanfare();
  Sound.clap();
  delay(() => say(['bravo']), 300);
  Hud.bigStar();
  delay(() => { state.stars = 0; Hud.renderStars(0, false); }, 1800);
}

function say(keys) {
  state.lastVoiceAt = kit.elapsed;
  return Voice.playSeq(keys);
}

// ---------------------------------------------------------------- the kit object games get
export const kit = {
  THREE,
  renderer,
  scene,
  camera,
  raycaster,
  settings,
  saveSettings,
  sound: Sound,
  voice: {
    say,                                  // say(['red', 'stop']) plays clips in order
    cancel: () => Voice.cancel(),
    has: (key) => Voice.has(key),
    // Word keys in the word order of the voice language:
    // say(phrase('thingColor', { thing: 'car', color: 'red' })) → car red (fa) / red car (en)
    phrase: (name, slots) => I18n.phrase(name, slots),
    get lastAt() { return state.lastVoiceAt; }, // kit.elapsed when the voice last spoke
  },
  reward: {
    star,                                 // +1 star; 5 stars = automatic celebration
    celebrate,
    get stars() { return state.stars; },
  },
  fx,                                     // fx.burst(pos, {n, hex, power, size, floor})
  // Parent hint. { icon, textKey: 'hint' } shows the game's hint text from lang/*.js
  // (menu language, plus the voice language when it is different).
  hud: {
    hint: (on, content) => Hud.hint(on, content?.textKey
      ? { ...content, text: I18n.both(content.textKey, { game: state.game?.id }) } : content),
  },
  // Text in the menu language. Inside a game, t('hint') reads games.<id>.hint; t('ui.done') reads ui.done.
  t: (key) => I18n.t(key, { game: state.game?.id }),
  i18n: I18n,
  view,                                   // 2.5D mirror view helpers
  video: Video,                           // camera video (open/close, mapping)
  input,                                  // hitCircle(), motionIn(), body
  // Hold to select: a ring fills while a hand stays on the target (taps select at once).
  // kit.hold(key, x, y, r, { seconds, hex, kinds, motion }) -> { done, progress, touch }
  hold: (key, x, y, r, opts) => holds.hold(key, x, y, r, opts),
  get body() { return input.body; },
  xr,
  delay,
  elapsed: 0,
  get running() { return state.running && !state.ended; },
  // Open the camera for a TV game and start tracking (does not wait for permission).
  startTracking() {
    Video.open({ facing: settings.camFacing, mirror: settings.camFacing === 'user' })
      .then((ok) => { if (ok && state.running) input.start(); });
  },
  exit: () => exitGame(),
};

// ---------------------------------------------------------------- life cycle
export async function startGame(game) {
  if (state.running) stopGame();
  state.game = game;
  state.running = true;
  state.ended = false;
  state.stars = 0;
  kit.elapsed = 0;
  goodbye.hide();
  holds.clear();
  Hud.renderStars(0, false);
  Hud.bye(false);
  Hud.hint(false);
  $('start').hidden = true;
  document.body.classList.toggle('cam-soft', !!settings.camSoft);
  Hud.show(true);
  requestWakeLock();
  try {
    await game.start(kit);
  } catch (e) {
    console.error('[core] game failed to start', e);
    stopGame();
  }
}

export function stopGame() {
  clearGameTimers();
  const game = state.game;
  state.running = false;
  state.ended = false;
  if (game) {
    try { game.stop(kit); } catch (e) { console.warn('[core] game stop failed', e); }
  }
  state.game = null;
  fx.clear();
  holds.clear();
  marks.hideAll();
  goodbye.hide();
  Voice.cancel();
  input.stop();
  Video.close();
  input.drawDebug(debugCanvas);
  Hud.hint(false);
  Hud.bye(false);
  Hud.show(false);
  $('start').hidden = false;
  if (state.wakeLock) { state.wakeLock.release().catch(() => {}); state.wakeLock = null; }
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, MAX_PIXEL_RATIO));
  perf.lowFor = 0;
  onResize();
}

function exitGame() {
  if (xr.session) xr.session.end();
  else stopGame();
}

// End of the round: the robot waves and the voice says "bye", then the goodbye screen.
const BYE_SCREEN_AFTER = 4000;   // ms the waving robot shows before the goodbye screen
function endSession() {
  clearGameTimers();
  state.ended = true;
  delay(() => say(['bye']), 400);
  if (renderer.xr.isPresenting) { Hud.bye(true); return; }
  goodbye.show().then((ok) => {
    if (!state.ended || !state.running) { goodbye.hide(); return; }
    if (ok) delay(() => Hud.bye(true), BYE_SCREEN_AFTER);
    else Hud.bye(true);
  });
}

async function requestWakeLock() {
  try { state.wakeLock = await navigator.wakeLock?.request('screen'); } catch { /* not critical */ }
}

// ---------------------------------------------------------------- input
renderer.domElement.addEventListener('pointerdown', (e) => {
  if (!state.running || state.ended || renderer.xr.isPresenting) return;
  Sound.unlock();
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  input.addTap({ x: e.clientX, y: e.clientY, kind: 'tap', source: 'pointer', ray: raycaster.ray.clone() });
});

const controller = renderer.xr.getController(0);
controller.addEventListener('select', () => {
  if (!state.running || state.ended) return;
  const m = new THREE.Matrix4().extractRotation(controller.matrixWorld);
  const ray = new THREE.Ray();
  ray.origin.setFromMatrixPosition(controller.matrixWorld);
  ray.direction.set(0, 0, -1).applyMatrix4(m);
  input.addTap({ x: NaN, y: NaN, kind: 'tap', source: 'xr', ray });
});
scene.add(controller);

// Taps on overlay buttons must not also count as taps in the AR scene.
document.querySelectorAll('#hud button').forEach((b) =>
  b.addEventListener('beforexrselect', (e) => e.preventDefault()),
);

longPress($('exitBtn'), 1200, exitGame);

// ---------------------------------------------------------------- loop
function animate(time, frame) {
  const dt = Math.min(clock.getDelta(), 0.05);
  const start = performance.now();
  let tracked = false;
  const game = state.game;
  if (state.running && !state.ended && game) {
    kit.elapsed += dt;
    tracked = input.tick(performance.now());
    holds.begin(dt);
    game.update?.(dt, kit, frame);
    for (const t of input.takeUnusedTaps()) game.onTouch?.(t, kit);
    const limit = settings.minutes * 60;
    if (limit > 0 && kit.elapsed > limit && (game.canEnd?.(kit) ?? true)) endSession();
  } else {
    input.takeUnusedTaps();
  }
  fx.update(dt);
  holds.frame(dt);
  const showMarks = state.running && !state.ended && game?.setup === 'mirror' && game.handMarks !== false
    && settings.handMarks !== false && !renderer.xr.isPresenting;
  marks.update(dt, showMarks ? input.body : null);
  goodbye.update(dt);
  adaptResolution(start, tracked);
  input.drawDebug(debugCanvas, `drawing ${perf.fps.toFixed(0)} fps | pixel ratio ${renderer.getPixelRatio()} | ${gpuName}`);
  renderer.render(scene, camera);
}
renderer.setAnimationLoop(animate);

function onResize() {
  if (renderer.xr.isPresenting) return;
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (state.running && state.game?.resize) state.game.resize(kit);
}
window.addEventListener('resize', onResize);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) Voice.cancel();
  else if (state.running) requestWakeLock();
});

export async function detectXR() {
  try {
    xr.supported = !!(navigator.xr && (await navigator.xr.isSessionSupported('immersive-ar')));
  } catch {
    xr.supported = false;
  }
  return xr.supported;
}

// Debug hook for desktop testing.
window.__kit = kit;
window.__state = state;
