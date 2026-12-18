# Kit API details

The plugin contract and the list of `kit` fields are in `web/games/README.md`. Read that first.
This file adds the details you need to write a game that works the first time.
When this file and the code disagree, the code wins: check `web/kit/*.js`.

## Life cycle (web/kit/core.js)

- `app.js` calls `Voice.register(game.voiceClips)` (a list of word keys) and `addOptionDefaults(game.options)` for every
  game at boot. Option values are in `kit.settings[key]` (a select with a number default is saved as a number).
- `start(kit)` runs once when the child's card is clicked. It may be `async`. If it throws, the kit stops the game.
- `update(dt, kit, xrFrame)` runs every frame. `dt` is at most 0.05 s. `kit.elapsed` = seconds since start.
- Taps that no `hitCircle()` used in this frame go to `onTouch(touch, kit)` after `update`.
- `resize(kit)`: call `kit.view.update()`, then rebuild the scene (simplest: `destroyScene(); buildScene();`).
- The play-time limit ends the session only when `canEnd(kit)` returns true (default true). Return
  false in the middle of an action (for example, while the child crosses).
- `kit.reward.star()`: the 5th star starts the celebration after `celebrateDelay` ms (default 1700):
  confetti at `celebrateAt(kit)` (a `Vector3`), fanfare, clap, the "bravo" voice, then the stars reset.
- `stop(kit)` runs on exit (✕ held 1.2 s) and on a new start. Remove all scene objects, free GPU
  memory, hide the hint. The kit itself closes the camera, cancels the voice and clears confetti.
- `kit.running` is false after the session ended or stopped. Use `kit.delay(callback, ms)` instead of `setTimeout` so actions cannot run during the next game.

## The mirror view (web/kit/view.js)

- `kit.view.setup()` puts a perspective camera (fov 35) at z = 12, looking at the play plane z = 0.
- Place objects in **world units** on that plane. `kit.view.bounds` = `{ left, right, top, bottom,
  width, height }` of the visible plane (about 7.6 units high; the width depends on the screen).
  Compute all sizes from `bounds` in `layout()`, so the game fits every screen.
- Depth: objects at z 0..1 are in front of the plane. Use small z steps (0.05–0.6) to order layers.
  Flat backgrounds: z < 0, `depthWrite: false`, `renderOrder` < 0, `transparent` with opacity 0.8–0.9
  so the child still sees himself through them.
- Do not cover the child's picture with big opaque areas. He must see his own body.
- Keep the top 12% of the screen free (the star bar) and the top right corner (the ✕ button).
- `kit.view.toScreen(vec3)` → `{x, y}` pixels. `kit.view.toWorld(x, y, z = 0)` → `Vector3`.
  `kit.view.pxPerUnit()` → pixels per world unit at z = 0 (use it for touch radii).

## Input (web/kit/input.js)

All input positions are **screen pixels of the mirrored picture** (what the child sees).

- `kit.input.hitCircle(x, y, r, { kinds = ['hand', 'foot'], motion = true, minMotion = 0.22 })`
  checks, in this order: (1) a tap inside the circle (marks it used), (2) the nearest body point of
  the given kinds, (3) the share of moving cells ≥ `minMotion`. Returns
  `{ x, y, vx, vy, kind: 'tap'|'hand'|'foot'|'head'|'motion', source: 'pointer'|'body'|'motion' }` or `null`.
  - Call it every frame for each zone, and use a cooldown (1–1.5 s) after a success.
  - Tap only (parent help): `{ kinds: [], motion: false }`.
  - Hands only, no motion: `{ kinds: ['hand'], motion: false }` (stricter; use for small zones close together).
- `kit.input.motionIn(x, y, r)` → share 0..1 of moving cells in the circle.
- `kit.hold(key, x, y, r, { seconds = 0.8, hex, kinds, motion, minMotion })` → `{ done, progress, touch }`.
  Hold to select (pattern 17): call it every frame for each target, like `hitCircle`. A ring fills
  while something stays in the circle and empties twice as fast when it leaves; `done` is true in
  one frame when it is full, then the hand must leave once before the next select. A parent tap
  selects at once. The kit draws the ring on top (any camera) and removes it when the game stops.
- `kit.body` (updated about 30 times per second when the camera works):
  - `people`: number of people that Pose sees.
  - `points`: `[{ x, y, vx, vy, kind, source: 'body', person }]`. Kinds: `hand` (wrists, fingers),
    `foot` (ankles, toes), `head` (nose), `mouth` (the two mouth corners; eating games).
    `hitCircle` uses only the kinds you pass (default hands and feet), so `head` and `mouth` never
    touch a zone by accident. `vx, vy` are smoothed pixel velocities per second (y grows down).
  - `center`: `{ x, y }` (hips, else shoulders, else the motion centroid) or `null`. No velocity: keep
    the previous value in your state if you need one.
  - `handsUp`: both wrists above the nose.
  - `size`: the shoulder width in screen pixels (smoothed), or `null` when the shoulders are not
    seen. Use it as the scale for distances near the body (for example "hand at the mouth" =
    closer than 0.55 × `size`), so the rule works near and far from the camera.
  - `seenFor`: seconds a person has been seen without a break (use it to hide the setup hint).
  - `fps`: tracking updates per second.
  - `followed`: id of the followed child, or `null`. With the parent setting "Follow one child"
    (default on) `points`, `center`, `handsUp` and `seenFor` come only from that child; `people`
    counts everyone. `point.person` is a stable person id; `point.lm` is the MediaPipe landmark id
    (odd = the person's left side).
  - `child`: id of the child (the lowest head). `childPoints`: only the child's points.
    With "Play with a parent" (`settings.together`, default off) `points` has everybody, so the
    parent's hands touch zones too, but `center`, `size` and `handsUp` still come from the child.
    Read moves of one body from `childPoints` (arm steering, hand to mouth), not from `points`.
  - Points and `center` are smoothed with a One Euro filter (little jitter when still, little lag
    in fast moves). Do not add more smoothing on top of them; it only adds lag.
- Parent setting "Touch detection": `both` (default), `body` (Pose only), `motion` (motion only).
  In `motion` mode there are no `points`, and `center` exists only while the child moves.
  A game that needs "stand still" must accept this: give the star by a parent tap too.

## Voice (web/kit/voice.js)

- `kit.voice.say(['red', 'stop'])` plays the clips in order and returns a Promise.
  A missing clip uses an available offline voice in the selected language
  (`words` in `web/lang/<code>.js`). Recordings are stored per language (`fa:red`, `en:red`).
- `kit.voice.phrase(name, slots)` → word keys in the order of the voice language.
  `phrase('thingColor', { thing: 'car', color: 'red' })` → `['car', 'red']` (fa), `['red', 'car']` (en).
  `phrase('askWhere', { thing: 'ball' })`. Add a new phrase to `phrases` in every language file.
- `kit.voice.lastAt` = `kit.elapsed` of the last voice. Do not talk more than once every ~2 s.
- `kit.voice.cancel()`, `kit.voice.has(key)`.
- Kit words (`KIT_WORDS` in voice.js): `car ball red blue yellow green where bravo bye`. Words in games:
  `stop go` (traffic-light, cross-street), `ready` (cross-street), `hungry yum full` (hungry-car,
  hungry-truck), `apple banana pear grapes` (hungry-car), `bite` (bite-drive), `goal kick keeper catch` (goal). All words: `words` in `web/lang/en.js`.
- `bravo` is said by the kit at the celebration. You may also say it on a big success.

## Sound (web/kit/audio.js)

Synthesized, no files: `horn(vol) boing(vol) pop() blip() sparkle() engine() clap() brake(vol) quack() ding() fanfare() munch(vol)`
(`munch` = a soft "nom nom nom" when a toy eats).
Use `blip` for "nothing happened" taps and prompts, `ding`/`sparkle` for success, soft `brake(0.6)`.

## Effects and HUD

- `kit.fx.burst(pos, { n = 40, hex, power = 1, size, floor })`: a reward burst at a `Vector3`:
  paper confetti, twinkling stars and sparkles (`hex` = the main color).
  In `start()` / `buildScene()` set `kit.fx.defaults = { size, floor }`: in the mirror view
  `size` ≈ 0.4 × the main object size in world units (2–4), `floor` = the world y where pieces land.
- `kit.hud.hint(true, { icon, textKey: 'hint', middle })`: a card for the parent. The text is
  `games['<id>'].hint` in the menu language, plus a line in the voice language when it is different.
- `kit.t(key)`: text in the menu language (`t('hint')` = the game's key, `t('ui.statusTV')` = a kit key).
  `kit.i18n` has `voice`, `ui` (language codes), `word(key)`, `both(key)`.
  The template shows the camera-distance hint until the child is seen for 1.5 s or 10 s pass.

## Shared models

- `kit/toys.js` (built in meters, sit on y = 0; scale them up for the mirror view):
  - `makeCar(hex)` → `{ body, wheels, eyes, smile, radius: 0.22 }`. Hide `smile` when the game draws
    its own open mouth on the front (see `hungry-car`: a dark disc + a pink tongue at x = 0.1725). About 0.34 long, 0.2 high. Faces local +X.
    Rounded glossy toy car with a face. Make the eyes blink: `const blink = createBlink()` once,
    then `blink(model.eyes, dt)` every frame (`kit/anim.js`).
    Spin `wheels` (meshes) with `rotation.z` when it drives. To face the child: `body.rotation.y = -π/2`
    and tilt a parent group `rotation.x ≈ 0.45` (see cross-street).
  - `makeBall(hex)` → `{ body, ball, radius: 0.11 }`. `ball` sits at y = radius; set `ball.position.y = 0`
    to center it on the group.
  - `makeShadow(r)`, `COLORS` = `[{ key: 'red'|'blue'|'yellow'|'green', hex }]`, `disposeTree(root)`.
  - `toyPaint(color, extra)`: glossy toy-plastic material (clear coat). Use it for your own models.
- `kit/lights.js`: `buildTrafficLight({ x, y, lampR, step, vertical, cableTop, keys, split })` →
  `{ root, lamps: { red, yellow, green }, housingW, housingH }` (`keys` = which lamps, default all three;
  `split: true` = each lamp in its own small housing on its own cable, nothing between them: keeps the
  middle of a mirror game free so the child sees himself), `showLamp`, `animateLamps`,
  `disposeGroup(scene, root, lamps)`, `LAMP_HEX`.
- `kit/street.js`: `makeRoad({ length, width, vertical, curb, opacity })` → a semi-transparent
  asphalt road with curbs, centered at (0, 0). Set its `position`; it is removed with your scene root.
- New models: build them in the game file from three.js shapes, in a `makeX()` function, at a size of
  about 1 world unit, then scale from `layout()`. Friendly faces (big eyes, smile) on characters.
  Use `toyPaint(color)` and rounded shapes (`RoundedBoxGeometry` from `three/addons/geometries/RoundedBoxGeometry.js`;
  `three/addons/...` imports are allowed, they come from the same import map as `three`,
  spheres, capsules) with bright, saturated colors.
- Ready-made parts (local copies only, see `web/vendor/README.md` and `web/models/robot/README.md`;
  which feature fits which game: [ready-parts.md](ready-parts.md)):
  - Physics: `import { CANNON, createWorld, stepWorld, ... } from '../../kit/physics.js'` (helpers:
    `createWorld({ gravity })`, `floaty(world, body, g)`, `contact(world, matA, matB, { friction, restitution })`,
    `addFloor(world, y, mat)`, `addBox(world, x, y, z, hx, hy, hz, mat)`, `aimVelocity(p, q, t, g)`,
    `stepWorld(world, dt)`, `syncObject(body, obj)`, `clearWorld(world)`). Use the game's units; set the
    gravity lower than real (the goal game uses 14 units/s²) so a toddler can follow the ball. Call
    `stepWorld` in `update()`; copy body positions to the meshes; `clearWorld` in `stop()`.
  - Animated robot: `GLTFLoader` + `SkeletonUtils.clone` + `AnimationMixer` (clips Idle, Walking,
    Running, Jump, Wave, Yes, ThumbsUp, Dance, ...; face morphs Angry, Surprised, Sad). Load the file
    once and cache it; in `stop()` free only the cloned materials (the geometry is shared). Do not use
    the `Death` clip.
- Light: the kit sets it for all games (white sky light, warm ground light, sun, soft studio
  reflections, no tone mapping). Do not add lights; colors stay exactly as you give them.

## Animation (web/kit/anim.js)

- `popIn(t, dur = 0.45)` → scale factor for something that appears (0 → a little over 1 → 1).
- `createBlink()` → `blink(eyes, dt)`: eyes squash shut for 0.16 s every 2 to 5 s.
- `squash(obj, amount, base = 1)`: amount > 0 = flat and wide (landing), < 0 = thin and tall (flying).
  Scales around the object's origin: use the toy's `body` group, whose origin is on the floor.
- `spring(state, target, dt)` with `state = { x, v }`: a soft wobble toward a value.
- `ease.outBack`, `ease.outCubic`, `ease.inOutSine`.
- Toddler rule: soft and slow. Nothing flashes faster than 3 times per second.

## Start screen picture

- Optional plugin fields: `art` (a 200 x 160 SVG next to game.js, `new URL('./card.svg', import.meta.url).href`)
  and `cardColor` (a soft hex color). Without `art` the start screen shows the emoji `icon`.
  Draw the picture in the same friendly style as the existing cards (round shapes, faces).

## Test in the browser

The page exposes `__app` (`games`, `start(id)`) and `__kit` (the kit). A game's `debug: g` is
`__app.games.find(x => x.id === '<id>').debug`.

1. `python serve.py 8765`, open `http://localhost:8765` (no cache, so edits show on reload).
2. Start: `await __app.start('<id>')`. The test browser usually has no camera. Then `kit.body` is
   not updated by tracking, and **you can set it by hand** to simulate the child:
   ```js
   Object.assign(__kit.body, { people: 1, seenFor: 2, center: { x: 900, y: 500 },
     points: [{ x: 640, y: 200, vx: 0, vy: 0, kind: 'hand', source: 'body', person: 0 }] });
   ```
   Set it again before each check (and clear `points` after a touch).
3. Parent tap: dispatch a pointer event on the canvas at a zone center:
   ```js
   const p = __kit.view.toScreen(g.target.root.position);
   document.querySelector('#stage canvas').dispatchEvent(
     new PointerEvent('pointerdown', { clientX: p.x, clientY: p.y, bubbles: true }));
   ```
4. Wait in a **separate** evaluate call after the start: the game clock may not move during the
   first long evaluate after a page load.
5. Check `__kit.reward.stars`, the `debug` state, and the console errors. Take a screenshot at 1280×720.
6. Exit: `__kit.exit()`.
