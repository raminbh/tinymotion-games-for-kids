# Game patterns: from a body move to a game event

Each pattern says what the child does, how to detect it with the kit, the tap fallback for the
parent, and a real game that uses it (when one exists). Code assumes the template structure
(`K` = kit, `g` = state, `g.L` = layout). Screen y grows **down**.

Patterns marked *tested* run in a real game. Patterns marked *new* are not tested yet: give them
extra care in the browser test, and tell the user to try them with the child.

## 1. Touch to react (tested: traffic-light, template)

The child touches an object with a hand (or foot); it reacts.

```js
const z = zoneOf(obj);   // { x, y, r } in screen px, r >= 0.12 * innerHeight
if (K.elapsed - g.lastHit > 1.2) {
  const t = K.input.hitCircle(z.x, z.y, z.r);                     // hands, feet, motion, taps
  if (t) success(obj);
}
```
- Two zones close together: use `{ kinds: ['hand'], motion: false }` so motion does not hit both.
- Tap fallback: built in.

## 2. Hands up (tested: traffic-light)

```js
if (K.body.handsUp) { g.upFor += dt; if (g.upFor > 0.5 && !g.done) { g.done = true; success(); } }
else { g.upFor = 0; g.done = false; }
```
- Needs Pose (not in motion-only mode). Tap fallback: a tap anywhere (`onTouch`) or on a big button object.

## 3. Walk to a side / cross the space (tested: cross-street)

```js
const c = K.body.center;
if (c) { g.sideAt = K.elapsed; g.side = c.x < g.leftEdgePx ? 'left' : c.x > g.rightEdgePx ? 'right' : 'middle'; }
else if (K.elapsed - g.sideAt > 1) g.side = null;   // keep the last side for 1 s when tracking drops
```
- Use 2% of the width as hysteresis at each edge, so the side does not flicker.
- Target side = the side opposite the child. Show it with a big star and arrows on the floor.
- Tap fallback: a tap on the target side area finishes the walk.
- Tell the parent: about 3 m of clear floor.

## 4. Freeze / move (red light, green light) (tested: cross-street "wait on red")

```js
const c = K.body.center;
if (c) {
  if (!g.anchor || Math.hypot(c.x - g.anchor.x, c.y - g.anchor.y) > 0.03 * innerWidth) {
    g.anchor = { ...c }; g.stillFor = 0;                // moved: start a new still period here
  } else g.stillFor += dt;
}
if (g.phase === 'freeze' && g.stillFor > 2.5 && !g.starGiven) { g.starGiven = true; success(); }
```
- Measure the drift from an anchor point, not frame to frame (tracking noise adds up).
- During "move": any motion is fine, there is nothing to fail.
- Needs Pose for a still child (motion-only cannot see a still child). Tap fallback: parent tap.

## 5. Jump (new)

The head point (nose) goes up fast, then comes back.

```js
const head = K.body.points.find((p) => p.kind === 'head');
if (head) {
  g.headBase = g.headBase == null ? head.y : g.headBase + (head.y - g.headBase) * Math.min(dt * 1.5, 1); // slow baseline
  const up = (g.headBase - head.y) / innerHeight;           // > 0 when higher than usual
  if (!g.inJump && up > 0.06 && head.vy < -0.5 * innerHeight) { g.inJump = true; success(); }
  if (g.inJump && up < 0.02) g.inJump = false;
}
```
- Toddlers jump only a little (often both feet do not leave the floor). Keep the thresholds low,
  and also accept a fast "bounce" (the body center goes down, then up).
- Fallback: `motionIn` over the body area > 0.35 for a short time, and the parent tap.
- Cooldown 0.8 s.

## 6. Wave (new)

A hand moves left-right fast, 2 or more direction changes in about 1 s.

```js
for (const h of K.body.points.filter((p) => p.kind === 'hand')) {
  const dir = Math.sign(h.vx);
  if (Math.abs(h.vx) > 0.4 * innerWidth && dir !== g.lastDir) {
    g.flips = K.elapsed - g.lastFlip < 0.6 ? g.flips + 1 : 1;
    g.lastFlip = K.elapsed; g.lastDir = dir;
    if (g.flips >= 2) { g.flips = 0; success(); }
  }
}
```
- Fallback without Pose: `motionIn` in a zone above the shoulders.
- A wave zone can also be a plain touch zone (pattern 1) at hand height: simpler and more robust.

## 7. Squat / get small (new)

The head goes down by more than 15% of the screen height from its standing baseline (take the
baseline while the child stands, for example the median head y over the last 3 s), for 0.4 s.
Fallback: tap. Good for "hide", "become a small mouse", "duck under the bridge".

## 8. Catch falling things (new)

Objects fall slowly from the top (≥ 3 s to cross the screen for age 2–3). A touch (pattern 1) on a
falling object = catch. Objects that reach the bottom do not "miss": they land softly, bounce,
and roll away. At most 1–2 objects at once. Good for leaves, bubbles, stars, fruit, snow.

## 9. Pop / collect (tested in the template)

Several (1–3) objects float. Each touch pops one. A new one appears after 1 s somewhere else.
The simplest pattern. Good first game for any theme (bubbles, balloons, fish, butterflies).

## 10. Match the color (new, age 3+)

The voice says a color ("red where?"). Two or three objects of different colors. Touching the
asked color = success. Touching another color = it just bounces and says its own color (no "wrong").
Use the existing color words `red blue yellow green`.

## 11. Follow the pose (new, age 3+)

A friendly character shows a pose (arms up, arms out, hands on head). The child copies. Check with
hand points relative to the head point and the body center. Accept a rough match; give the star
after 2 s anyway with the parent's help tap. Keep to 2–3 poses.

## 12. Count with voice (new, age 3–4+)

The child touches 3 objects; the voice counts "one, two, three!" and the reward comes on the last.
Needs new number words (`one`, `two`, `three`) in `voiceClips` and in `words` of every `web/lang/<code>.js`.

## 13. Hand to mouth (eating; tested in the browser with simulated points: bite-drive)

A seated child brings a hand (or a spoon in the hand) to the mouth, then down again.

```js
const mouths = K.body.points.filter((p) => p.kind === 'mouth');          // else: head point + 0.12 * size down
const scale = K.body.size || 0.18 * innerHeight;                          // shoulder width in px
const d = Math.min(...hands.map((h) => Math.hypot(h.x - m.x, h.y - m.y))) / scale;
if (d < 0.55) { g.near += dt; g.away = 0; } else if (d > 0.95) { g.away += dt; g.near = 0; }
if (g.away > 0.5) g.armed = true;                                        // the hand went back down
if (g.armed && g.near > 0.2) { g.armed = false; if (K.elapsed - g.lastBite > GAP) success(); }
```
- Keep the last mouth place for ~1.5 s: a hand or a spoon covers the face during a bite.
- **Never reward speed** in a real-food game: a minimum gap between counted bites (8 s default),
  and a fast bite inside the gap uses up `armed` without a reward.
- The camera sees a hand at the mouth, not food. Give the parent a tap anywhere (`onTouch`) and
  an option to turn camera counting off.
- Not tested with a real child and camera yet: tell the user to try it.

## 14. Kick a ball (tested in the browser with simulated feet: goal)

The ball lies at the child's feet. A foot (or hand) that moves fast inside the ball zone kicks it;
the ball flies to the side the foot moved to.

```js
const z = ballZone();                                    // r >= 0.14 * innerHeight, at the feet
const t = K.input.hitCircle(z.x, z.y, z.r, { kinds: ['foot', 'hand'], motion: true, minMotion: 0.28 });
if (t) {
  const size = K.body.size || 0.12 * innerHeight;        // shoulder width in px
  let ok = true, dir = 0;
  if (t.source === 'body') {
    ok = Math.hypot(t.vx, t.vy) / size > 2.2;            // standing next to the ball is not a kick
    if (Math.abs(t.vx) > 0.8 * size) dir = Math.sign(t.vx);
  }
  if (!dir) dir = Math.sign(z.x - t.x) || 1;             // a touch left of the ball sends it right
  if (ok) kick(dir);
}
```
- A toddler kick lasts ~0.2 s (5–6 tracking frames): the direction is rough. Help the aim so every
  kick reaches the target; keep the side from the foot.
- The feet must be in the picture: camera 2.5–3 m away, a bit lower. Tap fallback: built in.
- After ~13 s without a kick, a demo kick (no star) shows what happens; stop the demos after 3
  in a row so the game does not play alone.

## 15. Steer with tilted arms (tested in the browser with simulated hands: drive-car)

The child holds both arms out (a steering wheel, airplane wings) and tilts them. Something moves
to the side of the lower hand. Level arms bring it back to the middle.

```js
const hands = K.body.points.filter((p) => p.kind === 'hand');
const mid = head ? head.x : K.body.center?.x;                  // split the hands at the head
const l = avg(hands.filter((p) => p.x < mid)), r = avg(hands.filter((p) => p.x >= mid));
const size = K.body.size || 0.12 * innerWidth;
if (r.x - l.x > 1.1 * size) {                                  // arms out, not hands together
  const a = Math.atan2(r.y - l.y, r.x - l.x);                  // > 0: the right hand is lower
  const steer = Math.sign(a) * clamp((Math.abs(a) - 0.09) / (0.45 - 0.09), 0, 1);
  g.targetX = steer * maxX;                                    // position control
}
```
- Use **position control** (tilt = place), not speed control (tilt = turn rate): a toddler cannot
  learn to stop an overshoot. Let the object drive to the place with a soft start and stop.
- Dead zone ~5°, full steer at ~26°: a toddler tilts only a little.
- Keep the arm mode for ~0.6 s when a hand drops out, then fall back to the body center (walk or
  lean, pattern 3). Motion-only mode has no hands: the walk fallback still works.
- Show the steering: a small wheel that turns with the arms tells the child the game sees him.
- Tap fallback: a tap anywhere sends the object to that place (`onTouch`).
- Not tested with a real child and camera yet.

## 16. A driver's view with the camera as the sky (tested in the browser with simulated hands: road-trip)

The child sits in a vehicle and looks down a 3D street. The world comes toward him. This is the
"car game" look, but the mirror rule still holds: the child must see himself.

```js
// start(): the game owns the camera until stop()
kit.view.setup();                         // resets the kit camera first
kit.camera.fov = 50; kit.camera.far = FAR + 20; kit.camera.updateProjectionMatrix();
// update(): the camera only moves across the road; the world moves toward it (+z)
cam.position.set(g.carX, EYE, 0);
cam.rotation.set(0.11, -yaw, 0, 'YXZ');   // look up a bit: the horizon sits low, ~62% from the top
for (const it of g.scenery) { it.z += speed * dt; if (it.z > NEAR_END) place(it, it.z - SPAN); }
// stop(): kit.view.setup() puts the mirror camera back for the next game
```
- **Draw nothing above the horizon.** No sky, no clouds: the canvas is transparent, so the camera
  picture is the sky, and the child sees himself in the middle. Trees and houses stand only at the
  sides. Grass and road are see-through (opacity 0.55–0.8) over the child's legs.
- Fade the ground out at the far end with an `alphaMap` (a canvas gradient). Let far things grow in
  (`scale` from 0 over the last ~20 units) instead of popping up at the horizon.
- **No missed targets:** when the vehicle is not in line with the target, it slows down and stops
  in front of it and waits (`speed ∝ distance − stopDistance`). In line, it drives on and catches it.
  Steering across the road works also while it stands.
- Keep the dashboard small: a thin hood band at the bottom edge and a small steering wheel
  (about 20% of the screen width) that turns with the arms. Check with a screenshot: `squash()`
  sets `scale`, so do not use it on a part that has its own scale.
- Keep stops (a red light) far enough away that the object stays below the star bar and the ✕ button.
- Steering: pattern 15 (tilted arms, walk fallback). A tap on the left or right part steers there.
- Speed: ~260 draw calls and ~30k triangles ran at 60 FPS in the desktop test browser. Share one
  material per color between the scenery pieces.
- Not tested with a real child and camera yet.

## 17. Hold to select (kit helper, tested in the browser with simulated hands)

A ring fills while the hand stays on the target. Use it when quick, accidental touches must not
count: a choice between two things ("which ball?"), a menu with the hands, a "ready?" button.

```js
const h = kit.hold('left', x, y, r, { seconds: 0.8, hex: 0xff5252 });   // every frame
if (h.done) choose('left');
```
- 0.6–1 s for a toddler. Longer feels like nothing happens.
- Not for the main fast loop of a game (touch a ball): there, a direct touch is more fun.
- The empty ring shows only while something holds it, so targets do not get busy outlines.
- A parent tap selects at once.

## Kit features every mirror game gets

- Glowing mittens on the hands (`handMarks`): no code needed. Turn them off with
  `handMarks: false` in the plugin when they would cover something important (a face while eating).
- "Play with a parent" (`settings.together`): the parent's hands touch zones too. Read one-body
  moves (arm steering, hand to mouth) from `kit.body.childPoints`, not `points`.
- The goodbye wave at the end of the play time: the robot waves and the voice says "bye".

## Theme ideas to patterns

| The child loves | Good pattern | Moment of joy |
|---|---|---|
| cars, trucks | 1 (touch the light / horn), 3, 4, 15 (steer the car), 16 (driver's view) | the car honks and drives |
| trains | 6 or 1 (wave to the driver), 4 | the train toots and leaves the station |
| dinosaurs | 5 (stomp/jump), 7 | the dinosaur stomps, the ground shakes (camera shake ≤ 0.2 s) |
| animals | 1, 10 | the animal makes its sound (add a synth sound if needed) |
| balls | 9, 8, 3 (walk to the ball, hungry-truck), 14 (kick, goal) | the ball bounces, a truck eats it, goal! |
| football | 14 (kick into a goal), 8 (catch a slow shot) | the net shakes, the keeper dives too late |
| food, eating | 1 (feed a character, hungry-car), 13 (real meals, bite-drive) | the toy chews "nom nom nom" |
| bubbles, balloons | 9, 8 | pop + sparkle |
| space, rockets | 2 (hands up = launch), 7 (squat = count down) | the rocket flies up |
