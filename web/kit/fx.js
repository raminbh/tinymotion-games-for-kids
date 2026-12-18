// Reward particles: paper confetti, twinkling stars and sparkles. Units follow
// the game world: `size` scales particle size, speed and gravity together
// (1 = phone-AR meters, ~4 = mirror view units). Star and sparkle pictures are
// drawn in code (no image files).

import * as THREE from 'three';
import { COLORS } from './toys.js';

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

// A white picture on a canvas, used as a sprite texture (tinted by the material color).
function spriteTexture(draw) {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d');
  draw(g);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// A soft five-point star with a white rim.
const starTexture = () => spriteTexture((g) => {
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 ? 26 : 58;
    pts.push([64 + Math.cos(a) * r, 66 + Math.sin(a) * r]);
  }
  g.lineJoin = 'round';
  g.beginPath();
  pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  g.fillStyle = '#fff';
  g.fill();
  g.lineWidth = 6;
  g.strokeStyle = 'rgba(255,255,255,.9)';
  g.stroke();
});

// A four-point sparkle with a soft glow.
const sparkleTexture = () => spriteTexture((g) => {
  const grad = g.createRadialGradient(64, 64, 0, 64, 64, 40);
  grad.addColorStop(0, 'rgba(255,255,255,.9)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 128, 128);
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(64, 4); g.quadraticCurveTo(70, 58, 124, 64); g.quadraticCurveTo(70, 70, 64, 124);
  g.quadraticCurveTo(58, 70, 4, 64); g.quadraticCurveTo(58, 58, 64, 4);
  g.fill();
});

export function createFx(scene) {
  const particles = [];
  const HEXES = [...COLORS.map((c) => c.hex), 0xffffff, 0xff9800, 0xab47bc];
  // Paper confetti (tumbles in 3D)
  const GEO = new THREE.BoxGeometry(0.032, 0.02, 0.004);
  const MATS = HEXES.map((c) => new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }));
  const colorMat = (hex) => MATS[COLORS.findIndex((c) => c.hex === hex)] || pick(MATS);
  // Stars and sparkles (always face the camera, twinkle)
  const starTex = starTexture();
  const sparkTex = sparkleTexture();
  const sprite = (map, color) => new THREE.SpriteMaterial({ map, color, transparent: true, depthWrite: false });
  const STARS = HEXES.map((c) => sprite(starTex, c));
  const SPARKS = [sprite(sparkTex, 0xffffff), sprite(sparkTex, 0xfff3a0)];
  const starMat = (hex) => STARS[COLORS.findIndex((c) => c.hex === hex)] || pick(STARS);

  const fx = {
    // Defaults a game can set in start(): { size, floor }
    defaults: { size: 1, floor: 0 },

    // burst(position, { n, hex, power, size, floor })
    burst(pos, opts = {}) {
      const { n = 40, hex = null, power = 1, size = fx.defaults.size, floor = fx.defaults.floor } = opts;
      for (let i = 0; i < n && particles.length < 260; i++) {
        const own = hex != null && Math.random() < 0.45;
        const r = Math.random();
        // 55% paper confetti, 30% stars, 15% sparkles
        const kind = r < 0.55 ? 'paper' : r < 0.85 ? 'star' : 'spark';
        let m;
        if (kind === 'paper') {
          m = new THREE.Mesh(GEO, own ? colorMat(hex) : pick(MATS));
          m.rotation.set(rand(0, 6), rand(0, 6), rand(0, 6));
        } else {
          m = new THREE.Sprite(kind === 'star' ? (own ? starMat(hex) : pick(STARS)) : pick(SPARKS));
        }
        const base = kind === 'paper' ? 1 : kind === 'star' ? rand(0.07, 0.105) : rand(0.05, 0.075);
        m.position.copy(pos);
        m.scale.setScalar(size * base);
        const a = rand(0, Math.PI * 2);
        const outV = rand(0.3, 1.0) * power * size;
        m.userData = {
          vel: new THREE.Vector3(Math.cos(a) * outV, rand(1.2, 2.4) * power * size, Math.sin(a) * outV),
          spin: new THREE.Vector3(rand(-12, 12), rand(-12, 12), rand(-12, 12)),
          life: rand(1.0, 1.6),
          floor,
          gravity: (kind === 'paper' ? 4.5 : 3.2) * size,   // stars float a bit
          size: size * base,                                    // particle scale
          world: size,                                          // world scale of the burst
          kind,
          tw: rand(0, 6),                                       // twinkle phase
        };
        scene.add(m);
        particles.push(m);
      }
    },

    update(dt) {
      for (let i = particles.length - 1; i >= 0; i--) {
        const m = particles[i];
        const u = m.userData;
        u.life -= dt;
        if (u.life <= 0) {
          scene.remove(m);
          particles.splice(i, 1);
          continue;
        }
        u.vel.y -= u.gravity * dt;
        m.position.addScaledVector(u.vel, dt);
        // Sprites are centered: keep the whole star above the floor.
        const fl = u.floor + 0.01 * u.world + (u.kind === 'paper' ? 0 : u.size / 2);
        if (m.position.y < fl) {
          m.position.y = fl;
          u.vel.y *= -0.3;
          u.vel.x *= 0.5;
          u.vel.z *= 0.5;
        }
        let s = u.size;
        if (u.kind === 'paper') {
          m.rotation.x += u.spin.x * dt;
          m.rotation.y += u.spin.y * dt;
          m.rotation.z += u.spin.z * dt;
        } else {
          u.tw += dt * 5;                       // slow twinkle (under 1 per second)
          s *= 0.85 + 0.15 * Math.sin(u.tw);
        }
        if (u.life < 0.3) s *= u.life / 0.3;
        m.scale.setScalar(s);
      }
    },

    clear() {
      for (const m of particles) scene.remove(m);
      particles.length = 0;
    },
  };
  return fx;
}
