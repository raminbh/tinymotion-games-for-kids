// Small animation helpers ("juice") shared by all games: easing, pop-in,
// blinking eyes, squash and stretch. Plain functions, no state in the kit.
//
// Toddler rule: soft and slow. Nothing flashes faster than 3 times per second.

export const ease = {
  outCubic: (t) => 1 - (1 - t) ** 3,
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  // Overshoots a little and settles: good for things that appear.
  outBack: (t, s = 1.7) => 1 + (s + 1) * (t - 1) ** 3 + s * (t - 1) ** 2,
};

const clamp01 = (x) => Math.min(1, Math.max(0, x));

// Scale factor for something that appears: 0 -> a little over 1 -> 1 in `dur` seconds.
export function popIn(t, dur = 0.45) {
  return t >= dur ? 1 : Math.max(0.001, ease.outBack(clamp01(t / dur)));
}

// Blinking eyes: call blink(eyes, dt) every frame. `eyes` are the eye groups
// from makeCar(). A blink squashes the eyes for 0.16 s every 2 to 5 s; sometimes twice.
export function createBlink() {
  let wait = 1 + Math.random() * 3;
  let t = -1;
  let twice = false;
  return function blink(eyes, dt) {
    if (!eyes?.length) return;
    if (t < 0) {
      wait -= dt;
      if (wait <= 0) { t = 0; twice = Math.random() < 0.25; }
    }
    let sy = 1;
    if (t >= 0) {
      t += dt;
      const k = t / 0.16;
      sy = 1 - Math.sin(Math.min(k, 1) * Math.PI) * 0.9;
      if (k >= 1) {
        if (twice) { twice = false; t = -1; wait = 0.12; }
        else { t = -1; wait = 2 + Math.random() * 3; }
      }
    }
    for (const e of eyes) e.scale.y = sy;
  };
}

// Squash and stretch, volume kept: amount > 0 squashes (wide and flat),
// amount < 0 stretches (thin and tall). Scale is applied around the object's
// origin, so put the origin at the floor contact (a toy's body group sits on y = 0).
export function squash(obj, amount, base = 1) {
  const a = Math.max(-0.5, Math.min(0.5, amount));
  const y = 1 - a;
  const xz = 1 / Math.sqrt(y);
  obj.scale.set(base * xz, base * y, base * xz);
}

// A soft spring toward a target, for wobbles. Keep one { x, v } per value.
export function spring(s, target, dt, stiffness = 120, damping = 9) {
  const a = (target - s.x) * stiffness - s.v * damping;
  s.v += a * dt;
  s.x += s.v * dt;
  return s.x;
}
