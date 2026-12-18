// Hold to select: a ring fills while a hand (or foot, or motion) stays on a
// target, so quick accidental touches do not count and the toddler SEES that
// holding works. A parent tap on the target selects at once.
//
//   const h = kit.hold('red', x, y, r, { seconds: 0.8 });   // every frame, screen pixels
//   if (h.done) choose('red');                               // true in one frame
//   // h.progress: 0..1, h.touch: the touch that holds it (or null)
//
// Rings are kit objects drawn on top of the scene; a ring that is not asked for
// in a frame fades out. The kit removes all rings when a game stops.

import * as THREE from 'three';

const DIST = 6;             // units in front of the camera
const DRAIN = 2;            // the ring empties this many times faster than it fills
const SEGMENTS = 64;

export function createHolds(scene, view, input) {
  const rings = new Map();  // key -> ring
  const group = new THREE.Group();
  scene.add(group);
  const tmp = new THREE.Vector3();
  let frameDt = 1 / 60;

  function makeRing(hex) {
    const back = new THREE.Mesh(
      new THREE.RingGeometry(0.8, 1, SEGMENTS),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.35, depthTest: false, depthWrite: false }),
    );
    const fill = new THREE.Mesh(
      new THREE.RingGeometry(0.76, 1.04, SEGMENTS, 1, Math.PI / 2, 0.0001),
      new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.95, depthTest: false, depthWrite: false }),
    );
    back.renderOrder = 997;
    fill.renderOrder = 997;
    const root = new THREE.Group();
    root.add(back, fill);
    root.visible = false;
    group.add(root);
    return { root, back, fill, progress: 0, shown: 0, used: false, seen: false, flash: -1, lastFill: -1, wait: false };
  }

  function setFill(r, k) {
    // Rebuild the arc only when it changed visibly (64 steps).
    const step = Math.round(k * SEGMENTS) / SEGMENTS;
    if (step === r.lastFill) return;
    r.lastFill = step;
    r.fill.geometry.dispose();
    // Clockwise from the top, like a clock.
    r.fill.geometry = new THREE.RingGeometry(0.76, 1.04, SEGMENTS, 1, Math.PI / 2 - step * Math.PI * 2, Math.max(step, 0.0001) * Math.PI * 2);
  }

  function hold(key, x, y, r, { seconds = 0.8, hex = 0xffd23f, kinds, motion, minMotion, dt = frameDt } = {}) {
    let ring = rings.get(key);
    if (!ring) { ring = makeRing(hex); rings.set(key, ring); }
    ring.seen = true;
    ring.x = x; ring.y = y; ring.r = r;
    ring.fill.material.color.setHex(hex);
    const touch = input.hitCircle(x, y, r, { kinds, motion, minMotion });
    let done = false;
    if (touch?.kind === 'tap') {
      done = true;                                   // the parent helps: select at once
    } else if (touch && !ring.wait) {
      ring.progress = Math.min(1, ring.progress + dt / seconds);
      if (ring.progress >= 1) done = true;
    } else {
      ring.progress = Math.max(0, ring.progress - (dt * DRAIN) / seconds);
      if (!touch) ring.wait = false;                 // after a select, let go once before the next one
    }
    if (done) { ring.progress = 0; ring.wait = true; ring.flash = 0; }
    return { done, progress: ring.progress, touch };
  }

  return {
    hold,
    // Every frame, before the game's update.
    begin(dt) { frameDt = dt; },
    // Every frame, after the game's update: draw the rings that were asked for.
    frame(dt) {
      for (const [key, ring] of rings) {
        ring.shown += ((ring.seen ? 1 : 0) - ring.shown) * Math.min(1, dt * 8);
        if (!ring.seen && ring.shown < 0.02) {
          group.remove(ring.root);
          ring.back.geometry.dispose(); ring.back.material.dispose();
          ring.fill.geometry.dispose(); ring.fill.material.dispose();
          rings.delete(key);
          continue;
        }
        ring.seen = false;
        const upp = view.unitsPerPixel(DIST);
        let s = ring.r * upp;
        let a = 1;
        if (ring.flash >= 0) {                       // a happy pop when it is full
          ring.flash += dt;
          const k = Math.min(ring.flash / 0.4, 1);
          s *= 1 + 0.35 * k;
          a = 1 - k;
          if (ring.flash > 0.4) ring.flash = -1;
        }
        setFill(ring, ring.flash >= 0 ? 1 : ring.progress);
        view.atScreen(ring.x, ring.y, DIST, tmp);
        ring.root.position.copy(tmp);
        ring.root.quaternion.copy(view.camera.quaternion);
        ring.root.scale.setScalar(s);
        // The empty ring shows only while something holds it, so targets do not get busy outlines.
        const active = ring.progress > 0 || ring.flash >= 0;
        ring.back.material.opacity = 0.35 * ring.shown * (active ? 1 : 0);
        ring.fill.material.opacity = 0.95 * ring.shown * a * (active ? 1 : 0);
        ring.root.visible = active;
      }
    },
    clear() {
      for (const ring of rings.values()) {
        group.remove(ring.root);
        ring.back.geometry.dispose(); ring.back.material.dispose();
        ring.fill.geometry.dispose(); ring.fill.material.dispose();
      }
      rings.clear();
    },
  };
}
