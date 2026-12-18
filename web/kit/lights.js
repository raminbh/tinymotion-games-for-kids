// A friendly traffic light for the 2.5D mirror view: a rounded housing with
// lamps that have a happy face when on and sleepy eyes when off.
// Used by the Traffic Light and Cross the Street games.

import * as THREE from 'three';

export const LAMP_COLORS = { red: '#ff3b30', yellow: '#ffcc00', green: '#2ee05a' };
export const LAMP_HEX = { red: 0xe53935, yellow: 0xfdd835, green: 0x43a047 };

function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.round(((n >> 16) & 255) * k), g = Math.round(((n >> 8) & 255) * k), b = Math.round((n & 255) * k);
  return `rgb(${r},${g},${b})`;
}

export function lampTexture(color, on) {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(110, 100, 10, 128, 128, 128);
  if (on) {
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.25, color);
    grad.addColorStop(1, color);
  } else {
    grad.addColorStop(0, shade(color, 0.42));
    grad.addColorStop(1, shade(color, 0.22));
  }
  x.fillStyle = grad;
  x.beginPath(); x.arc(128, 128, 124, 0, Math.PI * 2); x.fill();
  x.lineCap = 'round';
  if (on) {
    // Happy face
    for (const ex of [88, 168]) {
      x.fillStyle = '#fff';
      x.beginPath(); x.ellipse(ex, 108, 22, 28, 0, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#1d2b3a';
      x.beginPath(); x.arc(ex + 3, 114, 13, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#fff';
      x.beginPath(); x.arc(ex + 8, 107, 5, 0, Math.PI * 2); x.fill();
    }
    x.strokeStyle = '#1d2b3a';
    x.lineWidth = 12;
    x.beginPath(); x.arc(128, 150, 44, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke();
    x.fillStyle = 'rgba(255,120,150,.55)';
    for (const cx of [62, 194]) { x.beginPath(); x.arc(cx, 160, 16, 0, Math.PI * 2); x.fill(); }
  } else {
    // Sleepy closed eyes
    x.strokeStyle = 'rgba(0,0,0,.45)';
    x.lineWidth = 9;
    for (const ex of [88, 168]) { x.beginPath(); x.arc(ex, 108, 20, 0.15 * Math.PI, 0.85 * Math.PI); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let glowTex = null;
export function glowTexture() {
  if (glowTex) return glowTex;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  const grad = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.35, 'rgba(255,255,255,.45)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = grad;
  x.fillRect(0, 0, 128, 128);
  glowTex = new THREE.CanvasTexture(c);
  return glowTex;
}

export function roundedBox(w, h, d, r) {
  const s = new THREE.Shape();
  const x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const geo = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false });
  geo.translate(0, 0, -d);
  return geo;
}

// Build a traffic light. All positions are world positions on the play plane.
//   x, y: center of the housing; lampR: lamp radius; step: distance between lamp centers
//   vertical: lamps top-to-bottom (red on top), else left-to-right (red on the left)
//   cableTop: y of the screen top (cables hang from there)
//   keys: which lamps to build (default all three)
//   split: each lamp gets its own small housing and cable, nothing between them
//          (keeps the middle of the screen free, so the child sees himself).
//          Each lamp then hangs in its own group lamp.hang, with its origin at the
//          top of the cable (turn hang.rotation.z to swing the lamp).
// Returns { root, lamps: { red, yellow, green }, housingW, housingH }.
// Each lamp: { key, group, disc, onTex, offTex, glow, pop, wiggle, hang }.
// lamp.group.position is in world units, except with split (then it is local to
// lamp.hang: use lamp.group.getWorldPosition()).
export function buildTrafficLight({ x = 0, y, lampR, step, vertical = false, cableTop, keys = ['red', 'yellow', 'green'], split = false }) {
  const root = new THREE.Group();
  const dark = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.5 });
  const long = step * 2 + lampR * 2.8;
  const short = lampR * 2.7;
  const housingW = split ? short : vertical ? short : long;
  const housingH = split ? short : vertical ? long : short;
  const offs = { red: -1, yellow: 0, green: 1 };
  const lampPos = (key) => (vertical ? [x, y - offs[key] * step] : [x + offs[key] * step, y]);
  const addCable = (px, top) => {
    if (cableTop === undefined) return;
    const len = Math.max(cableTop - top, 0) + 0.5;
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 8), dark);
    cable.position.set(px, top + len / 2 - 0.25, -0.4);
    root.add(cable);
  };
  const hangs = {};
  if (split) {
    for (const key of keys) {
      const [hx, hy] = lampPos(key);
      const top = cableTop === undefined ? hy + housingH / 2 + 1 : cableTop + 0.25;
      const hang = new THREE.Group();
      hang.position.set(hx, top, 0);
      const housing = new THREE.Mesh(roundedBox(housingW, housingH, lampR * 0.5, lampR * 0.6), dark);
      housing.position.set(0, hy - top, -0.3);
      hang.add(housing);
      const len = top - (hy + housingH / 2) + 0.25;
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, len, 8), dark);
      cable.position.set(0, -len / 2, -0.4);
      hang.add(cable);
      root.add(hang);
      hangs[key] = hang;
    }
  } else {
    const housing = new THREE.Mesh(roundedBox(housingW, housingH, lampR * 0.5, lampR * 0.6), dark);
    housing.position.set(x, y, -0.3);
    root.add(housing);
    for (const px of vertical ? [x] : [x - housingW * 0.3, x + housingW * 0.3]) addCable(px, y + housingH / 2);
  }
  const lamps = {};
  for (const key of keys) {
    const group = new THREE.Group();
    const [lx, ly] = lampPos(key);
    const hang = hangs[key] || null;
    if (hang) group.position.set(lx - hang.position.x, ly - hang.position.y, 0);
    else group.position.set(lx, ly, 0);
    const onTex = lampTexture(LAMP_COLORS[key], true);
    const offTex = lampTexture(LAMP_COLORS[key], false);
    const disc = new THREE.Mesh(new THREE.CircleGeometry(lampR, 48), new THREE.MeshBasicMaterial({ map: offTex, transparent: true }));
    disc.position.z = 0.05;
    group.add(disc);
    // Visor above the lamp
    const visor = new THREE.Mesh(new THREE.RingGeometry(lampR * 1.02, lampR * 1.22, 40, 1, 0.08 * Math.PI, 0.84 * Math.PI), dark);
    visor.position.z = 0.06;
    group.add(visor);
    const glow = new THREE.Sprite(new THREE.SpriteMaterial({
      map: glowTexture(), color: LAMP_COLORS[key], transparent: true, opacity: 0,
      blending: THREE.AdditiveBlending, depthWrite: false,
    }));
    glow.scale.setScalar(lampR * 4.2);
    glow.position.z = 0.02;
    group.add(glow);
    (hang || root).add(group);
    lamps[key] = { key, group, disc, onTex, offTex, glow, pop: -1, wiggle: -1, hang };
  }
  return { root, lamps, housingW, housingH };
}

// Turn on the lamp `on` (a key, or null for all off). animate = small pop.
export function showLamp(lamps, on, animate) {
  for (const l of Object.values(lamps)) {
    const isOn = l.key === on;
    const map = isOn ? l.onTex : l.offTex;
    if (l.disc.material.map !== map) {
      l.disc.material.map = map;
      l.disc.material.needsUpdate = true;
      if (isOn && animate) l.pop = 0;
    }
  }
}

// Every frame: glow of the lit lamp, pop and wiggle animations.
export function animateLamps(lamps, on, elapsed, dt) {
  for (const l of Object.values(lamps)) {
    l.glow.material.opacity = l.key === on ? 0.75 + Math.sin(elapsed * 4) * 0.15 : 0;
    // The lit lamp "breathes" slowly (0.5 times per second).
    let s = l.key === on ? 1 + Math.sin(elapsed * Math.PI) * 0.035 : 1;
    if (l.pop >= 0) {
      l.pop += dt;
      s += Math.sin(Math.min(l.pop / 0.5, 1) * Math.PI) * 0.3;
      if (l.pop > 0.5) l.pop = -1;
    }
    let rz = 0;
    if (l.wiggle >= 0) {
      l.wiggle += dt;
      rz = Math.sin(l.wiggle * 20) * 0.25 * (1 - l.wiggle / 0.8);
      s += 0.08;
      if (l.wiggle > 0.8) l.wiggle = -1;
    }
    l.group.scale.setScalar(s);
    l.group.rotation.z = rz;
  }
}

// Remove a group from the scene and free its GPU memory (keeps the shared glow texture).
// Pass `lamps` to also free the lamp textures that are not shown at the moment.
export function disposeGroup(scene, root, lamps) {
  for (const l of Object.values(lamps || {})) { l.onTex.dispose(); l.offTex.dispose(); }
  if (!root) return;
  scene.remove(root);
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (o.material.map && o.material.map !== glowTex) o.material.map.dispose();
      o.material.dispose();
    }
  });
}
