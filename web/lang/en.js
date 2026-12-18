// English. This is the MASTER language file: every key must exist here.
// To add a language: copy this file to <code>.js, translate the values (not the keys),
// and add one line to lang/index.js. Then run: node tests/lang.test.mjs
//
// Sections:
//   words   – what the child HEARS (the parent records each word; text-to-speech reads it
//             when there is no recording). Short, simple words a 2–3-year-old knows.
//   phrases – the word order of short voice phrases. Each item is a slot name ({thing},
//             {color}) or a word key. Example: English "red car", Persian "ماشین قرمز".
//   ui      – the start screen, the in-game overlay and the parent settings.
//   games   – one block per game: title, the parent hint, option labels, choice labels.
// Text in `ui` and `games` may contain simple HTML (<b>, <br>).

export default {
  code: 'en',
  name: 'English',          // the language name in the language itself
  dir: 'ltr',               // 'ltr' or 'rtl'
  tts: 'en',                // speech language prefix for text-to-speech (BCP 47, for example 'en', 'de', 'fa')

  words: {
    car: 'car',
    ball: 'ball',
    red: 'red',
    blue: 'blue',
    yellow: 'yellow',
    green: 'green',
    where: 'where?',
    bravo: 'well done!',
    bye: 'bye-bye!',
    stop: 'stop!',
    go: 'go!',
    ready: 'ready!',
    hungry: 'hungry!',          // hungry-car, hungry-truck: "car hungry!"
    yum: 'yum yum!',            // a toy ate something / a bite
    full: 'full!',              // the tummy or the truck is full
    bite: 'one bite?',          // bite-drive: the soft reminder
    apple: 'apple',
    banana: 'banana',
    pear: 'pear',
    grapes: 'grapes',
    goal: 'goal!',              // goal: the ball is in the goal
    kick: 'kick!',              // goal: the invitation to kick the ball
    keeper: 'goalkeeper!',      // goal: now the child is the goalkeeper
    catch: 'catch!',            // goal: a robot shoots, the child catches
  },

  phrases: {
    thingColor: ['color', 'thing'],   // "red car"
    askWhere: ['where', 'thing'],     // "where? car"
  },

  ui: {
    pageTitle: 'TinyMotion: Open Source Movement Games for Kids',
    letsPlay: "Let's play!",
    holdGear: 'Parents: hold ⚙️ for settings',
    gearLabel: 'Parent settings (hold)',
    exitLabel: 'Exit (hold)',
    bye: 'Bye-bye!',
    holdExit: 'Hold ✕ to exit',
    statusTV: 'TV + camera 📺',
    statusAR: 'AR ✅',
    statusCam: 'Camera 📷',

    parentTitle: 'Parent settings',
    done: 'Done',
    langTitle: '🌐 Language',
    voiceLang: 'Voice language (what the child hears)',
    uiLang: 'Menu language (what you read)',
    langNote: 'Each language keeps its own recordings.',
    voiceTitle: '🎙️ Your voice',
    voiceNote: 'Tap ● and say the word. Recording stops after 3 seconds, or when you tap ■. All games share your recordings on this device. For missing words, the game uses an offline voice if available.',
    play: 'Play',
    record: 'Record',
    delete: 'Delete',
    timeTitle: '⏱️ Play time',
    stopAfter: 'Stop the game after',
    min5: '5 min',
    min10: '10 min',
    min15: '15 min',
    noLimit: 'No limit',
    tvTitle: '📺 TV camera games',
    camera: 'Camera',
    camFront: 'Front / webcam (mirror)',
    camBack: 'Back',
    detect: 'Touch detection',
    detectBoth: 'Body + motion',
    detectBody: 'Body only',
    detectMotion: 'Motion only',
    tracking: 'Body tracking',
    trackFull: 'Accurate',
    trackLite: 'Fast (for slow phones)',
    oneChild: 'Follow one child (other people do not count)',
    together: 'Play with a parent: your hands count too (walking and steering still follow the child)',
    handMarks: 'Glowing mittens on the hands (your child sees what the camera sees)',
    camSoft: 'Soft frame around the camera picture (for fast devices)',
    showPoints: 'Show tracking points (for testing)',
    privacy: 'The camera picture is used only on this device. Nothing is uploaded.',
  },

  games: {
    'traffic-light': {
      title: 'Traffic Light',
      hint: 'Put the camera 2–3 m from your child. The whole body must be visible.',
      opt: {
        tlHandsUp: 'Both hands up = red light',
        tlDuck: 'A duck crosses the street on red',
      },
    },
    'cross-street': {
      title: 'Cross the Street',
      hint: 'Camera 2–3 m away, the whole body visible. Your child starts at one side of the room and walks across on green.',
      opt: {
        csWaitStar: 'A star for waiting on red',
        csRedSecs: 'Red light time',
        csRedSecs_4: 'Short (3–5 s)',
        csRedSecs_7: 'Normal (6–8 s)',
        csRedSecs_10: 'Long (9–11 s)',
      },
    },
    'hungry-car': {
      title: 'Hungry Car',
      hint: 'Camera 2–3 m away, the upper body visible. Your child touches a fruit with a hand to feed the car.',
      opt: {
        hcFull: 'Fruits until the car is full',
        hcFull_3: '3 fruits',
        hcFull_5: '5 fruits',
        hcLow: 'Fruits lower (for a small or sitting child)',
      },
    },
    'hungry-truck': {
      title: 'Hungry Truck',
      hint: 'Camera 2–3 m away, the whole body visible, about 3 m of clear floor. Your child walks to the ball or kicks it to the truck.',
      opt: {
        htLoad: 'Balls until the truck is full',
        htLoad_3: '3 balls',
        htLoad_5: '5 balls',
        htWalk: 'Walking to the ball pushes it (else hands and feet only)',
      },
    },
    'bite-drive': {
      title: 'Bite and Drive',
      hint: 'For real meals. Put the camera about 1 m in front of the high chair: face and both hands visible. Each bite moves the car one step. Tap the screen to count a bite yourself. Stay with your child while eating. For long meals, set the play time to 15 min or no limit.',
      opt: {
        bdSteps: 'Bites until the car is home',
        bdSteps_3: '3 bites',
        bdSteps_5: '5 bites',
        bdSteps_8: '8 bites',
        bdGap: 'Time between two counted bites (no reward for eating fast)',
        bdGap_4: '4 s',
        bdGap_8: '8 s',
        bdGap_15: '15 s',
        bdAuto: 'The camera counts the bites (off = only your taps count)',
        bdRemind: 'Soft reminder after 25 s without a bite',
      },
    },
    goal: {
      title: 'Football',
      hint: 'Camera 2.5–3 m away: the whole body and the feet visible. About 3 m of clear floor. Your child kicks the ball into a goal; later a robot shoots and your child catches. Tap the ball to help.',
      opt: {
        glDemo: 'After 13 s without a kick, the ball shows a kick by itself',
        glKeeper: 'Switch roles: after 3 goals your child is the goalkeeper',
      },
    },
    'drive-car': {
      title: 'Drive the Car',
      hint: 'Camera 2–3 m away, the upper body visible, some room to the sides. Your child holds the arms out like a steering wheel and tilts them, or walks left and right. Tap where the car should go to help.',
      opt: {
        dcSteer: 'Steer with',
        dcSteer_both: 'Arms and walking',
        dcSteer_arms: 'Arms only',
        dcSteer_walk: 'Walking only',
      },
    },
    'road-trip': {
      title: 'Road Trip',
      hint: 'Camera 2–3 m away at the height of your child\'s chest, the upper body visible, some room to the sides. The car drives by itself. Your child holds the arms out like a steering wheel and tilts them, or walks left and right, to drive to the ball. Tap the left or right part of the screen to help.',
      opt: {
        rtSteer: 'Steer with',
        rtSteer_both: 'Arms and walking',
        rtSteer_arms: 'Arms only',
        rtSteer_walk: 'Walking only',
        rtLights: 'Traffic lights on the way (the car stops on red)',
      },
    },
    'toy-hunt': {
      title: 'Cars & Balls',
      hint: 'Point the phone at the floor',
      opt: {
        cars: 'Cars',
        balls: 'Balls',
        useXR: 'Use real AR (floor tracking) when the phone supports it',
      },
      xrYes: 'This phone supports real AR. ✅',
      xrNo: 'This browser has no WebXR AR. The game uses camera mode. On Android, use Chrome and install "Google Play Services for AR".',
    },
  },
};
