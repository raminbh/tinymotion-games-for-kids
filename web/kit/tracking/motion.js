// Motion detection fallback: toddlers are hard to track, so any movement
// near a target also counts. Works on a small grayscale copy of the video.
//
// A cell is "active" when it changed in this tick AND the previous tick,
// which removes most single-frame camera noise.

const GW = 96;
const GH = 54;
const PIXEL_DIFF = 28;      // 0..255 brightness change that counts as motion
const GLOBAL_MAX = 0.45;    // more than this changed = light change / camera move -> ignore

export function createMotion() {
  const canvas = document.createElement('canvas');
  canvas.width = GW;
  canvas.height = GH;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  let prev = null;
  let changed = new Uint8Array(GW * GH);
  let prevChanged = new Uint8Array(GW * GH);
  const active = new Uint8Array(GW * GH);

  const motion = {
    GW, GH,
    active,            // 1 = moving cell (grid in video space, not mirrored)
    fraction: 0,       // share of active cells in the whole frame
    centroid: null,    // {u, v} normalized video coords of the motion, or null

    reset() { prev = null; active.fill(0); this.fraction = 0; this.centroid = null; },

    update(video) {
      g.drawImage(video, 0, 0, GW, GH);
      const px = g.getImageData(0, 0, GW, GH).data;
      const gray = new Uint8Array(GW * GH);
      for (let i = 0, j = 0; i < gray.length; i++, j += 4) {
        gray[i] = (px[j] * 77 + px[j + 1] * 150 + px[j + 2] * 29) >> 8;
      }
      [prevChanged, changed] = [changed, prevChanged];
      let nChanged = 0;
      for (let i = 0; i < gray.length; i++) {
        const c = prev && Math.abs(gray[i] - prev[i]) > PIXEL_DIFF ? 1 : 0;
        changed[i] = c;
        nChanged += c;
      }
      prev = gray;
      const ignore = nChanged / gray.length > GLOBAL_MAX;
      let n = 0, su = 0, sv = 0;
      for (let i = 0; i < gray.length; i++) {
        const a = !ignore && changed[i] && prevChanged[i] ? 1 : 0;
        active[i] = a;
        if (a) { n++; su += i % GW; sv += (i / GW) | 0; }
      }
      this.fraction = n / gray.length;
      this.centroid = n > 6 ? { u: (su / n + 0.5) / GW, v: (sv / n + 0.5) / GH } : null;
    },
  };
  return motion;
}
