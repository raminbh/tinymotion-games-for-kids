// One place for every kind of "touch" a camera game gets:
//   - body tracking points (hands, feet, head) from MediaPipe Pose
//   - motion in a screen region (fallback when Pose loses the child)
//   - finger / mouse taps (the parent can always help)
// All positions are screen pixels (the mirrored picture the child sees).

import { Pose, KIND_OF } from './tracking/pose.js';
import { createMotion } from './tracking/motion.js';
import { createPointFilter } from './tracking/filter.js';
import { createPeopleTracker } from './tracking/people.js';
import { Video, coverMap } from './camera.js';

const DETECT_MS = 33;     // max ~30 tracking updates per second
const VIS_MIN = 0.5;      // skip landmarks with lower visibility
const ALPHA = 0.5;        // old simple smoothing (settings.smoothing = 'simple'), 0..1
const V_ALPHA = 0.5;      // smoothing of the point speed (vx, vy)
const CENTER_FILTER = { minCutoff: 0.4, beta: 3 }; // the body center: smoother than hands

export function createInput(settings) {
  const motion = createMotion();
  const smooth = new Map();   // key -> { f: point filter, x, y, vx, vy }
  const tracker = createPeopleTracker();
  let renderCount = 0;
  let renderT = 0;
  let renderFps = 0;
  let tracking = false;
  let lastTick = 0;
  let skipNext = false;       // the frame after a tracking update only draws (see tick)
  let lastVideoTime = -1;
  let taps = [];
  let cellXY = null;
  let cellKey = '';
  let fpsCount = 0;
  let fpsT = 0;

  const body = {
    people: 0,          // number of people Pose sees
    points: [],         // [{x, y, vx, vy, kind: 'hand'|'foot'|'head', source: 'body', person, lm}] (lm: MediaPipe landmark id)
    center: null,       // {x, y} body center (hips, else shoulders, else motion), or null
    handsUp: false,     // both wrists above the nose (any person)
    size: null,         // shoulder width in screen pixels (smoothed), or null: scale for distances near the body
    seenFor: 0,         // seconds a person has been seen without a break
    fps: 0,             // tracking updates per second
    followed: null,     // id of the followed child ("follow one child" setting), or null
    child: null,        // id of the child (the lowest head), also with "play with a parent"; or null
    childPoints: [],    // the child's points only: use them for one-body moves (arm steering)
  };

  const useMotion = () => settings.detect !== 'body';
  const usePose = () => settings.detect !== 'motion';

  // Smooth one screen point. key: a stable id; returns the smoothed state.
  function smoothPoint(key, raw, dt, opts) {
    let s = smooth.get(key);
    if (!s) {
      s = { f: createPointFilter(opts), x: raw.x, y: raw.y, vx: 0, vy: 0 };
      smooth.set(key, s);
    }
    const H = window.innerHeight || 1;
    let nx, ny;
    if (settings.smoothing === 'simple') {
      nx = s.x + ALPHA * (raw.x - s.x);
      ny = s.y + ALPHA * (raw.y - s.y);
    } else {
      const p = s.f.filter(raw.x / H, raw.y / H, dt);
      nx = p.x * H;
      ny = p.y * H;
    }
    s.vx += V_ALPHA * ((nx - s.x) / dt - s.vx);
    s.vy += V_ALPHA * ((ny - s.y) / dt - s.vy);
    s.x = nx;
    s.y = ny;
    return s;
  }

  function cells() {
    const s = Video.size;
    const key = `${s.vw}x${s.vh}x${s.W}x${s.H}x${s.mirror}`;
    if (key !== cellKey) {
      cellKey = key;
      cellXY = new Float32Array(motion.GW * motion.GH * 2);
      for (let cy = 0; cy < motion.GH; cy++) {
        for (let cx = 0; cx < motion.GW; cx++) {
          const p = coverMap((cx + 0.5) / motion.GW, (cy + 0.5) / motion.GH, s);
          const i = (cy * motion.GW + cx) * 2;
          cellXY[i] = p.x;
          cellXY[i + 1] = p.y;
        }
      }
    }
    return cellXY;
  }

  function lmScreen(lm) { return Video.toScreen(lm.x, lm.y); }
  const vis = (lm) => lm && (lm.visibility ?? 1) >= VIS_MIN;

  const input = {
    body,
    motion,
    get tracking() { return tracking; },

    // Start body tracking + motion detection (the camera must be open).
    start() {
      tracking = true;
      motion.reset();
      smooth.clear();
      tracker.reset();
      Pose.use(settings.trackQuality);
      if (usePose()) Pose.load();
    },

    stop() {
      tracking = false;
      motion.reset();
      smooth.clear();
      tracker.reset();
      taps = [];
      Object.assign(body, { people: 0, points: [], center: null, handsUp: false, size: null, seenFor: 0, fps: 0, followed: null, child: null, childPoints: [] });
    },

    addTap(t) { taps.push({ ...t, used: false }); },
    takeUnusedTaps() {
      const out = taps.filter((t) => !t.used);
      taps = [];
      return out;
    },

    // Called by the core every frame. Returns true when it ran a tracking update.
    tick(now) {
      if (!tracking || !Video.ready) return false;
      // A detection blocks its frame (40+ ms on a slow PC). Never detect in two
      // frames in a row: the next frame then draws at full speed. On a slow device
      // this almost doubles the screen FPS at about the same tracking rate.
      if (skipNext) { skipNext = false; return false; }
      if (now - lastTick < DETECT_MS) return false;
      const v = Video.el;
      if (v.currentTime === lastVideoTime) return false;
      const dt = Math.min((now - lastTick) / 1000, 0.25);
      lastVideoTime = v.currentTime;
      skipNext = true;
      lastTick = now;

      fpsCount++;
      if (now - fpsT > 1000) { body.fps = fpsCount; fpsCount = 0; fpsT = now; }

      if (useMotion()) motion.update(v);

      let people = [];
      if (usePose() && Pose.status === 'ready') people = Pose.detect(v, dt);
      else if (usePose() && Pose.status === 'off') Pose.load();

      // Stable ids per person; with "follow one child" only that child counts.
      // "Play with a parent": everybody's points count (touches), but the body
      // center, size and "hands up" come from the child, so walking and steering
      // still follow the child.
      let tracked = tracker.update(people, dt);
      const follow = settings.oneChild !== false;
      const together = !!settings.together;
      const child = tracker.locked;
      if (follow && !together) tracked = tracked.filter((t) => t.id === child);
      if (together) tracked.sort((a, b) => (b.id === child) - (a.id === child));

      const points = [];
      const seen = new Set();
      let center = null;
      let handsUp = false;
      let size = null;
      for (const { id, lms } of tracked) {
        for (let i = 0; i < lms.length; i++) {
          const kind = KIND_OF[i];
          if (!kind || !vis(lms[i])) continue;
          const key = id * 100 + i;
          seen.add(key);
          const s = smoothPoint(key, lmScreen(lms[i]), dt);
          points.push({ x: s.x, y: s.y, vx: s.vx, vy: s.vy, kind, source: 'body', person: id, lm: i });
        }
        if (!center) {
          const [a, b] = vis(lms[23]) && vis(lms[24]) ? [lms[23], lms[24]]
            : vis(lms[11]) && vis(lms[12]) ? [lms[11], lms[12]] : [null, null];
          if (a) {
            const pa = lmScreen(a), pb = lmScreen(b);
            const key = id * 100 + 99;
            seen.add(key);
            const s = smoothPoint(key, { x: (pa.x + pb.x) / 2, y: (pa.y + pb.y) / 2 }, dt, CENTER_FILTER);
            center = { x: s.x, y: s.y };
          }
        }
        if (size === null && vis(lms[11]) && vis(lms[12])) {
          const a = lmScreen(lms[11]), b = lmScreen(lms[12]);
          const key = id * 100 + 98;
          seen.add(key);
          size = smoothPoint(key, { x: Math.hypot(a.x - b.x, a.y - b.y), y: 0 }, dt, CENTER_FILTER).x;
        }
        if ((!together || id === child) && vis(lms[0]) && vis(lms[15]) && vis(lms[16]) && lms[15].y < lms[0].y && lms[16].y < lms[0].y) handsUp = true;
      }
      for (const k of smooth.keys()) if (!seen.has(k)) smooth.delete(k);

      if (!center && useMotion() && motion.centroid && motion.fraction > 0.01) {
        center = Video.toScreen(motion.centroid.u, motion.centroid.v);
      }

      body.people = people.length;
      body.points = points;
      body.center = center;
      body.handsUp = handsUp;
      body.size = size;
      body.seenFor = tracked.length ? body.seenFor + dt : 0;
      body.followed = follow ? tracker.locked : null;
      body.child = follow || together ? child : null;
      body.childPoints = together ? points.filter((p) => p.person === child) : points;
      return true;
    },

    // Share of moving cells inside a screen circle (0..1).
    motionIn(x, y, r) {
      if (!tracking || !Video.ready || !useMotion()) return 0;
      const xy = cells();
      const r2 = r * r;
      let n = 0, a = 0;
      for (let i = 0, j = 0; i < motion.active.length; i++, j += 2) {
        const dx = xy[j] - x, dy = xy[j + 1] - y;
        if (dx * dx + dy * dy < r2) { n++; a += motion.active[i]; }
      }
      return n ? a / n : 0;
    },

    // Is anything touching this screen circle? Returns a touch or null.
    //   kinds: body point kinds that count (default hands and feet)
    //   motion: also accept motion (default true), minMotion: share of moving cells
    // A tap that hits is marked as used (the game's onTouch does not get it).
    hitCircle(x, y, r, { kinds = ['hand', 'foot'], motion: allowMotion = true, minMotion = 0.22 } = {}) {
      for (const t of taps) {
        if (!t.used && (t.x - x) ** 2 + (t.y - y) ** 2 < r * r) {
          t.used = true;
          return { x: t.x, y: t.y, vx: 0, vy: 0, kind: 'tap', source: 'pointer' };
        }
      }
      let best = null, bestD = r * r;
      for (const p of body.points) {
        if (!kinds.includes(p.kind)) continue;
        const d = (p.x - x) ** 2 + (p.y - y) ** 2;
        if (d < bestD) { bestD = d; best = p; }
      }
      if (best) return { ...best };
      if (allowMotion && this.motionIn(x, y, r) >= minMotion) {
        return { x, y, vx: 0, vy: 0, kind: 'motion', source: 'motion' };
      }
      return null;
    },

    // Debug overlay ("Show tracking points" in parent settings).
    drawDebug(canvas, extra = '') {
      const now = performance.now();
      renderCount++;
      if (now - renderT > 1000) { renderFps = renderCount; renderCount = 0; renderT = now; }
      const on = settings.showPoints && tracking;
      canvas.hidden = !on;
      if (!on) return;
      const W = window.innerWidth, H = window.innerHeight;
      if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, W, H);
      if (Video.ready && useMotion()) {
        const xy = cells();
        const cw = (W / motion.GW) * 1.2;
        g.fillStyle = 'rgba(0, 220, 255, 0.35)';
        for (let i = 0, j = 0; i < motion.active.length; i++, j += 2) {
          if (motion.active[i]) g.fillRect(xy[j] - cw / 2, xy[j + 1] - cw / 2, cw, cw);
        }
      }
      const colors = { hand: '#ffd23f', foot: '#4dd0e1', head: '#ff80ab', mouth: '#ff5252' };
      for (const p of body.points) {
        g.fillStyle = colors[p.kind];
        g.beginPath();
        g.arc(p.x, p.y, 10, 0, Math.PI * 2);
        g.fill();
      }
      if (body.center) {
        g.strokeStyle = '#fff';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(body.center.x, body.center.y, 22, 0, Math.PI * 2);
        g.stroke();
      }
      const model = Pose.model ? ` ${Pose.model}${Pose.fellBack ? ' (fallback)' : ''}` : '';
      const lines = [
        `screen ${renderFps} fps | tracking ${body.fps} fps | pose ${Pose.ms.toFixed(1)} ms${extra ? ' | ' + extra : ''}`,
        `pose: ${Pose.status}${model}${Pose.delegate ? ' ' + Pose.delegate : ''} | people: ${body.people}${body.followed ? ' | following #' + body.followed : ''} | motion ${(motion.fraction * 100).toFixed(1)}%`,
      ];
      g.font = '14px system-ui, sans-serif';
      const boxW = Math.max(520, ...lines.map((l) => g.measureText(l).width + 14));
      g.fillStyle = 'rgba(0,0,0,.55)';
      g.fillRect(8, H - 14 - lines.length * 22, boxW, lines.length * 22 + 6);
      g.fillStyle = '#fff';
      lines.forEach((l, i) => g.fillText(l, 14, H - 16 - (lines.length - 1 - i) * 22));
    },
  };
  return input;
}
