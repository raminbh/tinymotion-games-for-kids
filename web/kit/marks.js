// Hand marks: a soft glowing mitten on each hand the camera sees, so the child
// sees where the game sees his hands. Drawn as sprites in the 3D scene (not as
// an extra screen layer over the video), always on top, in every mirror game.
// Setting: settings.handMarks (default on). A game can turn them off with
// `handMarks: false` in its plugin object (for example a seated eating game).
// With "Play with a parent" the child's mittens are gold, other people's blue.

import * as THREE from 'three';

const DIST = 6;            // units in front of the camera
const MAX_MARKS = 8;       // 4 people x 2 hands
const CHILD_HEX = 0xffd54f;
const OTHER_HEX = 0x81d4fa;
const LEFT_IDS = new Set([15, 17, 19]);   // MediaPipe: odd = the person's left hand

// A white mitten with a soft glow (tinted by the sprite color). Thumb on the left,
// or on the right with flip (sprites cannot be mirrored with a negative scale).
function mittenTexture(flip) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  if (flip) { g.translate(128, 0); g.scale(-1, 1); }
  const glow = g.createRadialGradient(64, 66, 8, 64, 66, 62);
  glow.addColorStop(0, 'rgba(255,255,255,.55)');
  glow.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = glow;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = 'rgba(255,255,255,.95)';
  g.strokeStyle = 'rgba(0,0,0,.35)';     // a soft outline: visible on light and dark pictures
  g.lineWidth = 5;
  // thumb, then palm and fingers
  for (const [x, y, rx, ry, rot] of [[44, 70, 9, 15, -0.7], [70, 56, 22, 28, 0]]) {
    g.beginPath();
    g.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    g.stroke();
    g.fill();
  }
  // cuff
  g.fillRect(52, 80, 36, 18);
  g.fillStyle = 'rgba(0,0,0,.12)';
  g.fillRect(52, 86, 36, 4);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function createHandMarks(scene, view) {
  const texThumbLeft = mittenTexture(false);
  const texThumbRight = mittenTexture(true);
  const group = new THREE.Group();
  group.renderOrder = 998;
  scene.add(group);
  const marks = [];
  for (let i = 0; i < MAX_MARKS; i++) {
    const mat = new THREE.SpriteMaterial({ map: texThumbLeft, transparent: true, depthTest: false, depthWrite: false, opacity: 0 });
    const s = new THREE.Sprite(mat);
    s.renderOrder = 998;
    s.visible = false;
    group.add(s);
    marks.push({ s, key: null, x: 0, y: 0, a: 0, t: Math.random() * 6 });
  }

  // One hand = the average of its landmarks (wrist, pinky, index).
  function hands(body) {
    const by = new Map();
    for (const p of body.points) {
      if (p.kind !== 'hand') continue;
      const key = `${p.person}:${LEFT_IDS.has(p.lm) ? 'L' : 'R'}`;
      let h = by.get(key);
      if (!h) { h = { key, person: p.person, x: 0, y: 0, n: 0 }; by.set(key, h); }
      h.x += p.x; h.y += p.y; h.n++;
    }
    const heads = new Map(body.points.filter((p) => p.kind === 'head').map((p) => [p.person, p.x]));
    return [...by.values()].map((h) => {
      const x = h.x / h.n, y = h.y / h.n;
      const hx = heads.get(h.person) ?? (body.center?.x ?? window.innerWidth / 2);
      return { key: h.key, person: h.person, x, y, onRight: x >= hx };
    });
  }

  const tmp = new THREE.Vector3();
  return {
    // body: kit.body, or null to hide all marks.
    update(dt, body) {
      const list = body ? hands(body).slice(0, MAX_MARKS) : [];
      const size = body?.size || 0.12 * window.innerWidth;
      const px = Math.max(0.13 * window.innerHeight, 0.85 * size);
      const upp = view.unitsPerPixel(DIST);
      const used = new Set();
      // Keep each mark on the same hand (no jumping between hands).
      for (const h of list) {
        let m = marks.find((k) => k.key === h.key && !used.has(k));
        if (!m) m = marks.find((k) => !used.has(k) && !list.some((o) => o.key === k.key));
        if (!m) continue;
        used.add(m);
        if (m.key !== h.key) { m.key = h.key; m.a = 0; }
        m.x = h.x; m.y = h.y;
        m.s.material.color.setHex(body.child == null || h.person === body.child ? CHILD_HEX : OTHER_HEX);
        const map = h.onRight ? texThumbLeft : texThumbRight;   // the thumb points to the body
        if (m.s.material.map !== map) { m.s.material.map = map; m.s.material.needsUpdate = true; }
      }
      for (const m of marks) {
        const on = used.has(m);
        m.a += ((on ? 1 : 0) - m.a) * Math.min(1, dt * (on ? 8 : 5));
        if (!on && m.a < 0.02) { m.s.visible = false; m.key = null; continue; }
        m.t += dt;
        const k = px * upp * (1 + Math.sin(m.t * 3) * 0.05);    // a slow, soft pulse
        view.atScreen(m.x, m.y, DIST, tmp);
        m.s.position.copy(tmp);
        m.s.scale.set(k, k, 1);
        m.s.material.opacity = m.a;
        m.s.visible = true;
      }
    },
    hideAll() {
      for (const m of marks) { m.s.visible = false; m.a = 0; m.key = null; }
    },
  };
}
