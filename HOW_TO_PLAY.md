# How to play TinyMotion

Start with a laptop and a webcam. A TV is optional. Stay with your child throughout play, clear the floor and keep the screen and cables out of reach.

The start screen has one big button for each game:

- **🚦 چراغ راهنما (Traffic Light)** – for the TV with a camera (laptop + webcam, or phone). See section 5.
- **🚸 از خیابون رد شو (Cross the Street)** – for the TV with a camera. Same setup. See section 5.
- **🍎 ماشین گشنه (Hungry Car)** – for the TV with a camera. Same setup. See section 5.
- **🚚 کامیون گشنه (Hungry Truck)** – for the TV with a camera, about 3 m of clear floor. See section 5.
- **🚗 ماشین‌سواری (Drive the Car)** – for the TV with a camera, some room to the sides. See section 5.
- **🛣️ سفر با ماشین (Road Trip)** – for the TV with a camera, some room to the sides. See section 5.
- **⚽ فوتبال (Football)** – for the TV with a camera, the feet visible, about 3 m of clear floor. See section 5.
- **🥄 هر لقمه یک قدم (Bite and Drive)** – for real meals: camera at the table. See section 5.
- **🚗 ماشین و توپ (Cars & Balls)** – for the phone (AR). See below.

## Cars & Balls in short

A toy car or ball appears in the room on the screen. Your child touches it.
The car honks and drives away, or the ball jumps and bounces on the floor, then lies there a few
seconds (a car that drives away can bump it). Confetti flies, a star fills,
and your recorded voice says the toy name and its color (for example "ماشین قرمز").
After 5 stars there is a big celebration and "آفرین!". After the play-time limit
(default 10 minutes) the game says "خداحافظ" and stops. In the TV games, a friendly robot first pops
up and waves goodbye.

- **You** hold the phone and point it at the floor.
- **Your child** touches the toy on the screen.
- A tap in the wrong place is fine: the toy jumps to show where it is. No "game over".

---

## 1. Start the game on the PC

1. Install [Python 3](https://www.python.org/downloads/). [Download and extract the ZIP or clone the repository](README.md#play-offline-in-your-browser). All nine games work offline from the first launch.
2. On Windows, double-click **`PLAY.bat`**. Alternatively, run `python serve.py 8000` from the project folder. Use `python3` on macOS or Linux.
3. Open [http://localhost:8000](http://localhost:8000) on that computer. Don't open `index.html` directly.
4. Keep the terminal window open while you play. Close it or press `Ctrl+C` to stop the server.

The server only accepts connections from this computer by default. You don't need to open a firewall port.

## 2. Play on a phone

Choose how to open the game:

- **Offline on Android:** before going offline, install a local static web server on the phone and extract the ZIP there. Serve the `web` folder on the phone's loopback interface, for example on port 8000. Keep the server running. Open `http://localhost:8000` in Chrome on that phone. The server must serve `.js` and `.mjs` as JavaScript and `.wasm` as `application/wasm`.
- **Hosted copy:** open a trusted HTTPS address. You need a connection to the host. See section 7 to host a copy.

`localhost` on a phone points to the phone, not the laptop. A plain HTTP link to the laptop won't enable the phone camera, microphone or WebXR.

1. For floor tracking, install **Google Play Services for AR** on a compatible Android device before going offline.
2. Choose **Cars & Balls** and allow camera access.
3. Hold the phone steady and point it at a well-lit floor. Let your child tap the toys. If AR isn't available, the game uses the camera picture instead.

For a tap-only preview on a trusted network, `python serve.py 8000 --lan` makes the web folder available over HTTP on all IPv4 interfaces. Use the computer's local address and port 8000. This does not provide HTTPS.

## 3. Parent controls

| Action | How |
|---|---|
| Open settings | On the start screen, **hold ⚙️** for 1.5 seconds |
| Exit the game | In the game, **hold ✕** for 1.2 seconds |

The long press helps prevent accidental changes. It is not a lock.

### Record your voice

1. Hold ⚙️ to open **Parent settings**.
2. For each word, tap **●** and say the word. Recording stops after 3 seconds, or tap **■**.
3. Tap **▶** to listen. Tap **🗑** to delete and record again.

The table shows the Persian words. With another voice language, the parent panel shows that language.

| Word | Say |
|---|---|
| car | ماشین |
| ball | توپ |
| red | قرمز |
| blue | آبی |
| yellow | زرد |
| green | سبز |
| where is it? | کجاست؟ |
| well done! | آفرین! |
| bye-bye | خداحافظ |
| stop! | وایسا! |
| go! | برو! |
| ready! | آماده! |
| hungry! | گشنه‌ست! |
| yum yum! | به به! |
| full! | سیر شد! |
| one bite? | یه لقمه؟ |
| apple | سیب |
| banana | موز |
| pear | گلابی |
| grapes | انگور |
| goal! | گل! |
| kick! | شوت کن! |
| goalkeeper! | دروازه‌بان! |
| catch! | بگیرش! |

The game joins the words: "ماشین" + "قرمز" = "ماشین قرمز", "قرمز" + "وایسا!" = "قرمز! وایسا!".
All games use the same words, so you record each word only once.
Choose **Done** to close settings and release the microphone. Recordings stay in the browser profile for this site. Record them on the device you play on. Clearing site data also deletes your recordings and settings.

Recording and playback work offline. If a word has no recording, the game uses an installed offline voice for that language if available. Otherwise it skips the word. Record the missing words yourself or install an offline voice before you disconnect.

### Languages

Parent settings has two language choices at the top:

- **Voice language:** the language your child hears (Persian by default). The word list below
  changes to this language. Each language keeps its own recordings, so a switch does not delete
  your Persian words.
- **Menu language:** the language of the menus and hints for you (English by default).

Choose English or Persian for each setting, then tap **Done**. You don't need to edit any files.

### Make your own game or add another language

The ZIP and the Git clone include two skills for coding assistants. For example, you can ask an assistant to make a train game or add Spanish. See the [example prompts](README.md#create-a-game-or-add-a-language). These skills change your copy of the project, not the original repository.

### Other settings

- **Play time:** 5, 10, 15 minutes, or no limit.
- **TV camera games:** front camera / webcam (mirror) or back camera; touch detection
  (body + motion, body only, motion only); body tracking **Accurate** (default) or **Fast**
  (for slow phones); **Follow one child** (on by default: tracking starts with the lowest
  head in the picture); **Play with a parent** (off by default: your hands touch the toys too, but
  walking and steering still follow your child; your mittens are blue, your child's are gold);
  **Glowing mittens on the hands** (on by default: your child sees where the camera sees the hands;
  never shown in Bite and Drive); **Soft frame around the camera picture**
  (off by default: a soft frame and a calmer room picture, so the toys stand out; turn it on
  only on a fast device, because it makes slow laptops less smooth); "Show tracking points" to
  check what the camera sees.
- **Traffic Light:** "both hands up = red", "a duck crosses on red".
- **Cross the Street:** "a star for waiting on red"; red light time (short, normal, long).
- **Hungry Car:** fruits until the car is full (3 or 5); "fruits lower" for a small or sitting child.
- **Hungry Truck:** balls until the truck is full (3 or 5); "walking to the ball pushes it" (on by
  default; off = only hands, feet, and motion near the ball count).
- **Drive the Car:** steer with arms and walking (default), arms only, or walking only.
- **Road Trip:** steer with arms and walking (default), arms only, or walking only; "traffic lights on
  the way" (on by default).
- **Football:** "after 13 s without a kick, the ball shows a kick by itself" (on by default);
  "switch roles: after 3 goals your child is the goalkeeper" (on by default).
- **Bite and Drive:** bites until the car is home (3, 5, 8); time between two counted bites
  (4, 8 or 15 s, default 8); "the camera counts the bites" (off = only your taps count);
  "soft reminder after 25 s without a bite".
- **Cars & Balls:** cars, balls, or both; real AR (floor tracking) or plain camera mode.

## 4. Tips for playing with a toddler

- Sit on the floor together. Hold the phone at your child's eye level.
- Try a single finger tap. Taps near the toy also count.
- Say the words together: "ماشین! قرمز!".
- Keep sessions short (5 to 10 minutes). Stop when your child loses interest.
- Do not walk around while looking at the screen.

## 5. Traffic Light on the TV (چراغ راهنما)

### How the game works

- Your child stands in front of the camera. The TV acts like a mirror.
- Two big lamps with happy faces hang at the top: red on the left, green on the right. The middle
  stays clear. Cars drive on a road at the bottom.
- Reach for the **red** lamp: the cars brake and stop, your voice says
  "قرمز! وایسا!", and a duck crosses the street.
- Reach for the **green** lamp: the cars honk "thank you" and drive. Your voice says "سبز! برو!".
- **Both hands up** also makes the light red.
- The lamps hang on cables: a touch makes a lamp swing softly, toward the side the hand moved.
- Every change gives a star. After 9 seconds without a change, the other lamp wiggles and
  your voice asks for it ("قرمز کجاست؟").
- You can always help: click or tap a lamp on the screen.

### Best setup: laptop + HDMI + webcam

1. Connect the laptop to the TV with an HDMI cable. Press Windows key + P and choose "Duplicate".
2. Position the webcam near the TV (or use the laptop camera), 2 to 3 m from your child.
3. Start the game as in section 1, then click **Traffic Light (چراغ راهنما)**. Allow the camera.
4. Press F11 for full screen if needed.
5. Allow a few seconds for the local body-tracking model to start.

If the game does not react to a hand, open Parent settings and turn on
**Show tracking points**. Yellow dots are hands, blue squares are motion.
The bottom lines show the speed: "screen" and "tracking" FPS, and "pose" ms per detection.
The last line ends with the graphics chip that the game really uses.

### Room setup for good tracking

Body tracking works much better in a good room. Check these before you play:

- **Light from the front.** Turn on the room light. Avoid a bright window or lamp behind the player.
  In a dark room the camera gives fewer pictures per second, and the tracking gets slow.
- **Camera height:** at your child's chest height (about 60 to 80 cm), pointing straight ahead.
- **Distance:** 2 to 3 m. Keep the whole body in view, including raised hands and feet.
- **Clothes and wall:** choose clothes that contrast with the wall.
- **One child at a time.** With "Follow one child" on, the game follows the person whose
  head is lowest in the picture when the game starts. If you kneel, the game may follow you.
  Stand or stay out of the picture for the first few seconds.
- **Play together.** Turn on "Play with a parent" to touch the toys with your child. Stand
  behind or next to your child, not lower: the game still follows the lowest head for walking and
  steering.
- If the game still reacts late, choose **Fast** body tracking in Parent settings.

### Other setups

- **Phone + USB-C to HDMI adapter:** open the phone link as in section 2.
  - When the cable is connected, Samsung can start **DeX**. Choose **Screen mirroring**,
    or turn off DeX auto-start in Settings → Connected devices → Samsung DeX.
  - Use an adapter with a **USB-C charging (PD) port** so the battery does not run down.
  - Put the phone in landscape on a shelf or tripod, 2 to 3 m from your child, whole body visible.
- **PC + HDMI cable + webcam:** see "Best setup" above.

Keep the phone, cable and TV out of the play area, and clear about 2 × 2 m of floor.

### Cross the Street (از خیابون رد شو)

Same setup as Traffic Light. Clear a strip of floor about 3 m wide, so your child can walk
from one side of the camera picture to the other.

- A road with a zebra crossing runs down the middle of the TV. Your child stands on one side.
- **Red** (about 7 s): cars drive. Your voice says "قرمز! وایسا!". Waiting on the
  sidewalk earns a star and "آفرین!".
- **Yellow** (2 s): "زرد... آماده!". The cars stop before the crossing.
- **Green**: "سبز! برو!". Follow the green arrows to the big star across the room.
  Reaching it earns a star and "آفرین!". Walk back in the next round.
- If your child steps onto the road on red, all cars stop at once and the voice says "وایسا! قرمز!".
  There is no crash and no "wrong".
- You can help: tap the traffic light to skip red, or tap the star to finish a crossing.
- Tip: hold hands and walk across together the first few times.

### Hungry Car (ماشین گشنه)

Same setup as Traffic Light. The upper body and the hands must be visible.

- A big car stands on a road at the bottom of the TV. Its mouth is open: it is hungry.
  Your voice says "ماشین گشنه‌ست!".
- One fruit floats at the left and one at the right, at arm height (apple, banana, pear, grapes).
- Your child touches a fruit. The fruit flies into the car's mouth, the car chews
  ("nom nom nom"), and your voice says the fruit and "به به!". A star fills, and one dot of the
  tummy meter above the car fills with the fruit color.
- When the meter is full (5 fruits, or 3 in Parent settings), your voice says "سیر شد!". The car
  honks, drives away, and comes back in a new color, hungry again.
- After 9 seconds without a fruit, the fruits wiggle and your voice asks ("سیب کجاست؟" or
  "ماشین گشنه‌ست!").
- You can help: tap a fruit on the screen.
- For a small child, or a child who sits on the floor, turn on **Fruits lower** in Parent settings.

### Hungry Truck (کامیون گشنه)

Same setup as Cross the Street: the whole body visible, about 3 m of clear floor.

- A dump truck with a face parks at one side of the TV. A ball lies on the floor at the other side.
- Your child walks to the ball, kicks it or touches it. The ball rolls to the truck and jumps
  into its bed, where it bounces onto the other balls. The truck chews, your voice says the ball
  color ("توپ قرمز") and "به به!", and a star fills.
- When the bed is full (3 balls, or 5 in Parent settings): "سیر شد!". The truck opens its tailgate
  and tips the bed: the balls roll out next to the truck and pop into sparkles. Then it drives away
  and comes back empty at the **other** side. The next balls lie on the first side, so your child
  walks across the room again.
- After 9 seconds without a push, the ball wiggles and your voice asks "توپ کجاست؟", or the truck
  hops and says "گشنه‌ست!".
- You can help: tap the ball on the screen.
- If someone walking past pushes the ball by mistake, turn off **walking to the ball pushes it**:
  then only hands, feet, and motion close to the ball count.

### Drive the Car (ماشین‌سواری)

Camera 2–3 m away, the upper body visible, with some room to the left and right.

- A road runs across the bottom of the screen, with a smiling car and a small steering wheel above it.
  A ball drops onto the left or right part of the road and waits there.
- Your child holds the arms out wide, like a steering wheel or airplane wings, and tilts them. The car
  drives to the side of the lower hand, and the steering wheel turns with the arms. Level arms bring
  the car back to the middle.
- Without spread arms, the car follows your child walking or leaning left and right.
- When the car reaches the ball: the car hops and honks, the ball pops into confetti, your voice says
  the ball color ("توپ قرمز"), and a star fills. The next ball drops on the other side.
- Nothing is missed: the ball waits as long as needed. After 9 seconds, it wiggles and your voice asks
  "توپ کجاست؟".
- You can help: tap anywhere on the screen and the car drives there.
- Show the move first: hold your arms out next to your child and tilt them together.
- If the car moves when your child only walks, or another person moves it, choose **arms only** in
  Parent settings. For a child who does not spread the arms yet, choose **walking only**.

### Road Trip (سفر با ماشین)

Camera 2–3 m away at the height of your child's chest, the upper body visible, with some room to the
left and right.

- Your child sits in the driver's seat: a street runs from the bottom of the screen to the horizon,
  with trees, houses and lamp posts at the sides. A steering wheel and the car's hood are at the
  bottom. Nothing is drawn above the horizon: your child sees himself there, as in a mirror.
- The car drives forward by itself, slowly. A ball waits on the left or right side of the road.
- Your child steers like in Drive the Car: arms out and tilted, or walking left and right. The
  steering wheel turns with the arms.
- When the car is in line with the ball, it drives into it: the car hops and honks, the ball pops
  into confetti, your voice says the ball color, and a star fills.
- Nothing is missed: when the car is not in line, it slows down and stops in front of the ball and
  waits. After 9 seconds, the ball wiggles and your voice asks "توپ کجاست؟".
- After every three balls, a traffic light turns red. The car stops by itself and your voice says
  "قرمز، وایسا!". Then the light turns green: "سبز، برو!". Turn this off in Parent settings.
- You can help: tap the left or right part of the screen and the car steers there.
- The same tips as Drive the Car: show the move first, and use **arms only** or **walking only** if
  needed.

### Football (فوتبال)

Same setup as Hungry Truck, but the **feet** must be in the picture too: the camera 2.5–3 m
away, a little lower than for the other games, and about 3 m of clear floor.

- Two goals stand at the left and right edges, each with a friendly robot goalkeeper (blue and
  red). The middle stays clear. A football appears at your child's feet.
- **Kick:** the ball follows the direction of the kick (a kick to the right goes to the
  right goal). A harder kick flies faster; a kick upward flies higher. The game helps the aim, so
  every kick is a goal. The keeper dives, but always a little too late. The net shakes, confetti,
  your voice says "گل!", and a star fills.
- After 9 seconds without a kick, the ball wiggles, the robots wave, and your voice says
  "شوت کن!". After 13 seconds the ball shows a kick by itself (a goal, but no star).
  After 3 demonstrations in a row the game waits for a kick.
- **Take a turn in goal:** after 3 goals your voice says "دروازه‌بان!". A goal frame grows around
  your child. One robot walks to the front and kicks the ball slowly ("بگیرش!").
  Stop the ball with a hand, foot or body to earn "آفرین!" and a star.
  A missed ball rolls softly into the net. After 3 shots it's time to kick again.
- You can help: tap the ball on the screen. A tap at the left of the ball kicks it to the right.
- Only a fast foot counts as a kick: standing next to the ball does nothing.

### Bite and Drive (هر لقمه یک قدم): a helper for real meals

This game is for a real meal, not for play in the room.

**Setup**

- Put the TV, a tablet, or the laptop in front of the high chair, and the camera about **1 m**
  from your child, at face height. Keep the **face and both hands** visible.
- Set **Play time** to 15 minutes or **no limit** in Parent settings, so the game does not stop
  in the middle of the meal.
- Stay with your child during the whole meal.

**How it works**

- A car stands at the left of a road at the bottom of the screen, and a garage with a face
  stands at the right. Dots on the road show the steps.
- Each time your child brings a hand or spoon to the mouth and then lowers it,
  the car drives one dot closer to the garage, your voice says "به به!", and a star fills.
- On the last dot (5 bites, or 3 or 8 in Parent settings), the car drives into the garage, the
  door closes, and your voice says "آفرین!". Then a new car in a new color starts.
- **No reward for eating fast.** A bite counts only after the hand went down again, and at most
  once every 8 seconds (4 or 15 s in Parent settings). A fast bite moves nothing.
- After 25 seconds without a bite, the car hops softly and your voice asks "یه لقمه؟". Turn this
  reminder off in Parent settings if you do not want it.
- You count a bite yourself with a tap **anywhere** on the screen. If the camera counts wrong
  bites (for example, when wiping the mouth), turn off **the camera counts the bites**: then
  only your taps count.

**Notes**

- The camera sees a hand at the mouth, not food. It cannot know if your child ate. Use the game
  as a friendly helper, and use your taps when the camera is not sure.
- Never pressure a child to eat. Stop when your child is full or loses interest.

## 6. Problems and fixes

| Problem | Fix |
|---|---|
| The phone page does not open | For offline play, check that the server is running on the phone and the port matches. For a hosted copy, check your connection. |
| No camera picture on the phone | Use the phone's own localhost address or HTTPS. Allow camera access in the browser's site settings. |
| Start screen says "Camera" on the phone | On a compatible device, install **Google Play Services for AR**, use Chrome, and check the AR setting in Parent settings. |
| Bite and Drive counts no bites | Check that the face and both hands are in the picture, and that the room is light. Turn on "Show tracking points": red dots are the mouth, yellow dots are the hands. Or count with taps. |
| The game is slow on a laptop with two graphics chips (for example Intel + NVIDIA) | Open Windows **Settings > System > Display > Graphics**, select Google Chrome, set **GPU preference** to **High performance**, then type `chrome://restart` in Chrome. Check with "Show tracking points": the last line must name the fast chip (for example NVIDIA). "Let Windows decide" gives Chrome the slow chip. |
| No voice, only sounds | Check the voice language and volume. Record the words in Parent settings on this device or install a matching offline voice. |
| "Python is not installed" | Install Python from python.org and tick "Add to PATH". |
| Port already in use | Close other `PLAY.bat` windows, or change `set PORT=8000` in `PLAY.bat`. |

## 7. Host your own copy for phone play

Use a trusted static host with HTTPS. Set `web` as the publishing directory, with `index.html` at its root. No build command is needed. Keep the subfolders intact, including `models`.

For GitHub Pages, use a [Pages deployment workflow](https://docs.github.com/en/pages/getting-started-with-github-pages/using-custom-workflows-with-github-pages) with `web` as the upload path. Publishing a repository alone doesn't start a website. Open the resulting HTTPS address on your phone. Recordings from localhost won't appear on the new site.
