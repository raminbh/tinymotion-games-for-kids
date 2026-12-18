// Stable ids for the people MediaPipe sees. MediaPipe may list the same two
// people in a different order from one frame to the next; this matches each
// person to the nearest person of the last frame, so smoothing and "follow
// one child" stay on the same body.
//
// Works on normalized video coordinates (0..1), so it is easy to test.

const MATCH_MAX = 0.25;   // max center jump between two frames (share of the picture)
const BODY = [11, 12, 23, 24];

const seen = (lm) => lm && (lm.visibility ?? 1) >= 0.5;

// Body center of one person in video coordinates, or null.
export function personCenter(lms) {
  let ids = BODY.filter((i) => seen(lms[i]));
  if (!ids.length) ids = lms.map((_, i) => i).filter((i) => seen(lms[i]));
  if (!ids.length) return null;
  let x = 0, y = 0;
  for (const i of ids) { x += lms[i].x; y += lms[i].y; }
  return { x: x / ids.length, y: y / ids.length };
}

// The head height of a person in the picture (bigger = lower in the picture).
function headY(lms) {
  if (seen(lms[0])) return lms[0].y;
  return personCenter(lms)?.y ?? 0;
}

export function createPeopleTracker({ lostSecs = 1.0 } = {}) {
  let prev = [];         // [{ id, x, y }]
  let nextId = 1;
  let locked = null;     // id of the followed child
  let lostFor = 0;

  return {
    get locked() { return locked; },

    // people: array of landmark arrays. Returns [{ id, lms, center }].
    update(people, dt) {
      const cur = people.map((lms) => ({ lms, center: personCenter(lms), id: 0 }));
      const free = new Set(prev.map((p) => p.id));
      // Greedy matching: the closest pairs first.
      const pairs = [];
      cur.forEach((c, ci) => {
        if (!c.center) return;
        for (const p of prev) {
          const d = Math.hypot(c.center.x - p.x, c.center.y - p.y);
          if (d < MATCH_MAX) pairs.push({ ci, id: p.id, d });
        }
      });
      pairs.sort((a, b) => a.d - b.d);
      for (const { ci, id } of pairs) {
        if (cur[ci].id || !free.has(id)) continue;
        cur[ci].id = id;
        free.delete(id);
      }
      for (const c of cur) if (!c.id) c.id = nextId++;
      prev = cur.filter((c) => c.center).map((c) => ({ id: c.id, x: c.center.x, y: c.center.y }));

      // Follow one child: keep the locked id while it is seen; after lostSecs
      // without it, lock onto the person whose head is lowest in the picture
      // (a toddler is shorter than the parent).
      if (cur.some((c) => c.id === locked)) lostFor = 0;
      else lostFor += dt;
      if ((locked === null || lostFor >= lostSecs) && cur.length) {
        const child = cur.reduce((a, b) => (headY(b.lms) > headY(a.lms) ? b : a));
        locked = child.id;
        lostFor = 0;
      }
      return cur;
    },

    reset() { prev = []; locked = null; lostFor = 0; },
  };
}
