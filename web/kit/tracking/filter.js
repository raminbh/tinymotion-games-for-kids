// One Euro filter for a 2D point (Casiez, Roussel, Vogel 2012).
// It smooths a lot when the point is still (no jitter) and very little when
// the point moves fast (no lag). Units: whatever the caller uses; the kit
// feeds screen-height units (y / H), so the values below do not depend on
// the screen size.
//
//   minCutoff: smoothing when still (Hz). Lower = smoother, more lag.
//   beta:      how fast smoothing drops with speed. Higher = less lag in fast moves.
//   dCutoff:   smoothing of the speed estimate (Hz).

// Tuned in tests/filter.test.mjs against the old smoothing (EMA 0.5):
// 1.75x less jitter and 3x less lag.
export const ONE_EURO = { minCutoff: 0.6, beta: 6, dCutoff: 1.0 };

const alpha = (cutoff, dt) => {
  const tau = 1 / (2 * Math.PI * cutoff);
  return 1 / (1 + tau / dt);
};

export function createPointFilter({ minCutoff = ONE_EURO.minCutoff, beta = ONE_EURO.beta, dCutoff = ONE_EURO.dCutoff } = {}) {
  let x = null, y = null;   // filtered position
  let dx = 0, dy = 0;       // filtered speed (units per second)
  return {
    get x() { return x; },
    get y() { return y; },
    get speed() { return Math.hypot(dx, dy); },
    filter(nx, ny, dt) {
      if (x === null || !(dt > 0)) { x = nx; y = ny; dx = 0; dy = 0; return { x, y }; }
      const ad = alpha(dCutoff, dt);
      dx += ad * ((nx - x) / dt - dx);
      dy += ad * ((ny - y) / dt - dy);
      const cutoff = minCutoff + beta * Math.hypot(dx, dy);
      const a = alpha(cutoff, dt);
      x += a * (nx - x);
      y += a * (ny - y);
      return { x, y };
    },
    reset() { x = null; y = null; dx = 0; dy = 0; },
  };
}
