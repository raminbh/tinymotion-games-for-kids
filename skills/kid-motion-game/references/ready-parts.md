# Ready-made parts: what to use for which game

The kit has two ready-made parts, as local copies (no internet while a game runs):

- **cannon-es 0.20.0** (3D physics, MIT): `web/vendor/cannon-es/cannon-es.js`
- **RobotExpressive** (animated cartoon robot, CC0): `web/models/robot/RobotExpressive.glb`

Use them when they make the game **more alive with less code**. Read this file in the design step
(SKILL.md step 2) and write in the design which parts and which features the game uses, or "none".
The working example for both is `web/games/goal/game.js`. More physics examples:
`hungry-truck` (balls pile up in a bed, a kinematic bed tips them out, physics in the truck's own
model frame), `traffic-light` (lamps swing as pendulums), `toy-hunt` (balls bounce on the phone's AR
floor, a driving car bumps them).

## 1. Physics or a scripted path?

| Use physics when … | Write a scripted path when … |
|---|---|
| things fall, bounce, roll, topple or pile up, and each time may look a little different | the motion must be exactly the same every time (a car drives to a stop line) |
| many things touch each other (pins, blocks, balls in a box) | one thing moves alone on a simple line or arc |
| the child's move gives a push of any direction and strength | the result must land in an exact spot at an exact time |
| a "real" reaction is the fun (the net catches the ball, the tower crashes) | the toy has a character action (chew, honk, turn its face): use `kit/anim.js` |

You can mix: Football scripts the robots and lets physics move the ball. Hungry Truck scripts the
ball's jump to the bed (it must never miss) and lets physics do the last bit (drop, bounce, pile up).
Traffic Light keeps its cars scripted (they stop exactly at the line) and lets the lamps swing.

## 2. cannon-es features and toddler uses

Import through the kit helpers (one tested setup for all games):
`import { CANNON, createWorld, contact, addFloor, addBox, aimVelocity, floaty, stepWorld, syncObject, clearWorld } from '../../kit/physics.js';`

| Helper (`kit/physics.js`) | What it does |
|---|---|
| `createWorld({ gravity, sleep })` | a world with toddler gravity (default 14) and sleeping bodies |
| `floaty(world, body, g)` | this body gets its own lower gravity (a slow, floaty throw); `null` = normal |
| `contact(world, a, b, { friction, restitution })` | how two materials touch |
| `addFloor(world, y, mat)`, `addBox(world, x, y, z, hx, hy, hz, mat)` | a static floor, a static box (invisible walls) |
| `aimVelocity(p, q, t, g)` | the start velocity that reaches q in t seconds (aim help) |
| `stepWorld(world, dt)`, `syncObject(body, obj)` | step once per frame; copy a body to a mesh |
| `clearWorld(world)` | remove all bodies and joints (in `stop()` and before a rebuild) |

| Feature (cannon-es name) | What it does | Toddler game uses |
|---|---|---|
| `World`, `gravity`, `world.step(1/60, dt, 4)` | the simulation; call `step` in `update()` | every physics game. **Gravity lower than real** (Football: 14 units/s²), so a toddler can follow a flying thing |
| `Body` types `DYNAMIC`, `STATIC`, `KINEMATIC` | moved by physics / never moves / moved by your code, pushes others | static floor, walls, goals; kinematic = a thing that waits until the child touches it, a paddle that follows the hand, a tipping truck bed (set its `velocity` and `angularVelocity` in `preStep`), a driving toy car that bumps balls |
| Shapes `Sphere`, `Box`, `Plane`, `Cylinder`, `ConvexPolyhedron` | the collision shape | balls, blocks, pins (cylinders), the floor (plane). Keep shapes simple; use `Trimesh`/`Heightfield` only if needed (slow) |
| `body.addShape(shape, offset)` | one body made of several shapes | goal frames, a box with walls, a cart |
| `Material` + `ContactMaterial({ friction, restitution })` | how slippery and how bouncy a pair is | bouncy ball on the floor (0.5–0.6), soft net that stops the ball (0.05), sticky mud |
| `velocity`, `angularVelocity`, `applyImpulse`, `applyForce` | push or spin a body | a kick, a throw, a hand swipe, wind that blows bubbles |
| `world.addEventListener('preStep', …)` | your code before every physics step | a "floaty" object (lift part of gravity, Football's slow shot), soft magnets, a gentle pull to a target (aim help; Hungry Truck pulls the poured balls to where the child can see them) |
| `body.addEventListener('collide', e => …)` | one body hit something | a sound and sparkles when the ball hits the floor or a pin falls |
| `world.addEventListener('beginContact' / 'endContact', …)` | any two bodies start or stop touching | count pins that touch the floor, "the ball is in the basket" |
| `body.isTrigger = true` | a zone that reports contacts but does not block | an invisible "goal zone", a basket, a garage door: success when a body enters |
| `collisionFilterGroup` / `collisionFilterMask` | which bodies can touch which | a character that must never block the ball (a keeper that always misses), decorations that do not collide |
| `linearFactor`, `angularFactor`, `fixedRotation` | lock movement or rotation on some axes | keep the game in the 2.5D plane (`linearFactor = (1, 1, 0)`), stop a character from falling over |
| `linearDamping`, `angularDamping` | slows a body down | calm, slow rolling (0.1–0.3); high damping for balloons and bubbles |
| `HingeConstraint` | a door or wheel axis | a swinging door, a seesaw, a wheel, a flap the child pushes |
| `PointToPointConstraint`, `DistanceConstraint`, `Spring` | joints, ropes and springs | a swing, a hanging piñata, a bouncy spring toy, a tail that wobbles, a hanging lamp (Traffic Light: a static anchor + a bob + `DistanceConstraint`, `linearFactor (1, 1, 0)`, no collisions) |
| `LockConstraint` | glue two bodies, remove it later | a tower that holds until the child touches it, then breaks apart |
| `RaycastVehicle`, `RigidVehicle` | a car with wheels and suspension | a toy car that bumps over blocks and ramps (more complex; try a scripted car first) |
| `world.raycastClosest(from, to, …)` | the first body on a line | "is something under the ball?", the hand line hits a block |
| `world.allowSleep`, `sleep` / `wakeup` events | resting bodies stop using time | "all blocks stopped moving" = the tower has fallen: start the next round. **Two sleeping bodies do not collide**: a kinematic body that must push things (a car, a tipping bed) needs `allowSleep = false` |

## 3. Toddler rules for physics

- **No fail state from physics.** A thing must never fall off the screen or get stuck forever:
  add invisible walls at the screen edges and a timeout that ends the action anyway (Football
  counts a goal after `flightTime + 2.5 s`).
- **Help the aim.** Take the side and strength from the child's move, then compute the velocity
  that reaches the target (Football `aimVelocity`). Every move succeeds.
- **Slow and soft:** low gravity, some damping, restitution at most 0.6 (a ball on the floor at
  low gravity: up to 0.7, for 2–3 visible bounces), no sudden fast objects toward the child. A
  flying object takes ≥ 1 s.
- **Safe reactions:** falling blocks and pins are fun; nothing breaks into pieces, nothing hurts a
  character.
- **Speed:** at most ~30 dynamic bodies; let resting bodies sleep; simple shapes. Remove every body
  from the world in `stop()` (Football: `destroyScene()` drops the whole world).
- **Units:** use world units of the mirror view (the screen is about 7.6 units high), meters in phone
  AR, or the model units of a toy when the physics happens inside a moving, scaled model (Hungry
  Truck: the world lives in the truck's frame, the balls are children of the truck, gravity =
  world gravity / model scale). Copy `body.position` and `body.quaternion` to the mesh after
  `stepWorld` every frame (`syncObject`).
- **Keep things visible:** check where things end up on the screen (Hungry Truck's balls first rolled
  off the screen edge behind the truck; a soft pull now brings them to the camera side).

## 4. The robot: animations and faces

Load once, clone per robot, free only the cloned materials in `stop()` (the geometry is shared
with the cached model). Code: `loadRobot()`, `makeRobot()`, `play()`, `removeRobot()` in
`web/games/goal/game.js`. Tint the `Main` material per robot (Football: blue and red).

| Clip | Use it for |
|---|---|
| `Idle` (loop) | waiting, between actions |
| `Walking`, `Running` (loop) | walk to a place; turn the root toward the walk direction |
| `Jump`, `WalkJump` (once) | a dive (with a lean group), a kick, a happy hop |
| `Wave` (once) | invite the child after ~9 s idle, say hello and bye |
| `Yes`, `ThumbsUp` (once) | praise after the child's success |
| `Dance` (loop) | the 5-star celebration (in `celebrateAt`) |
| `Punch` (once) | push a button, hit a drum; never toward the child |
| `Sitting`, `Standing` (once) | rest, then get up |
| `No` (once) | only for a playful "not this one" in a matching game, never after the child's move |
| `Death` | **never** (a fail-like, sad animation) |

Face morphs (`morphTargetDictionary` on the head meshes): `Surprised` (a dive, a surprise: good),
`Angry` and `Sad` (do not use with small children).

The robot faces +Z. A `lean` group between the root and the model lets you tilt and slide it (a
dive, a wobble) without touching the animation.

## 5. Adding another ready-made part

Only with a checked license (MIT, Apache, CC0, CC-BY with credit):
- a library: `web/vendor/<name>/` with its LICENSE, and a row in `web/vendor/README.md`;
- a model: `web/models/<name>/` with a README (source, author, license, animations).
Check that a library has no network code (`fetch`, `XMLHttpRequest`, `WebSocket`). Ask the user
before you add a new one. `check_game.mjs` allows imports from `../../vendor/` only for files that exist.
