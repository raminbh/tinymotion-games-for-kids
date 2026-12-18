# TinyMotion: open source movement games for kids

**Play offline after download.** All nine games run on your computer without an internet connection, even on the first launch. No accounts, ads or analytics.

I built TinyMotion for my child. If you try one game together, start with Traffic Light. Reach up to the red light and the cars stop for a duck to cross the road. Reach for green and the cars start moving again. The voice saying "Red! Stop!" can be yours.

I started this as a personal project. I'm sharing it so other dads, parents and caregivers can play with their kids at home. I'd love to hear which games your child asks to play again, where the camera misses a move, and what you'd change.

<p>
  <img src="web/games/traffic-light/card.svg" width="30%" alt="Traffic Light">
  <img src="web/games/hungry-truck/card.svg" width="30%" alt="Hungry Truck">
  <img src="web/games/goal/card.svg" width="30%" alt="Football">
</p>

## Play offline in your browser

These webcam games for kids work on a laptop. Connect it to a TV if you want a bigger picture. Install [Python 3](https://www.python.org/downloads/) and a recent browser with WebGL before you go offline.

**Download or clone the project.** On GitHub, choose **Code > Download ZIP** and extract the whole folder. If you prefer Git, run:

```sh
git clone https://github.com/raminbh/tinymotion-games-for-kids.git tinymotion
cd tinymotion
```

Both options include the graphics libraries, body tracking, models, artwork, fonts and [two coding skills](#create-a-game-or-add-a-language). There's no build or `npm install` step. You can disconnect from the internet now.

1. On Windows, double-click [PLAY.bat](PLAY.bat). On macOS or Linux, open a terminal in the project folder and run `python3 serve.py 8000`.
2. Open [localhost:8000](http://localhost:8000) if the browser didn't open automatically. Choose **Traffic Light**.
3. Allow camera access for movement controls. To try it without a camera, decline and click the red light.

`localhost` is your own computer. Keep the local server running while you play. A link to a hosted website still needs a connection to that host. For offline phone play, see the [phone setup](HOW_TO_PLAY.md#2-play-on-a-phone).

Play together. Clear the floor and keep cables out of reach. Stand about 2 to 3 metres from the camera so it can see hands and feet. Hold **✕** for 1.2 seconds to leave a game. Close the server window or press `Ctrl+C` in the terminal when you're done.

## Nine toddler games to play together

| Game | What you do together |
| --- | --- |
| Traffic Light | Reach for red or green. Raise both hands to stop the cars. |
| Cross the Street | Wait on the pavement, then walk across the room on green. |
| Hungry Car | Pick fruit from the sides of the screen to feed a little car. |
| Hungry Truck | Walk up to a ball or kick it. Watch the truck tip out its load. |
| Drive the Car | Hold your arms out like a steering wheel and tilt them, or walk left and right, to drive a car to a ball. |
| Road Trip | Sit in the driver's seat on a 3D street. Steer with tilted arms or by walking to catch balls on the road, and stop at red traffic lights. |
| Football | Kick a virtual ball past a robot, then take a turn in goal. |
| Bite and Drive | At a supervised meal, tap to move the car or let the camera detect a hand near the mouth. There's no reward for eating faster. |
| Cars & Balls | Hold a phone while your child taps toys in the camera view. On supported Android devices, WebXR puts them on the floor. |

The games give stars and celebrate after five. There's no game over. A parent can help with a tap or click. In the camera games, glowing mittens show your child where the camera sees the hands. You can also play together: turn on "Play with a parent" and your hands count too. When the play time is over, a robot waves goodbye.

## Change the language and record your voice

Hold **⚙️** for 1.5 seconds on the start screen. Choose **Voice language** for what your child hears and **Menu language** for what you read. Select **Done** to save.

English and Persian (فارسی) are built in. The default is English menus with Persian speech. Choose English for both to play entirely in English. Switching languages keeps your recordings separate.

Try recording just "red", "stop", "green" and "go" first. The games reuse your clips. If you haven't recorded a word, the game uses an on-device voice for that language. Without one, it skips the word. You can record your own voice offline.

See the [parent guide](HOW_TO_PLAY.md) for the TV setup, phone and AR requirements, game options and troubleshooting.

## Camera and microphone privacy

- The browser processes camera frames on your device. The app doesn't upload or save the video.
- Recording is optional. The browser saves clips in IndexedDB and settings in local storage for that site and browser profile. Delete a clip in Parent settings or clear the site's data to remove everything.
- The downloaded game loads its files from the local server. It only selects speech voices that the browser identifies as local.
- The app has no analytics or advertising. Use a trusted copy before granting camera or microphone access.

## Create a game or add a language

Both skills are included in your copy. A skill is a set of instructions for a coding assistant, not a button in the game. Open the project folder in your assistant and paste one of these prompts. The assistant may need internet access. Playing the games doesn't require an assistant.

### Make a game about something your child loves

> Read `skills/kid-motion-game/SKILL.md`. My child loves trains. Make a game where waving starts a train and raising both hands stops it. Let me help with a tap. Show me the design before you write code.

The [game-maker skill](skills/kid-motion-game/SKILL.md) guides the assistant through the design, the [game template](skills/kid-motion-game/templates/game-template.js), translations and testing. It also explains how to put the game on the start screen. Reload the page to try your new game.

### Add another language

> Read `skills/kit-language/SKILL.md`. Add Spanish to the menus, game hints and spoken words. Keep English and Persian available. Run the language checks.

The [language skill](skills/kit-language/SKILL.md) uses [English](web/lang/en.js) as the reference. After the assistant makes the changes, reload the page and select the new language in Parent settings. Record the words in that language to use your own voice.

## Share feedback or contribute code

Open a [GitHub issue](https://github.com/raminbh/tinymotion-games-for-kids/issues/new/choose) with the game name, device type, browser, what you tried and what happened. Please leave out children's names, photos, video, voice clips and pictures of your home. To report a security problem, follow the [security policy](SECURITY.md) instead of opening a public issue. Read the [contributing guide](CONTRIBUTING.md) before you open a pull request.

TinyMotion uses plain JavaScript modules, Three.js and MediaPipe Pose. There's no build step. The [shared kit](web/kit/) handles tracking, audio, settings and rewards. Each game has its own folder in [web/games](web/games/).

To build a game by hand, review the [game patterns](skills/kid-motion-game/references/game-patterns.md), [write a game plugin](web/games/README.md) and add it to the [game list](web/games/registry.js).

Run the checks with a recent Node.js version. Replace `traffic-light` with the game you're changing.

```sh
node tests/mapping.test.mjs
node tests/filter.test.mjs
node tests/lang.test.mjs
node skills/kid-motion-game/scripts/check_game.mjs traffic-light
```

## License and credits

TinyMotion's original code, documentation and artwork use the [MIT license](LICENSE). Third-party files keep their own licenses:

- [Three.js and its add-ons](web/vendor/three/LICENSE) for graphics (MIT) and [MediaPipe Tasks Vision](web/vendor/tasks-vision/LICENSE) for body tracking (Apache 2.0). See the [bundled libraries](web/vendor/README.md) for versions and sources.
- [cannon-es](web/vendor/README.md) for physics ([MIT](web/vendor/cannon-es/LICENSE)).
- [RobotExpressive](web/models/robot/README.md) by Quaternius, with modifications by Don McCurdy (CC0 1.0).
- [Vazirmatn](web/fonts/OFL.txt) for Persian and Latin text (SIL Open Font License 1.1).
- Google's MediaPipe Pose Landmarker [Full](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Full) and [Lite](https://huggingface.co/litert-community/MediaPipe-PoseLandmarker-Lite) models ([Apache 2.0](web/models/LICENSE-2.0.txt)).
