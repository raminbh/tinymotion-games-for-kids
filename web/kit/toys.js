// Toy models built from simple shapes. Units are meters.
// Cars face local +X. Every toy sits on y = 0.
// makeCar returns `smile` too: hide it when a game draws its own mouth.

import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const COLORS = [
  { key: 'red',    hex: 0xe53935 },
  { key: 'blue',   hex: 0x1e88e5 },
  { key: 'yellow', hex: 0xfdd835 },
  { key: 'green',  hex: 0x43a047 },
];

const std = (color, extra = {}) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.45, metalness: 0.05, ...extra });

// Glossy toy plastic: a clear coat over the color, like a painted toy car.
export const toyPaint = (color, extra = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.38, metalness: 0, clearcoat: 0.7, clearcoatRoughness: 0.18, ...extra });

// Rounded box: width (x), height (y), depth (z), corner radius.
const rbox = (w, h, d, r, seg = 3) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2, h / 2, d / 2));

export function makeCar(hex) {
  const body = new THREE.Group();
  const paint = toyPaint(hex);
  const glass = toyPaint(0xbfe6ff, { roughness: 0.1, clearcoat: 1 });
  const white = std(0xffffff, { roughness: 0.3 });
  const black = std(0x15181c, { roughness: 0.25 });
  const trim = std(0xe8edf2, { roughness: 0.3, metalness: 0.2 });

  // Body: a soft rounded tub and a rounded cabin.
  const chassis = new THREE.Mesh(rbox(0.34, 0.095, 0.18, 0.04), paint);
  chassis.position.y = 0.078;
  body.add(chassis);

  const cabin = new THREE.Mesh(rbox(0.175, 0.1, 0.158, 0.045), paint);
  cabin.position.set(-0.025, 0.16, 0);
  body.add(cabin);

  // Windows: rounded glass plates on the flat parts of the cabin (the corners
  // are round, so the plates are smaller than the cabin sides).
  for (const s of [-1, 1]) {
    const side = new THREE.Mesh(rbox(0.082, 0.046, 0.006, 0.012), glass);
    side.position.set(-0.025, 0.163, s * 0.078);
    body.add(side);
  }
  const rear = new THREE.Mesh(rbox(0.006, 0.046, 0.07, 0.012), glass);
  rear.position.set(-0.111, 0.163, 0);
  body.add(rear);
  const windshield = new THREE.Mesh(rbox(0.006, 0.05, 0.075, 0.012), glass);
  windshield.position.set(0.0605, 0.163, 0);
  body.add(windshield);

  // Friendly face: eyes on the windshield, smile on the front.
  const eyes = [];
  for (const s of [-1, 1]) {
    const eye = new THREE.Group();
    eye.position.set(0.064, 0.168, s * 0.034);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.026, 18, 12), white);
    ball.scale.set(0.45, 1, 1);
    eye.add(ball);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.013, 14, 10), black);
    pupil.position.set(0.008, -0.005, 0);
    eye.add(pupil);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.004, 8, 6), white);
    shine.position.set(0.0205, 0, 0.004);
    eye.add(shine);
    body.add(eye);
    eyes.push(eye);   // blink: squash eye.scale.y for a moment (kit/anim.js)
  }
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.035, 0.007, 8, 20, Math.PI), black);
  smile.rotation.set(0, Math.PI / 2, Math.PI);
  smile.position.set(0.171, 0.1, 0);
  body.add(smile);

  // Bumpers
  for (const x of [0.169, -0.169]) {
    const b = new THREE.Mesh(rbox(0.016, 0.024, 0.15, 0.008), trim);
    b.position.set(x, 0.048, 0);
    body.add(b);
  }

  // Head lights (front) and tail lights (back).
  const lamp = std(0xfff6c0, { emissive: 0xfff3a0, emissiveIntensity: 0.6 });
  const tail = std(0xff5a5a, { emissive: 0xff2020, emissiveIntensity: 0.35 });
  for (const s of [-1, 1]) {
    const hl = new THREE.Mesh(new THREE.SphereGeometry(0.02, 14, 10), lamp);
    hl.position.set(0.166, 0.102, s * 0.066);
    body.add(hl);
    const tl = new THREE.Mesh(rbox(0.01, 0.022, 0.03, 0.005), tail);
    tl.position.set(-0.171, 0.1, s * 0.062);
    body.add(tl);
  }

  // Wheels: round tires (torus) with a white hub and a colored cap.
  // A wheel turns around its local z axis (games set wheel.rotation.z).
  const tire = std(0x22252a, { roughness: 0.8 });
  const tireGeo = new THREE.TorusGeometry(0.03, 0.015, 10, 24);
  const hubGeo = new THREE.CylinderGeometry(0.022, 0.022, 0.03, 16).rotateX(Math.PI / 2);
  const capGeo = new THREE.CylinderGeometry(0.009, 0.009, 0.034, 10).rotateX(Math.PI / 2);
  const spokeGeo = new THREE.BoxGeometry(0.036, 0.006, 0.032);
  const wheels = [];
  for (const x of [0.105, -0.105]) {
    for (const z of [0.088, -0.088]) {
      const w = new THREE.Group();
      w.add(new THREE.Mesh(tireGeo, tire));
      w.add(new THREE.Mesh(hubGeo, white));
      w.add(new THREE.Mesh(spokeGeo, paint));   // shows that the wheel turns
      w.add(new THREE.Mesh(capGeo, paint));
      w.position.set(x, 0.045, z);
      body.add(w);
      wheels.push(w);
    }
  }

  return { body, wheels, eyes, smile, radius: 0.22 };
}

export function makeBall(hex) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#' + hex.toString(16).padStart(6, '0');
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = '#ffffff';
  g.fillRect(0, 108, 512, 40);
  for (let i = 0; i < 4; i++) {
    const x = 64 + i * 128;
    g.beginPath(); g.arc(x, 54, 22, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(x + 64, 202, 22, 0, Math.PI * 2); g.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;

  const r = 0.11;
  const ball = new THREE.Mesh(
    new THREE.SphereGeometry(r, 40, 24),
    toyPaint(0xffffff, { map: tex, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.1 }),
  );
  ball.position.y = r;
  const body = new THREE.Group();
  body.add(ball);
  return { body, ball, radius: r };
}

let shadowTex = null;
export function makeShadow(radius) {
  if (!shadowTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(0,0,0,0.45)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    shadowTex = new THREE.CanvasTexture(c);
  }
  const m = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 32).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
  );
  m.position.y = 0.002;
  m.userData.sharedMap = true;
  return m;
}

export function disposeTree(root) {
  root.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    if (o.material) {
      if (o.material.map && !o.userData.sharedMap) o.material.map.dispose();
      o.material.dispose();
    }
  });
}
