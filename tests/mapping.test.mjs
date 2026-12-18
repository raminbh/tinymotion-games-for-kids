// Unit test for the camera -> screen mapping (mirror + object-fit: cover).
// Run: node tests/mapping.test.mjs
import { coverMap, coverUnmap } from '../web/kit/camera.js';

let fail = 0;
const near = (a, b) => Math.abs(a - b) < 1e-6;
function check(name, got, want) {
  const ok = near(got.x, want.x) && near(got.y, want.y);
  if (!ok) fail++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: got (${got.x.toFixed(2)}, ${got.y.toFixed(2)}) want (${want.x}, ${want.y})`);
}

// 16:9 video on a 16:9 screen: no crop.
const tv = { vw: 1280, vh: 720, W: 1920, H: 1080, mirror: false };
check('center', coverMap(0.5, 0.5, tv), { x: 960, y: 540 });
check('top-left', coverMap(0, 0, tv), { x: 0, y: 0 });
check('mirror flips x', coverMap(0.25, 0.5, { ...tv, mirror: true }), { x: 1440, y: 540 });

// 16:9 video on a tall phone screen (390 x 844): crop left and right.
// s = max(390/1280, 844/720) = 1.17222; shown width = 1500.44; cut = 555.22 each side.
const phone = { vw: 1280, vh: 720, W: 390, H: 844, mirror: false };
check('phone center', coverMap(0.5, 0.5, phone), { x: 195, y: 422 });
check('phone left edge cropped', coverMap(0, 1, phone), { x: -(1280 * (844 / 720) - 390) / 2, y: 844 });

// 4:3 video on a 16:9 screen: crop top and bottom.
const old = { vw: 640, vh: 480, W: 1600, H: 900, mirror: true };
check('4:3 top cropped', coverMap(0.5, 0, old), { x: 800, y: -(480 * 2.5 - 900) / 2 });

// Round trip.
for (const [u, v] of [[0.1, 0.2], [0.7, 0.9], [0.5, 0.5]]) {
  for (const s of [tv, phone, old]) {
    const p = coverMap(u, v, s);
    const back = coverUnmap(p.x, p.y, s);
    check(`round trip (${u}, ${v})`, { x: back.u, y: back.v }, { x: u, y: v });
  }
}

if (fail) { console.log(`\n${fail} failed`); process.exit(1); }
console.log('\nall passed');
