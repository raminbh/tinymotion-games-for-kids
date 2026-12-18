// Small helpers around the cannon-es physics engine (web/vendor/cannon-es, MIT,
// a local copy: no internet while playing). Used by goal, hungry-truck,
// traffic-light and toy-hunt. Which cannon-es feature fits which toddler idea:
// skills/kid-motion-game/references/ready-parts.md.
//
//   import { CANNON, createWorld, stepWorld, ... } from '../../kit/physics.js';
//
// Toddler defaults: gravity lower than real (a flying thing is easy to follow),
// resting bodies sleep, a few simple shapes. Units are the game's own units
// (world units of the mirror view, meters in phone AR, model units of a toy).

import * as CANNON from '../vendor/cannon-es/cannon-es.js';

export { CANNON };

// A world with gravity -y. `floaty()` bodies get part of the gravity lifted
// before every physics step (slow, low flights).
export function createWorld({ gravity = 14, sleep = true } = {}) {
  const world = new CANNON.World({ gravity: new CANNON.Vec3(0, -gravity, 0) });
  world.allowSleep = sleep;
  world.floaters = new Map();                 // body -> its own gravity
  world.baseGravity = gravity;
  world.addEventListener('preStep', () => {
    for (const [b, own] of world.floaters) {
      if (b.type === CANNON.Body.DYNAMIC) b.force.y += b.mass * (gravity - own);
    }
  });
  return world;
}

// Give one body its own (lower) gravity; null = normal gravity again.
export function floaty(world, body, gravity) {
  if (gravity === null || gravity === undefined || gravity >= world.baseGravity) world.floaters.delete(body);
  else world.floaters.set(body, gravity);
}

// How slippery and how bouncy two materials are together.
export function contact(world, a, b, { friction = 0.3, restitution = 0.3 } = {}) {
  world.addContactMaterial(new CANNON.ContactMaterial(a, b, { friction, restitution }));
}

// A static floor at height y (an endless plane, facing up).
export function addFloor(world, y, material) {
  const floor = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Plane(), material });
  floor.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
  floor.position.set(0, y, 0);
  world.addBody(floor);
  return floor;
}

// A static box (center x, y, z; half sizes hx, hy, hz). Invisible walls keep
// things on the screen: no toy is ever lost.
export function addBox(world, x, y, z, hx, hy, hz, material) {
  const box = new CANNON.Body({ type: CANNON.Body.STATIC, shape: new CANNON.Box(new CANNON.Vec3(hx, hy, hz)), material });
  box.position.set(x, y, z);
  world.addBody(box);
  return box;
}

// Velocity that brings a thrown body from p to q in t seconds (aim help:
// every throw lands where the game wants it).
export function aimVelocity(p, q, t, gravity) {
  return new CANNON.Vec3((q.x - p.x) / t, (q.y - p.y) / t + 0.5 * gravity * t, (q.z - p.z) / t);
}

// Call once per frame in update(): fixed 1/60 s steps, at most 4 per frame.
export function stepWorld(world, dt) {
  world.step(1 / 60, Math.min(dt, 0.1), 4);
}

// Copy a body's place and turn to a three.js object (same parent frame).
export function syncObject(body, obj) {
  obj.position.set(body.position.x, body.position.y, body.position.z);
  obj.quaternion.set(body.quaternion.x, body.quaternion.y, body.quaternion.z, body.quaternion.w);
}

// Remove every body and joint (in stop() and before a rebuild).
export function clearWorld(world) {
  if (!world) return;
  while (world.constraints.length) world.removeConstraint(world.constraints[0]);
  while (world.bodies.length) world.removeBody(world.bodies[0]);
  world.floaters.clear();
}
