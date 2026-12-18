# Writing a game

Each game is one folder `web/games/<id>/` with a `game.js` that exports a plain object.
Add it to `web/games/registry.js` and it appears on the start screen.

Look at the real games first:
- `traffic-light/game.js` – TV + camera game (mirror view, hands / motion / taps).
- `cross-street/game.js` – TV + camera game that uses the body center (walk left / right) and a phase loop.
- `hungry-car/game.js` – touch zones on the sides + one central character that reacts (eat, chew, a happy drive and return).
- `hungry-truck/game.js` – walk to an object (body center x) or touch it; the truck parks at alternating sides. Physics in a model's own frame: balls pile up in the bed, a kinematic bed tips them out.
- `drive-car/game.js` – steer with tilted arms: the two hand groups (split at the head), the tilt angle sets the car position (position control, no overshoot); falls back to the body center (walk / lean) and parent taps anywhere (`onTouch`).
- `road-trip/game.js` – a driver's view (first person): the game sets its own camera (`kit.camera` position, rotation, `fov`) and puts it back with `kit.view.setup()` in `stop()`; the world moves toward the camera and is recycled; nothing is drawn above the horizon, so the camera picture is the sky and the child still sees himself; the ground fades out with an `alphaMap`; the same arm steering as `drive-car`.
- `goal/game.js` – ready-made parts: cannon-es physics for the ball (through `../../kit/physics.js`) and an animated glTF character (`GLTFLoader`, `SkeletonUtils.clone`, `AnimationMixer`, local file in `web/models/robot/`); kick direction from the foot velocity; a demo after 13 s idle; two rounds that switch roles.
- `bite-drive/game.js` – a seated game: hand-to-mouth detection (`mouth` points, `body.size`), with a minimum gap (no reward for speed) and parent taps anywhere (`onTouch`).
- `toy-hunt/game.js` – phone AR game (WebXR floor, 3D taps); the found floor is a physics floor (bouncing balls, kinematic cars).
- `traffic-light/game.js` also shows a small physics use: each lamp is a pendulum (`DistanceConstraint`).

## The plugin object

```js
export default {
  id: 'traffic-light',                      // folder name, unique
  title: 'Traffic Light',                   // English fallback; texts are in web/lang/<code>.js
  icon: '🚦',                                // big picture on the start screen (an emoji)
  art: new URL('./card.svg', import.meta.url).href, // optional: a drawn start-screen picture (used instead of icon)
  cardColor: '#e9fbef',                      // optional: soft card color on the start screen
  setup: 'mirror',                           // 'mirror' (TV + camera) | 'phone-ar'
  ageMin: 2,
  voiceClips: ['red', 'stop'],               // word keys the parent records (shared by key)
  options: [                                 // shown in Parent settings under the game
    { key: 'tlDuck', type: 'checkbox', icon: '🦆', default: true },
    // { key, type: 'select', icon, default, choices: [{ value }] }
  ],
  status: (kit) => kit.t('ui.statusTV'),     // optional small text under the button
  handMarks: false,                          // optional: no glowing mittens on the hands in this game (default: shown)
  celebrateDelay: 1400,                      // optional, ms after the 5th star

  start(kit) {},                             // build the scene; may be async
  update(dt, kit, xrFrame) {},               // every frame while playing
  onTouch(touch, kit) {},                    // taps that no hitCircle() used (misses)
  resize(kit) {},                            // optional: window size changed
  canEnd(kit) { return true; },              // optional: may the time limit end now?
  celebrateAt(kit) { return vector3; },      // optional: where the 5-star confetti flies
  stop(kit) {},                              // remove everything start() made
};
```

Use unique option keys (prefix them with a short game id, for example `tlDuck`).
Reuse voice keys that exist: `car ball red blue yellow green where bravo bye stop go ready hungry yum full bite apple banana pear grapes`.

## Languages: no text in the game file

All text for people is in `web/lang/<code>.js` (`en.js` is the master file, `fa.js` is Persian).
A game adds its own block to **every** language file:

```js
games: {
  'traffic-light': {
    title: 'Traffic Light',
    hint: 'Put the camera 2–3 m from your child.',   // shown with kit.hud.hint(true, { icon, textKey: 'hint' })
    opt: { tlDuck: 'A duck crosses the street on red' },  // select choices: <key>_<value>
  },
},
```

New voice words go in `words` of every language file (`stop: 'stop!'`, `stop: 'وایسا!'`).
For phrases of two words whose order depends on the language, use
`kit.voice.say(kit.voice.phrase('thingColor', { thing: 'car', color: 'red' }))`.
Check with `node tests/lang.test.mjs`. To add a language, see `skills/kit-language/SKILL.md`.

## What `kit` gives a game

| Field | Use |
|---|---|
| `kit.THREE`, `kit.scene`, `kit.camera`, `kit.renderer` | three.js. Add your objects to `kit.scene`, remove them in `stop()`. |
| `kit.view.setup()` | Mirror games: camera looks at the play plane z = 0. |
| `kit.view.bounds` | `{left, right, top, bottom, width, height}` of the visible plane in world units. |
| `kit.view.toScreen(vec3)` / `toWorld(x, y, z)` / `pxPerUnit()` | Convert between world and screen pixels. |
| `kit.startTracking()` | Mirror games: open the camera (mirrored) and start body + motion tracking. Does not block. |
| `kit.input.hitCircle(x, y, r, { kinds, motion, minMotion })` | Is a hand / foot / motion / tap inside this screen circle? Returns a touch `{x, y, vx, vy, kind, source}` or `null`. Call every frame and use a cooldown. |
| `kit.hold(key, x, y, r, { seconds, hex, kinds, motion })` | Hold to select: a ring fills while a hand stays on the target (screen pixels); a parent tap selects at once. Call every frame; returns `{ done, progress, touch }`, `done` is true in one frame, then the hand must leave once. Quick accidental touches do not count. |
| `kit.input.motionIn(x, y, r)` | Share (0..1) of moving pixels in a screen circle. |
| `kit.body` | `{people, points, center, handsUp, size, seenFor, fps, followed}`. Point kinds: `hand`, `foot`, `head` (nose), `mouth` (mouth corners). `size` is the shoulder width in screen pixels (or `null`): use it as the scale for distances near the body. `center` is the body center in screen pixels (hips, else shoulders, else motion), smoothed. `points` are smoothed with a One Euro filter (`kit/tracking/filter.js`); `point.person` is a stable person id (`kit/tracking/people.js`). With the setting "Follow one child" (`settings.oneChild`, default on), `points`, `center`, `handsUp` and `seenFor` come only from the followed child (`followed` = its id); `people` still counts everyone. `child` is the child's id and `childPoints` only the child's points: use `childPoints` for moves of one body (arm steering, hand to mouth). With "Play with a parent" (`settings.together`, default off) `points` has everybody (touches count for both), but `center`, `size` and `handsUp` still come from the child. |
| `kit.sound` | `horn boing pop blip sparkle engine clap fanfare brake quack ding munch`. |
| `kit.voice.say(['red', 'stop'])` | Plays the parent's clips in order. Missing clips use local text-to-speech or stay silent if no matching offline voice is available. |
| `kit.voice.phrase(name, slots)` | Word keys in the word order of the voice language (`thingColor`, `askWhere`). |
| `kit.t(key)` | Text in the menu language. In a game, `t('hint')` reads `games.<id>.hint`; `t('ui.statusTV')` reads `ui`. |
| `kit.reward.star()` | +1 star. 5 stars = automatic celebration with the word `bravo`. |
| `kit.fx.burst(pos, { n, hex, power, size, floor })` | Reward burst: paper confetti, twinkling stars and sparkles (`hex` = the main color). Set `kit.fx.defaults = { size, floor }` in `start()`. |
| `kit.hud.hint(on, { icon, textKey, middle, tilt })` | A help card for the parent. `textKey: 'hint'` = `games.<id>.hint`, in the menu language plus the voice language. |
| `kit.settings` | All settings, including your options. |
| `kit.elapsed` | Seconds since the game started. |
| `kit.delay(callback, ms)` | Run an action after a delay in milliseconds. The kit cancels pending actions when the game stops or reaches its time limit. |
| `kit.xr` | Phone AR: `supported`, `start()`, `hitTestSource`, `referenceSpace`. |
| `kit.video` | Camera video: `open()`, `close()`, `ready`, `toScreen(u, v)`. |

`kit/street.js` has `makeRoad({ length, width, vertical, curb, opacity })`: a semi-transparent asphalt road with curbs, centered at (0, 0); set its `position`. Remove it with the rest of your scene in `stop()`.

`kit/anim.js` has animation helpers (import them like `toys.js`): `createBlink()` → `blink(model.eyes, dt)` every frame; `popIn(t)` → scale factor for something that appears; `squash(obj, amount)` (amount > 0 = flat, < 0 = tall; scales around the origin, so use the toy's `body` group); `spring(state, target, dt)`; `ease.outBack / outCubic / inOutSine`. Keep motion soft: nothing flashes faster than 3 times per second.

`kit/toys.js` has shared models: `makeCar(hex)` → `{ body, wheels, eyes, smile, radius }` (hide `smile` when you draw your own mouth, see `hungry-car`), `makeBall(hex)` → `{ body, ball, radius }`, `makeShadow(r)`, `toyPaint(color, extra)` (glossy toy plastic material for your own models), `COLORS`, `disposeTree(root)`. The kit sets the light for all games: a white sky light, a warm ground light, a sun, and soft studio reflections (`scene.environment`). There is no tone mapping, so colors stay exactly as given; do not add your own lights unless the game needs a special effect.
`kit/lights.js` has a friendly traffic light: `buildTrafficLight({ x, y, lampR, step, vertical, cableTop, keys, split })` (`keys`: which lamps, default all three; `split: true`: separate lamps with nothing between them, so the middle of the screen stays free; each lamp then hangs in `lamp.hang`, a group at the top of its cable: turn `hang.rotation.z` to swing it, and read the lamp place with `lamp.group.getWorldPosition()`), `showLamp(lamps, key, animate)`, `animateLamps(lamps, key, elapsed, dt)`, `disposeGroup(scene, root, lamps)`, `LAMP_HEX`.

A game may expose `debug: state` for browser tests (`__app.games.find(g => g.id === '<id>').debug`).

A coding agent can write a new game for you with the game-maker skill in `skills/kid-motion-game/`.
Check any game with `node skills/kid-motion-game/scripts/check_game.mjs <id>`.

## What the kit adds to every mirror game

- **Glowing mittens** on the hands (setting `handMarks`, default on): the child sees where the camera
  sees his hands. Gold for the child, blue for other people with "Play with a parent". Drawn on top of
  the scene with any camera. Turn them off for a game with `handMarks: false` (for example a meal game).
- **The goodbye wave**: when the play time is over, the robot pops up in the middle, waves, and the voice
  says `bye`; after 4 s the goodbye screen comes. Nothing to do in the game (keep `canEnd` honest).

## Toddler rules (every game)

1. Whole-body moves. Touch zones much bigger than the drawing (at least 10% of the screen height).
2. No fail state, no scary sound, no time pressure.
3. Every instruction is spoken in the parent's voice, with a picture. No text for the child.
4. Fast reward for every success: sound + animation + voice + `kit.reward.star()`.
5. After ~9 s without action, invite the child (wiggle the target, voice prompt).
6. Taps always work too, so the parent can help when tracking fails.
7. Camera frames never leave the device. Do not add network calls.
8. Ready-made libraries and models are allowed as **local copies** with a checked license: libraries in `web/vendor/<name>/` (with its LICENSE, listed in `web/vendor/README.md`), models in `web/models/<name>/` (with a README that names the source and the license; CC0 or similar). Never load them from the internet while a game runs.

## Test on the desktop

Run `PLAY.bat`, open `http://localhost:8000`, start the game. A webcam is enough.
In Parent settings, turn on "Show tracking points" to see what the camera sees.
In the browser console, `__app.start('<id>')` starts a game and `__kit` is the kit.

To check delayed actions, run `await __app.start('cross-street'); await __app.start('traffic-light')` in the console. Wait two seconds. Only Traffic Light should run, with no red-light cue from the previous game and no console error. Start Cross the Street again and wait: its own red-light cue should still play.
