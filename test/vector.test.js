const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Vector = require('../js/vector.js');

function bounds(contours) {
  let b = null;
  for (const c of contours) {
    for (const p of c) {
      if (!b) b = { xMin: p.x, xMax: p.x, yMin: p.y, yMax: p.y };
      b.xMin = Math.min(b.xMin, p.x); b.xMax = Math.max(b.xMax, p.x);
      b.yMin = Math.min(b.yMin, p.y); b.yMax = Math.max(b.yMax, p.y);
    }
  }
  return b;
}

function totalArea(contours) {
  let a = 0;
  for (const c of contours) a += Vector.signedArea(c.map((p) => [p.x, p.y]));
  return a;
}

test('the plugin polygon clipper is vendored and loads in Node', () => {
  const clip = require('../js/vendor/craft-polyclip.js');
  assert.equal(typeof clip.union, 'function');
  assert.equal(typeof clip.difference, 'function');
  assert.equal(typeof clip.intersection, 'function');
});

test('flattenContour keeps straight edges exact and stays within the curve tolerance', () => {
  const rect = Model.rectangleContour(0, 0, 400, 600);
  const flat = Vector.flattenContour(rect, 0.15);
  assert.deepEqual(flat, [[0, 0], [0, 600], [400, 600], [400, 0]]);

  const ellipse = Model.ellipseContour(300, 350, 250, 350);
  const pts = Vector.flattenContour(ellipse, 0.15);
  assert.ok(pts.length > 16, 'a curve becomes a finer polygon');
  // every point lies on or inside the ellipse box, and the widest points are kept close
  const b = { xMin: Infinity, xMax: -Infinity, yMin: Infinity, yMax: -Infinity };
  for (const p of pts) {
    b.xMin = Math.min(b.xMin, p[0]); b.xMax = Math.max(b.xMax, p[0]);
    b.yMin = Math.min(b.yMin, p[1]); b.yMax = Math.max(b.yMax, p[1]);
  }
  assert.ok(b.xMax - b.xMin > 496 && b.xMax - b.xMin <= 500, 'width close to 500: ' + (b.xMax - b.xMin));
  assert.ok(b.yMax - b.yMin > 696 && b.yMax - b.yMin <= 700, 'height close to 700: ' + (b.yMax - b.yMin));
});

test('removeOverlap unions two overlapping outer contours into one clockwise outline', () => {
  const a = Model.rectangleContour(0, 0, 200, 200);
  const b = Model.rectangleContour(100, 100, 300, 300);
  const out = Vector.removeOverlap([a, b]);
  assert.equal(out.length, 1, 'one merged outline');
  assert.ok(out[0].every((n) => n.on === true));
  // union area = 40000 + 40000 - 10000 = 70000; shoelace is negative for clockwise
  assert.equal(Math.round(Math.abs(totalArea(out))), 70000);
  assert.ok(totalArea(out) < 0, 'outer contour is clockwise');
  assert.deepEqual(bounds(out), { xMin: 0, xMax: 300, yMin: 0, yMax: 300 });
});

test('removeOverlap keeps a hole: outer clockwise plus inner counter-clockwise', () => {
  const outer = Model.rectangleContour(0, 0, 400, 400);
  const hole = Model.rectangleContour(100, 100, 300, 300).reverse();
  assert.ok(Vector.signedArea(hole.map((p) => [p.x, p.y])) > 0, 'hole is counter-clockwise');
  const out = Vector.removeOverlap([outer, hole]);
  assert.equal(out.length, 2, 'outer plus hole');
  const areas = out.map((c) => Vector.signedArea(c.map((p) => [p.x, p.y])));
  assert.equal(areas.filter((a) => a < 0).length, 1, 'one clockwise outer');
  assert.equal(areas.filter((a) => a > 0).length, 1, 'one counter-clockwise hole');
  assert.equal(Math.round(totalArea(out)), -(160000 - 40000));
});

test('removeOverlap cleans a self-overlapping glyph and keeps curves vector', () => {
  // An ellipse with a square crossing it: two overlapping shapes.
  const ring = Model.ellipseContour(300, 300, 200, 200);
  const bar = Model.rectangleContour(250, 100, 600, 500);
  const out = Vector.removeOverlap([ring, bar]);
  assert.equal(out.length, 1);
  assert.ok(out[0].every((n) => n.on === true), 'result is a vector outline of on-curve nodes');
  assert.ok(out[0].length > 12, 'curve flattened to enough points: ' + out[0].length);
  const b = bounds(out);
  assert.ok(b.xMax >= 598 && b.xMax <= 600 && b.xMin >= 99 && b.xMin <= 101);
  assert.equal(Vector.removeOverlap([]).length, 0);
  assert.equal(Vector.removeOverlap([Model.rectangleContour(0, 0, 10, 10)]).length, 1, 'a single shape stays one shape');
});

test('removeOverlap does not lose a whole glyph to rounding and gives whole coordinates', () => {
  const out = Vector.removeOverlap([Model.rectangleContour(0, 0, 8, 8), Model.rectangleContour(2, 2, 10, 10)]);
  assert.equal(out.length, 1);
  for (const n of out[0]) {
    assert.ok(Number.isInteger(n.x) && Number.isInteger(n.y));
  }
  assert.equal(Math.round(Math.abs(totalArea(out))), 64 + 64 - 36);
});
