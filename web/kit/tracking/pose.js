// MediaPipe Pose (in the browser). Loaded only when a camera game starts.
// The library, WASM and models are bundled with the game.
//
// Two models: 'full' (accurate, ~9 MB, default) and 'lite' (fast, ~6 MB).
// If the full model is too slow on this device, Pose falls back to lite by itself.

const WASM_DIR = new URL('../../vendor/tasks-vision/wasm', import.meta.url).href;
const MODELS = {
  full: new URL('../../models/pose_landmarker_full.task', import.meta.url).href,
  lite: new URL('../../models/pose_landmarker_lite.task', import.meta.url).href,
};

// Automatic fallback: full -> lite when one detection takes longer than
// SLOW_MS on average for SLOW_SECS seconds.
const SLOW_MS = 70;   // measured: lite and full differ only ~5-15% on a PC, so fall back only when really slow
const SLOW_SECS = 4;
const WARMUP_SECS = 3; // the first detections are slow (GPU warm-up): not counted

// Landmark indexes used as touch points.
export const POINTS = {
  hand: [15, 16, 17, 18, 19, 20],
  foot: [27, 28, 31, 32],
  head: [0],
  mouth: [9, 10],   // mouth corners (eating games: hand to mouth)
};
export const KIND_OF = {};
for (const [kind, ids] of Object.entries(POINTS)) for (const i of ids) KIND_OF[i] = kind;

let landmarker = null;
let loading = null;
let lastTs = 0;
let lib = null;      // { FilesetResolver, PoseLandmarker, files }
let slowFor = 0;
let warm = 0;      // seconds since the model is ready
let gen = 0;       // bumps on unload(), so a late load result is dropped

export const Pose = {
  status: 'off',     // 'off' | 'loading' | 'ready' | 'error'
  delegate: null,    // 'GPU' | 'CPU'
  wanted: 'full',    // the model the parent picked
  model: null,       // the model that runs now
  fellBack: false,   // true when 'full' was too slow and Pose switched to 'lite'
  ms: 0,             // average time of one detection (ms)

  // Pick the model ('full' or 'lite'). Takes effect at the next load().
  use(quality) {
    const q = quality === 'lite' ? 'lite' : 'full';
    if (q === this.wanted) return;
    this.wanted = q;
    this.fellBack = false;
    this.unload();
  },

  load() {
    if (landmarker) return Promise.resolve(true);
    if (loading) return loading;
    this.status = 'loading';
    const model = this.fellBack ? 'lite' : this.wanted;
    const my = gen;
    loading = (async () => {
      try {
        if (!lib) {
          const { FilesetResolver, PoseLandmarker } = await import('../../vendor/tasks-vision/vision_bundle.mjs');
          const files = await FilesetResolver.forVisionTasks(WASM_DIR);
          lib = { FilesetResolver, PoseLandmarker, files };
        }
        const opts = (delegate) => ({
          baseOptions: { modelAssetPath: MODELS[model], delegate },
          runningMode: 'VIDEO',
          numPoses: 2,
          minPoseDetectionConfidence: 0.5,
          minPosePresenceConfidence: 0.5,
          minTrackingConfidence: 0.5,
        });
        let lm;
        try {
          lm = await lib.PoseLandmarker.createFromOptions(lib.files, opts('GPU'));
          this.delegate = 'GPU';
        } catch (e) {
          console.warn('[pose] GPU failed, using CPU', e);
          lm = await lib.PoseLandmarker.createFromOptions(lib.files, opts('CPU'));
          this.delegate = 'CPU';
        }
        if (my !== gen) { lm.close(); return false; } // unload() was called meanwhile
        landmarker = lm;
        this.model = model;
        this.ms = 0;
        slowFor = 0;
        warm = 0;
        this.status = 'ready';
        return true;
      } catch (e) {
        console.warn('[pose] could not load body tracking; motion detection still works', e);
        if (my === gen) { this.status = 'error'; loading = null; }
        return false;
      }
    })();
    return loading;
  },

  unload() {
    if (landmarker) { try { landmarker.close(); } catch { /* already closed */ } }
    gen++;
    landmarker = null;
    loading = null;
    this.model = null;
    this.status = 'off';
  },

  // Returns an array of people; each person is an array of 33 landmarks
  // {x, y, z, visibility} in normalized video coordinates (not mirrored).
  // dt: seconds since the last call (for the slow-device check).
  detect(video, dt = 0) {
    if (!landmarker) return [];
    let ts = performance.now();
    if (ts <= lastTs) ts = lastTs + 1; // timestamps must increase
    lastTs = ts;
    try {
      const t0 = performance.now();
      const out = landmarker.detectForVideo(video, ts).landmarks || [];
      const ms = performance.now() - t0;
      warm += dt;
      if (warm < WARMUP_SECS) this.ms = ms;  // no average during the warm-up
      else { this.ms += 0.1 * (ms - this.ms); this.checkSpeed(dt); }
      return out;
    } catch (e) {
      console.warn('[pose] detect failed', e);
      return [];
    }
  },

  checkSpeed(dt) {
    if (this.model !== 'full') return;
    slowFor = this.ms > SLOW_MS ? slowFor + dt : 0;
    if (slowFor > SLOW_SECS) {
      console.warn(`[pose] full model too slow (${this.ms.toFixed(0)} ms), switching to lite`);
      this.fellBack = true;
      this.unload();
      this.load();
    }
  },
};
