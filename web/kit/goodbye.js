// End of the round: when the play time is over, the friendly robot (the same
// local model as the Football keepers) pops up in front of the child and waves,
// and the parent's voice says "bye". Then the calm goodbye screen comes.
// Works with any camera a game sets. Not in phone AR (the core skips it there).

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';

const MODEL_URL = new URL('../models/robot/RobotExpressive.glb', import.meta.url).href;
const DIST = 7;             // units in front of the camera
const HEIGHT = 0.5;         // share of the screen height
const WAVE_EVERY = 2.6;     // s between two waves
const COLOR = 0xffc93c;     // a warm yellow robot

let gltfPromise = null;
function loadRobot() {
  gltfPromise ??= new GLTFLoader().loadAsync(MODEL_URL).catch((e) => { gltfPromise = null; throw e; });
  return gltfPromise;
}

const popIn = (t) => {
  const k = Math.min(t / 0.5, 1);
  const c1 = 1.70158, c3 = c1 + 1;
  return Math.max(0.001, 1 + c3 * (k - 1) ** 3 + c1 * (k - 1) ** 2);   // ease out back
};

export function createGoodbye(scene, view) {
  let bot = null;           // { root, model, mixer, wave, idle, mats, t, nextWave }
  let bot0 = null;          // the depth-clear helper (its geometry is ours to free)
  let token = 0;

  function remove() {
    token++;
    if (!bot) return;
    scene.remove(bot.root);
    bot.mixer.stopAllAction();
    for (const m of bot.mats) m.dispose();   // only the cloned materials: geometry is shared with the cache
    bot0?.geometry.dispose();
    bot0 = null;
    bot = null;
  }

  return {
    // Show the waving robot. Resolves true when it is on screen, false if it could not load.
    async show() {
      remove();
      const my = token;
      let gltf;
      try { gltf = await loadRobot(); } catch (e) { console.warn('[goodbye] robot not loaded', e); return false; }
      if (my !== token) return false;
      const model = cloneSkinned(gltf.scene);
      const mats = [];
      model.traverse((o) => {
        if (!o.isMesh) return;
        const m = o.material.clone();
        if (m.name === 'Main') m.color.setHex(COLOR);
        m.transparent = true;                 // drawn in the last (see-through) list, after the game's see-through road
        m.opacity = 1;
        o.material = m;
        o.renderOrder = 996;
        mats.push(m);
      });
      model.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(model);
      const h = box.max.y - box.min.y;
      const want = HEIGHT * window.innerHeight * view.unitsPerPixel(DIST);
      const k = want / h;
      model.scale.setScalar(k);
      model.position.y = -box.min.y * k;
      const root = new THREE.Group();
      root.add(model);
      // Always in front of the game's scene, but solid: clear the depth just before the robot draws.
      const clearDepth = new THREE.Mesh(new THREE.PlaneGeometry(0.001, 0.001), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true }));
      clearDepth.renderOrder = 995;
      clearDepth.frustumCulled = false;
      clearDepth.onBeforeRender = (r) => r.clearDepth();
      root.add(clearDepth);
      mats.push(clearDepth.material);
      bot0 = clearDepth;
      // Feet near the bottom of the screen, in the middle; face the camera.
      view.atScreen(window.innerWidth / 2, window.innerHeight * 0.97, DIST, root.position);
      const cam = view.camera.position;
      root.rotation.y = Math.atan2(cam.x - root.position.x, cam.z - root.position.z);
      root.scale.setScalar(0.001);
      scene.add(root);
      const mixer = new THREE.AnimationMixer(model);
      const clip = (name) => gltf.animations.find((c) => c.name === name);
      const idle = clip('Idle') ? mixer.clipAction(clip('Idle')) : null;
      const wave = clip('Wave') ? mixer.clipAction(clip('Wave')) : null;
      if (wave) { wave.setLoop(THREE.LoopOnce, 1); wave.clampWhenFinished = false; }
      idle?.play();
      bot = { root, model, mixer, wave, idle, mats, t: 0, nextWave: 0.3 };
      return true;
    },

    update(dt) {
      if (!bot) return;
      bot.t += dt;
      bot.root.scale.setScalar(popIn(bot.t));
      const b = bot;
      if (b.wave && b.t > b.nextWave) {
        b.nextWave = b.t + WAVE_EVERY;
        b.wave.reset().fadeIn(0.2).play();
        b.idle?.fadeOut(0.2);
        b.mixer.addEventListener('finished', function back(e) {
          if (e.action !== b.wave) return;
          b.mixer.removeEventListener('finished', back);
          b.idle?.reset().fadeIn(0.3).play();
        });
      }
      bot.mixer.update(dt);
    },

    get shown() { return !!bot; },
    hide: remove,
  };
}
