// The 2.5D "mirror" view: a perspective camera looks straight at a vertical
// play plane at z = 0. Games place objects on that plane in world units and
// use these helpers to convert between world and screen pixels.

import * as THREE from 'three';

const DIST = 12;
const FOV = 35;

export function createView(camera) {
  const bounds = { left: 0, right: 0, top: 0, bottom: 0, width: 0, height: 0 };
  const plane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const ray = new THREE.Raycaster();
  const tmp = new THREE.Vector3();

  const view = {
    bounds,
    camera,

    // Put the camera in front of the play plane. Call from a game's start().
    setup() {
      camera.fov = FOV;
      camera.near = 0.1;
      camera.far = 100;
      camera.position.set(0, 0, DIST);
      camera.up.set(0, 1, 0);
      camera.lookAt(0, 0, 0);
      view.update();
    },

    // Recompute the visible area of the plane (after a resize).
    update() {
      camera.aspect = window.innerWidth / window.innerHeight;
      camera.updateProjectionMatrix();
      camera.updateMatrixWorld();
      const halfH = DIST * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
      const halfW = halfH * camera.aspect;
      Object.assign(bounds, { left: -halfW, right: halfW, top: halfH, bottom: -halfH, width: halfW * 2, height: halfH * 2 });
    },

    // World point -> screen pixels {x, y}
    toScreen(p) {
      tmp.copy(p).project(camera);
      return { x: ((tmp.x + 1) / 2) * window.innerWidth, y: ((1 - tmp.y) / 2) * window.innerHeight };
    },

    // Screen pixels -> world point on the plane z = 0 (or another z)
    toWorld(x, y, z = 0) {
      const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      plane.constant = -z;
      const out = new THREE.Vector3();
      return ray.ray.intersectPlane(plane, out) || out.set(0, 0, z);
    },

    // Screen pixels per world unit on the plane z = 0.
    pxPerUnit() { return window.innerHeight / bounds.height; },

    // World point at screen pixels (x, y), `dist` units in front of the camera.
    // Works with any camera a game sets (also a driver's view), so the kit can
    // draw things over the picture (hand marks, hold rings, the goodbye robot).
    atScreen(x, y, dist, out = new THREE.Vector3()) {
      const ndc = new THREE.Vector2((x / window.innerWidth) * 2 - 1, -(y / window.innerHeight) * 2 + 1);
      camera.updateMatrixWorld();
      ray.setFromCamera(ndc, camera);
      return out.copy(ray.ray.direction).multiplyScalar(dist).add(ray.ray.origin);
    },

    // World units per screen pixel at `dist` units in front of the camera.
    unitsPerPixel(dist) {
      return (2 * dist * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / window.innerHeight;
    },
  };
  return view;
}
