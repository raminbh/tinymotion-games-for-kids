// The camera video behind the 3D canvas, and the mapping from video
// coordinates to screen pixels (mirror + object-fit: cover crop).

const el = () => document.getElementById('cam');
let stream = null;
let token = 0;
let mirrored = false;

// Pure helper (tested in tests/mapping.html):
// normalized video point (u, v) -> screen pixels, for a <video> with
// object-fit: cover that fills a W x H screen, optionally mirrored.
export function coverMap(u, v, { vw, vh, W, H, mirror }) {
  const s = Math.max(W / vw, H / vh);
  const dw = vw * s;
  const dh = vh * s;
  const x = (mirror ? 1 - u : u) * dw - (dw - W) / 2;
  const y = v * dh - (dh - H) / 2;
  return { x, y };
}

// Inverse of coverMap: screen pixels -> normalized video point.
export function coverUnmap(x, y, { vw, vh, W, H, mirror }) {
  const s = Math.max(W / vw, H / vh);
  const dw = vw * s;
  const dh = vh * s;
  let u = (x + (dw - W) / 2) / dw;
  const v = (y + (dh - H) / 2) / dh;
  if (mirror) u = 1 - u;
  return { u, v };
}

export const Video = {
  get el() { return el(); },
  get mirrored() { return mirrored; },
  get ready() {
    const v = el();
    return !!stream && v.readyState >= 2 && v.videoWidth > 0;
  },
  get size() {
    const v = el();
    return { vw: v.videoWidth, vh: v.videoHeight, W: window.innerWidth, H: window.innerHeight, mirror: mirrored };
  },

  // Opens the camera without blocking the game: resolves with true/false.
  // facing: 'user' (front) or 'environment' (back).
  async open({ facing = 'user', mirror = true, width = 1280, height = 720 } = {}) {
    this.close();
    const my = ++token;
    mirrored = mirror;
    document.body.classList.toggle('mirror', mirror);
    try {
      const s = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: facing }, width: { ideal: width }, height: { ideal: height }, frameRate: { ideal: 30 } },
        audio: false,
      });
      if (my !== token) { s.getTracks().forEach((t) => t.stop()); return false; }
      stream = s;
      const v = el();
      v.srcObject = s;
      await v.play();
      document.body.classList.add('has-video');
      return true;
    } catch (e) {
      console.warn('[camera] no camera, using the cartoon background', e);
      return false;
    }
  },

  close() {
    token++;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    stream = null;
    const v = el();
    v.srcObject = null;
    document.body.classList.remove('has-video', 'mirror');
  },

  toScreen(u, v) { return coverMap(u, v, this.size); },
  fromScreen(x, y) { return coverUnmap(x, y, this.size); },
};
