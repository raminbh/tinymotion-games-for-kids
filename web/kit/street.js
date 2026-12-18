// Shared street pieces for the mirror view: an asphalt road with curbs.
// The road is semi-transparent, so the child still sees himself (and his feet)
// through it. Textures are drawn in code (no image files).

import * as THREE from 'three';

const TILE = 1.6;   // world units per texture tile

// Asphalt: a soft gray with fine light and dark grains.
function asphaltTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#525a66';
  g.fillRect(0, 0, 256, 256);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 2600; i++) {
    const v = rnd();
    g.fillStyle = v < 0.5 ? `rgba(30,34,42,${0.12 + rnd() * 0.2})` : `rgba(190,198,210,${0.06 + rnd() * 0.14})`;
    const s = 1 + rnd() * 2.2;
    g.fillRect(rnd() * 256, rnd() * 256, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

const flat = (color, opacity, map) => new THREE.MeshBasicMaterial({
  color, map: map || null, transparent: opacity < 1, opacity, depthWrite: false,
});

// A road centered at (0, 0) in its group.
//   length: along the driving direction; width: across it
//   vertical: true = the road runs up and down the screen
//   curb: curb width (world units); opacity: road opacity
// Returns the group; position it with group.position.
export function makeRoad({ length, width, vertical = false, curb = 0.12, opacity = 0.82 }) {
  const root = new THREE.Group();
  const w = vertical ? width : length;
  const h = vertical ? length : width;

  const tex = asphaltTexture();
  tex.repeat.set(w / TILE, h / TILE);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(w, h), flat(0xffffff, opacity, tex));
  road.renderOrder = -3;
  root.add(road);

  // Curbs: a light stone top and a darker edge line on the road side.
  for (const s of [-1, 1]) {
    const top = new THREE.Mesh(
      new THREE.PlaneGeometry(vertical ? curb : w, vertical ? h : curb),
      flat(0xf4f1ea, 0.95),
    );
    const edge = new THREE.Mesh(
      new THREE.PlaneGeometry(vertical ? curb * 0.28 : w, vertical ? h : curb * 0.28),
      flat(0x9aa3ad, 0.95),
    );
    const off = (vertical ? w : h) / 2;
    if (vertical) {
      top.position.set(s * off, 0, 0.01);
      edge.position.set(s * (off - curb * 0.5 - curb * 0.14), 0, 0.012);
    } else {
      top.position.set(0, s * off, 0.01);
      edge.position.set(0, s * (off - curb * 0.5 - curb * 0.14), 0.012);
    }
    top.renderOrder = -2;
    edge.renderOrder = -2;
    root.add(top, edge);
  }
  return root;
}
