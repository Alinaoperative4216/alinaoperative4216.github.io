const test = require('node:test');
const assert = require('node:assert/strict');
const Trace = require('../js/trace.js');
const Curve = require('../js/curve.js');
const Vector = require('../js/vector.js');

/* A white RGBA picture; `ink(x, y)` true means a black pixel. */
function picture(W, H, ink) {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const p = (y * W + x) * 4;
      const dark = ink(x, y);
      data[p] = data[p + 1] = data[p + 2] = dark ? 0 : 255;
      data[p + 3] = 255;
    }
  }
  return { width: W, height: H, data: data };
}

function ringArea(nodes) {
  return Vector.signedArea(Curve.flattenRing(nodes, 0.05));
}

// The picture maps 1 px -> 10 font units: (0, 0) at the lower-left corner.
const PLACE = { x: 0, y: 0, width: 1000, height: 1000 };

test('the presets are the Black and White VectorCraft presets with their values', () => {
  assert.equal(Trace.PRESETS.length, 6);
  assert.deepEqual(Trace.PRESETS.map((p) => p.name), [
    'Default', 'Black and White Logo', 'Sketched Art', 'Silhouettes', 'Line Art', 'Technical Drawing'
  ]);
  assert.deepEqual(Trace.presetSettings('default'), { threshold: 128, paths: 50, corners: 75, noise: 25, snap: false });
  assert.deepEqual(Trace.presetSettings('technical-drawing'), { threshold: 128, paths: 50, corners: 100, noise: 1, snap: true });
  assert.deepEqual(Trace.presetSettings('silhouettes'), { threshold: 200, paths: 50, corners: 50, noise: 90, snap: false });
  const s = Trace.settings({ threshold: 999, paths: -5, noise: 'bad' });
  assert.equal(s.threshold, 255);
  assert.equal(s.paths, 0);
  assert.equal(s.noise, 25);
});

test('a filled square traces to one clockwise outline in font units', () => {
  const img = picture(100, 100, (x, y) => x >= 20 && x < 60 && y >= 30 && y < 70);
  const res = Trace.trace(img, PLACE, { threshold: 128, paths: 50, corners: 75, noise: 5 });
  assert.equal(res.paths, 1);
  assert.equal(res.anchors, res.contours[0].length);
  assert.ok(res.anchors <= 8, 'a square needs few points: ' + res.anchors);
  const ring = Curve.flattenRing(res.contours[0], 0.1);
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  // pixels x 20..60 -> font x 200..600; pixel y 30..70 -> font y 300..700
  assert.ok(Math.min(...xs) >= 196 && Math.min(...xs) <= 204, 'xMin near 200: ' + Math.min(...xs));
  assert.ok(Math.max(...xs) >= 596 && Math.max(...xs) <= 604, 'xMax near 600: ' + Math.max(...xs));
  assert.ok(Math.min(...ys) >= 296 && Math.min(...ys) <= 304, 'yMin near 300: ' + Math.min(...ys));
  assert.ok(Math.max(...ys) >= 696 && Math.max(...ys) <= 704, 'yMax near 700: ' + Math.max(...ys));
  assert.ok(ringArea(res.contours[0]) < 0, 'outer outline is clockwise');
});

test('a hole becomes a counter-clockwise contour', () => {
  const img = picture(100, 100, (x, y) => {
    if (x < 10 || x >= 90 || y < 10 || y >= 90) return false;
    return !(x >= 35 && x < 65 && y >= 35 && y < 65);
  });
  const res = Trace.trace(img, PLACE, { threshold: 128, noise: 5, corners: 100 });
  assert.equal(res.paths, 2, 'outer plus hole');
  const areas = res.contours.map(ringArea);
  assert.equal(areas.filter((a) => a < 0).length, 1, 'one clockwise outer');
  assert.equal(areas.filter((a) => a > 0).length, 1, 'one counter-clockwise hole');
  const hole = res.contours[areas.findIndex((a) => a > 0)];
  const ring = Curve.flattenRing(hole, 0.1);
  const xs = ring.map((p) => p[0]);
  const ys = ring.map((p) => p[1]);
  assert.ok(Math.min(...xs) >= 346 && Math.max(...xs) <= 654);
  assert.ok(Math.min(...ys) >= 346 && Math.max(...ys) <= 654);
});

test('the threshold decides what counts as ink and Noise drops small areas', () => {
  const grey = new Uint8ClampedArray(100 * 100 * 4);
  for (let i = 0; i < 100 * 100; i++) {
    grey[i * 4] = grey[i * 4 + 1] = grey[i * 4 + 2] = i < 50 * 100 ? 140 : 255;
    grey[i * 4 + 3] = 255;
  }
  const img = { width: 100, height: 100, data: grey };
  assert.equal(Trace.trace(img, PLACE, { threshold: 128, noise: 1 }).paths, 0, '140 is lighter than 128');
  assert.equal(Trace.trace(img, PLACE, { threshold: 150, noise: 1 }).paths, 1, '140 is darker than 150');

  // A big square plus 3x3 dots: Noise 25 leaves the dots out.
  const withDots = picture(100, 100, (x, y) => {
    const big = x >= 10 && x < 60 && y >= 10 && y < 60;
    const dot1 = x >= 80 && x < 83 && y >= 80 && y < 83;
    const dot2 = x >= 90 && x < 93 && y >= 10 && y < 13;
    return big || dot1 || dot2;
  });
  assert.equal(Trace.trace(withDots, PLACE, { noise: 25, threshold: 128 }).paths, 1, 'dots of 9 px are left out');
  assert.equal(Trace.trace(withDots, PLACE, { noise: 2, threshold: 128 }).paths, 3, 'with Noise 2 the dots stay');
});

test('a circle traces to a smooth vector outline with few anchors', () => {
  const cx = 64;
  const cy = 64;
  const r = 50;
  const img = picture(128, 128, (x, y) => (x - cx) * (x - cx) + (y - cy) * (y - cy) <= r * r);
  const res = Trace.trace(img, { x: 0, y: 0, width: 1280, height: 1280 }, { paths: 50, corners: 75, noise: 25, snap: false, threshold: 128 });
  assert.equal(res.paths, 1);
  assert.ok(res.anchors >= 6 && res.anchors <= 48, 'a circle needs a modest number of nodes: ' + res.anchors);
  assert.ok(res.contours[0].some((n) => !n.on), 'smooth points become curves');
  const flat = Curve.flattenRing(res.contours[0], 0.05);
  let minR = Infinity;
  let maxR = -Infinity;
  for (const p of flat) {
    const rr = Math.hypot(p[0] - cx * 10, p[1] - (128 - cy) * 10);
    minR = Math.min(minR, rr);
    maxR = Math.max(maxR, rr);
  }
  assert.ok(maxR - minR < 110, 'stays within about one pixel of the circle: ' + (minR.toFixed(0) + '..' + maxR.toFixed(0)));
});

test('Snap Curves To Lines makes a near-level side exactly level', () => {
  // A block whose top edge rises by 1 px over 40 px (1.4 degrees).
  const img = picture(100, 100, (x, y) => {
    if (x < 20 || x >= 60 || y < 20) return false;
    const top = 40 + Math.round((x - 20) / 40);
    return y < top;
  });
  const snap = Trace.trace(img, PLACE, { threshold: 128, noise: 1, corners: 100, paths: 50, snap: true });
  const flat = Curve.flattenRing(snap.contours[0], 0.1);
  const top = flat.filter((p) => p[1] < 700).map((p) => p[1]);
  assert.ok(top.length >= 2);
  assert.equal(Math.max(...top), Math.min(...top), 'the tilted side is level: ' + Math.max(...top) + ' / ' + Math.min(...top));
  const nosnap = Trace.trace(img, PLACE, { threshold: 128, noise: 1, corners: 100, paths: 50, snap: false });
  const flat2 = Curve.flattenRing(nosnap.contours[0], 0.1);
  const top2 = flat2.filter((p) => p[1] < 700).map((p) => p[1]);
  assert.ok(Math.max(...top2) - Math.min(...top2) > 5, 'without snap the tilt stays: ' + Math.max(...top2) + ' / ' + Math.min(...top2));
});

test('an empty picture traces to nothing and bad input throws', () => {
  const blank = picture(40, 40, () => false);
  assert.equal(Trace.trace(blank, PLACE, {}).paths, 0);
  assert.throws(() => Trace.trace(null, PLACE, {}), /image data/);
});
