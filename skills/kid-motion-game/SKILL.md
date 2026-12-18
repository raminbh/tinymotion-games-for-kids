---
name: kid-motion-game
description: Create a new toddler / young-child motion game plugin for the TinyMotion web kit (TV + camera mirror games with body tracking, or phone AR), from one sentence about what the child loves. Use when the user asks for a game about dinosaurs, jumping to make trains go, or bubbles, or asks to change, extend or fix a game in web/games/. Not for general web games for older players.
---

# Kid motion game maker

You make one new game **plugin** for the kit in this repository. The kit already does the camera,
body tracking, the parent's recorded voice, stars, celebration, settings and the start screen.
A game is one file: `web/games/<id>/game.js`. Most games are 250–450 lines.

The players are small children (design target: 2.5 years). A game for them is not a smaller
adult game: whole-body moves, huge targets, no fail state, the parent's voice for every instruction.

## Before you write code: read these

1. `web/games/README.md` – the plugin contract and the `kit` API (source of truth; it follows the code).
2. [references/toddler-design.md](references/toddler-design.md) – the rules for the age band.
3. [references/game-patterns.md](references/game-patterns.md) – tested ways to turn a body move into a game event.
4. [references/kit-api.md](references/kit-api.md) – details the README does not have: units, toys, input, tests.
4b. [references/ready-parts.md](references/ready-parts.md) – the ready-made parts (cannon-es physics through `kit/physics.js`, the animated
   robot): which feature fits which game idea, physics or a scripted path, toddler rules for physics.
5. The real game that is closest to the idea:
   - `web/games/traffic-light/game.js` – touch zones (hands), a gesture (both hands up), cars, a helper character.
   - `web/games/cross-street/game.js` – body center (walk left / right, stand still), a phase loop, parent taps.
   - `web/games/hungry-car/game.js` – touch zones at the sides + a character that reacts (eat, chew, drive off and come back).
   - `web/games/hungry-truck/game.js` – walk to an object (body center) or touch it; alternating sides.
   - `web/games/drive-car/game.js` – steer with tilted arms (hand tilt angle → position), walk fallback, taps anywhere.
   - `web/games/road-trip/game.js` – a 3D driver's view (first person) with the camera picture as the sky; the car stops in front of a target instead of missing it.
   - `web/games/goal/game.js` – kick a ball (foot speed and direction), physics (cannon-es), animated glTF robots, a demo after 13 s idle, two rounds that switch roles.
   - `web/games/bite-drive/game.js` – seated, hand to mouth (real meals), minimum gap, parent taps anywhere.
   - `web/games/toy-hunt/game.js` – phone AR (WebXR floor, 3D taps). Use only for `setup: 'phone-ar'`.

If the repository does not have `web/kit/` and `web/games/`, stop and tell the user: this skill
needs the kit repository.

## Workflow

### 1. Short interview (skip what the user already said)

Ask at most 4 short questions, in one message. Use sensible defaults for the rest and say which.

- **Interest:** what does the child love? (trains, dinosaurs, bubbles, animals, a color …)
- **Age:** default 2–3 years.
- **Language:** the kit already has languages (see `web/lang/index.js`). Default: all of them. Ask only if the user wants a language that does not exist yet (then use `skills/kit-language/SKILL.md` first).
- **Setup:** TV + camera (`mirror`, default) or phone AR (`phone-ar`).
- **Body move** wanted: touch, jump, walk to a side, freeze, wave, hands up, squat. Default: touch with the hands.

### 2. Design on half a page, then confirm

Write a short design and show it to the user before you code:
- one sentence: "The child does X, then Y happens."
- the move → event map (from game-patterns.md), with the fallback when tracking fails (a parent tap always works).
- the success feedback: sound + animation + voice keys + star.
- the idle prompt (after ~9 s): what wiggles and what the voice says.
- the voice words: reuse existing keys first (`words` in `web/lang/en.js`); list new words with their text in each language.
- parent options (0–2 checkboxes or selects) with defaults.
- ready-made parts: go through the tables in [references/ready-parts.md](references/ready-parts.md) and name
  the features the game uses (for example "cannon-es: Sphere + ContactMaterial + isTrigger basket; robot:
  Wave, ThumbsUp"), or "none, scripted with kit/anim.js". Say why in one line.

Keep the first version small: **one** core loop that is fun 20 times in a row. No levels, no score, no menus.

### 3. Write the plugin

1. Pick an `id`: lowercase words with dashes, for example `dino-stomp`. It is the folder name.
2. Copy [templates/game-template.js](templates/game-template.js) to `web/games/<id>/game.js`.
   It is a complete, tested mirror game (touch a floating ball). Replace every `__PLACEHOLDER__`.
3. Change the scene and the rules. Keep the template structure: state in `g`, `layout()` in world
   units from `kit.view.bounds`, `buildScene()` / `destroyScene()`, touch zones in screen pixels,
   `stop()` removes everything.
4. Build models from three.js shapes (boxes, spheres, cylinders, extruded shapes, canvas textures).
   Reuse the kit (details in [references/kit-api.md](references/kit-api.md)):
   - `kit/toys.js`: `makeCar` (rounded, glossy, with a face and `eyes`), `makeBall`, `toyPaint(color)`
     for the glossy toy material of your own models, `disposeTree`.
   - `kit/lights.js` (traffic light), `kit/street.js` (`makeRoad`: asphalt road with curbs).
   - `kit/anim.js`: `popIn` when a thing appears, `createBlink` for eyes, `squash` for bounces,
     `spring`, `ease`. Things should feel alive: blink, bounce, pop in.
   - `kit.fx` for confetti, stars and sparkles on a success.
   The kit sets the light for every game: **do not add lights and do not change tone mapping**.
   No network calls. Ready-made parts are allowed only as local copies with a checked license:
   a library in `web/vendor/<name>/` (LICENSE + a line in `web/vendor/README.md`), a model in
   `web/models/<name>/` (README with the source and the license, CC0 or similar). The physics
   engine `cannon-es` and the animated robot `web/models/robot/RobotExpressive.glb` already exist:
   use the physics through `web/kit/physics.js`; see `web/games/goal/game.js` (and `hungry-truck`,
   `traffic-light`, `toy-hunt`) for how to use them (and how to free only the cloned materials).
5. Draw a start-screen picture: `web/games/<id>/card.svg` (viewBox `0 0 200 160`, simple flat shapes,
   no text, the main toy big and friendly; copy the style of the other `card.svg` files). In the plugin:
   `art: new URL('./card.svg', import.meta.url).href` and a light `cardColor` (for example `'#e9fbef'`).
6. Prefix option keys with a short game prefix (`dinoBig`, not `big`).
7. Add `debug: g` so a browser test can read the state.
8. Read the body from `kit.body`, `kit.input.hitCircle(...)` and `kit.hold(...)` (hold to select) only.
   For a move of one body (arm steering, hand to mouth) use `kit.body.childPoints`, so "Play with a
   parent" still works. The kit draws glowing mittens on the hands; set `handMarks: false` if they
   would cover something important. The kit already smooths the points (One Euro filter) and
   follows one child when the parent turns that on; do not add your own smoothing or person choice.

### 4. Voice words

Put every key you pass to `kit.voice.say([...])` in the game's `voiceClips` (also the ones that
other games already have: the parent panel shows the union, so the parent records each word once).
`voiceClips` is a list of keys: `['ball', 'where', 'jump']`. A new word needs its text in `words`
of **every** `web/lang/<code>.js` file. A missing recording uses on-device text-to-speech
if available. Without a local voice in that language, the word is silent.

For two words whose order changes with the language (a thing and its color, "where" + a thing), use
`kit.voice.phrase('thingColor', { thing, color })` or `phrase('askWhere', { thing })`.

### 4b. Texts (no text in game.js)

The game file has no text for people. Add a block for the game to **every** language file
`web/lang/<code>.js` (write English in `en.js`, and translate for the other files):

```js
'<id>': {
  title: '…',
  hint: '…',                       // kit.hud.hint(true, { icon, textKey: 'hint' })
  opt: { <optionKey>: '…', <selectKey>_<value>: '…' },
},
```

In game.js: `title: 'English title'` (fallback), options with `icon` and no `label`, and
`kit.t('…')` for any other text. Run `node tests/lang.test.mjs`: it must show no errors.

### 5. Register the game

Add an import and the game to the `GAMES` list in `web/games/registry.js`.

### 6. Test

1. Static check (must show no errors):
   ```
   node skills/kid-motion-game/scripts/check_game.mjs <id>
   ```
   Fix every error. Read every warning and fix it, or tell the user why it is OK.
2. Run the tests: `node tests/mapping.test.mjs` and `node tests/lang.test.mjs`.
3. Browser test (when you have a browser tool, for example Playwright): run `python serve.py 8765`,
   open `http://localhost:8765`, and follow "Test in the browser" in
   [references/kit-api.md](references/kit-api.md). At least:
   - the start screen shows the new card;
   - `__app.start('<id>')` runs with no console errors;
   - a parent tap on the target gives a star (`__kit.reward.stars`);
   - a simulated body move (set `__kit.body.center` / `__kit.body.points`) triggers the event;
   - after 9–10 s of no action, the idle prompt runs;
   - a screenshot at 1280×720 looks right: big, clear, nothing under the star bar (top 12%) or the ✕ button
     (hide `#cam` with a style rule first, so the screenshot does not show the room);
   - speed: turn on "Show tracking points" (or `__kit.settings.showPoints = true`) and read the bottom
     lines; the new game must not be much slower than the other games;
   - the other games still start.
4. If you have no browser tool, say so, and give the user the manual test steps.

### 7. Documents

- `HOW_TO_PLAY.md`: add the game to the list at the top, its new voice words to the table,
  its options, and a short "how it plays" part for the parent (setup, space needed, how to help).
- `README.md`: one line in the game list.
- `web/games/README.md`: add the game to "Look at the real games first" only if it shows a new pattern.

### 8. Hand over

Tell the user, in short:
- how the game plays (3–5 lines, in the child's words of action);
- the new voice words to record (hold ⚙️ on the start screen);
- the space and the setup it needs;
- what you tested and what you could not test (a real child, a real camera).

Commit only if the user asks (and never push without being asked).

## Hard rules (never break them)

- No fail state, no "wrong" sound, no time pressure, no score that goes down, nothing scary.
- Every success: sound + animation + parent voice + `kit.reward.star()`. 5 stars = automatic celebration.
- Touch zones at least 10% of the screen height, much bigger than the drawing.
- Mirror games: keep the middle column of the screen free of large solid objects. The child stands
  there, and when he steps back his head moves to the upper middle. Put targets at the sides
  (Traffic Light: red lamp top left, green lamp top right, `buildTrafficLight({ split: true })`).
- Parent taps always work (`hitCircle` accepts taps; or handle `onTouch`).
- Camera frames never leave the device: no `fetch`, no uploads, no analytics, nothing loaded from the internet
  (local copies in `web/vendor/` and `web/models/` are fine).
- No text for the child. The child does not read: pictures, motion and voice only.
- No text for people in game.js: every text is a key in `web/lang/<code>.js`, in every language.
- Speed: no CSS `filter` and no large blurred `box-shadow` over the camera video (they cost 7-15 FPS);
  no extra full-screen layer over the video unless it is an opt-in setting. Do not add lights.
- Clean up in `stop()`: scene objects, GPU memory (`disposeTree` / `disposeGroup`), timers, the hint card.
- Use `kit.delay(callback, ms)` for delayed actions. The kit cancels them when the game stops or ends.
- Use "he/she/they" as the user does for their child; do not guess.
