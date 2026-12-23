const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Curve = require('../js/curve.js');
const Clean = require('../js/clean.js');

function on(x, y) { return { x: x, y: y, on: true }; }
function off(x, y) { return { x: x, y: y, on: false }; }

function rectNodes(x0, y0, x1, y1) {
  return [on(x0, y0), on(x0, y1), on(x1, y1), on(x1, y0)];
}

/* Turn a contour around the way an outline in the wrong direction does. */
function reversed(nodes) {
  return nodes.slice().reverse();
}

/* How far the flattened outlines of two contours differ, in font units. */
function ringDistance(a, b) {
  const ra = Curve.flattenRing(a, 0.05);
  const rb = Curve.flattenRing(b, 0.05);
  let worst = 0;
  for (const p of ra) {
    let best = Infinity;
    for (let i = 0; i < rb.length; i++) {
      const q = rb[i];
      const r = rb[(i + 1) % rb.length];
      const dx = r[0] - q[0];
      const dy = r[1] - q[1];
      const len = dx * dx + dy * dy;
      const t = len ? Math.max(0, Math.min(1, ((p[0] - q[0]) * dx + (p[1] - q[1]) * dy) / len)) : 0;
      best = Math.min(best, Math.hypot(p[0] - (q[0] + dx * t), p[1] - (q[1] + dy * t)));
    }
    worst = Math.max(worst, best);
  }
  return worst;
}

/* ---- direction ---- */

test('signedArea and directionOf tell clockwise from counter-clockwise', function () {
  const cw = rectNodes(0, 0, 100, 100);
  assert.ok(Clean.signedArea(Curve.flattenRing(cw)) < 0);
  assert.equal(Clean.directionOf(cw), 'cw');
  assert.equal(Clean.directionOf(reversed(cw)), 'ccw');
  assert.equal(Clean.directionOf([on(5, 5), on(5, 5)]), 'none');
});

test('correctDirection turns an outer outline clockwise and keeps a correct one', function () {
  const wrong = reversed(rectNodes(0, 0, 100, 100));
  const before = JSON.parse(JSON.stringify(wrong));
  const fixed = Clean.correctDirection([wrong]);
  assert.equal(fixed.changed, 1);
  assert.equal(Clean.directionOf(fixed.contours[0]), 'cw');
  assert.deepEqual(wrong, before); // the input is not changed

  const right = rectNodes(10, 20, 300, 400);
  const same = Clean.correctDirection([right]);
  assert.equal(same.changed, 0);
  assert.deepEqual(same.contours[0], right);
});

test('correctDirection makes a hole counter-clockwise inside a clockwise outer outline', function () {
  const outer = rectNodes(0, 0, 1000, 1000);
  const holeWrong = rectNodes(200, 200, 800, 800); // clockwise, must be a hole
  const r1 = Clean.correctDirection([outer, holeWrong]);
  assert.equal(r1.changed, 1);
  assert.equal(Clean.directionOf(r1.contours[0]), 'cw');
  assert.equal(Clean.directionOf(r1.contours[1]), 'ccw');
  assert.deepEqual(r1.contours[0], outer);

  const holeRight = reversed(holeWrong);
  const outerWrong = reversed(outer);
  const r2 = Clean.correctDirection([outerWrong, holeRight]);
  assert.equal(r2.changed, 1);
  assert.equal(Clean.directionOf(r2.contours[0]), 'cw');
  assert.equal(Clean.directionOf(r2.contours[1]), 'ccw');
});

test('correctDirection follows three levels: outer, hole, island', function () {
  const outer = rectNodes(0, 0, 1000, 1000);
  const hole = reversed(rectNodes(100, 100, 900, 900));
  const islandWrong = reversed(rectNodes(300, 300, 700, 700));
  const res = Clean.correctDirection([outer, hole, islandWrong]);
  assert.equal(res.changed, 1);
  assert.deepEqual(res.contours.map(Clean.directionOf), ['cw', 'ccw', 'cw']);
});

/* ---- add extrema ---- */

test('addExtrema puts a point at the top of an arch and keeps the shape', function () {
  const arch = [on(-100, 0), off(0, 200), on(100, 0)];
  const res = Clean.addExtrema(arch);
  assert.equal(res.added, 1);
  assert.equal(res.nodes.length, 5);
  const apex = res.nodes.filter(function (n) { return n.on; }).map(function (n) { return n.x + ',' + n.y; });
  assert.ok(apex.includes('0,100'));
  assert.equal(Clean.directionOf(res.nodes), 'cw');
  assert.ok(ringDistance(arch, res.nodes) < 1.5);
  // A point on the split curve: the original at t = 0.25 is (-50, 75).
  const sorted = res.nodes.slice().sort(function (a, b) { return a.x - b.x; });
  assert.deepEqual(sorted[1], off(-50, 100));
  assert.deepEqual(sorted[2], on(0, 100));
});

test('addExtrema leaves a curve alone when it has no interior extreme', function () {
  const ramp = [on(0, 0), off(50, 100), on(100, 200)];
  const res = Clean.addExtrema(ramp);
  assert.equal(res.added, 0);
  assert.deepEqual(res.nodes, ramp);
});

test('addExtrema expands implied on-curve points when it splits', function () {
  const nodes = [on(0, 0), off(100, 400), off(300, 200), on(400, 0)];
  const res = Clean.addExtrema(nodes);
  assert.equal(res.added, 1);
  assert.equal(res.nodes.length, 7);
  const ons = res.nodes.filter(function (n) { return n.on; }).map(function (n) { return n.x + ',' + n.y; });
  assert.ok(ons.includes('160,320'));
  assert.ok(ons.includes('200,300')); // the implied midpoint, now a real point
  assert.equal(Clean.directionOf(res.nodes), 'cw');
  assert.ok(ringDistance(nodes, res.nodes) < 1.5);
});

test('addExtrema handles both a left and a right bulge on one curve', function () {
  // A tall arch with a slanted control point: the turn on the y axis is at
  // t = 0.5 and lands at (50, 100); the x axis has no turn inside the curve.
  const slanted = [on(-100, 0), off(100, 200), on(100, 0)];
  const res = Clean.addExtrema(slanted);
  assert.equal(res.added, 1);
  assert.ok(res.nodes.some(function (n) { return n.on && n.x === 50 && n.y === 100; }));
  assert.ok(ringDistance(slanted, res.nodes) < 2);
});

/* ---- cleanup ---- */

test('cleanup joins on-curve points that sit on the same spot', function () {
  const nodes = [on(0, 0), on(0, 0), on(100, 0), on(100, 100), on(0, 100)];
  const res = Clean.cleanup([nodes]);
  assert.equal(res.removed, 1);
  assert.equal(res.contours.length, 1);
  assert.equal(res.contours[0].length, 4);
  assert.equal(Clean.directionOf(res.contours[0]), 'ccw'); // the same winding as before
});

test('cleanup turns a straight quadratic into a line and keeps a real curve', function () {
  const straight = [on(0, 0), off(50, 0), on(100, 0), on(100, 100), on(0, 100)];
  const r1 = Clean.cleanup([straight]);
  assert.equal(r1.removed, 1);
  assert.equal(r1.contours[0].length, 4);
  assert.ok(r1.contours[0].every(function (n) { return n.on; }));

  const curved = [on(0, 0), off(50, 60), on(100, 0), on(100, -100), on(0, -100)];
  const r2 = Clean.cleanup([curved]);
  assert.equal(r2.removed, 0);
  assert.equal(r2.contours[0].filter(function (n) { return !n.on; }).length, 1);
});

test('cleanup drops an outline that has no shape and keeps the real one', function () {
  const res = Clean.cleanup([[on(5, 5), on(5, 5), on(5, 5)], rectNodes(0, 0, 100, 100)]);
  assert.equal(res.contours.length, 1);
  assert.equal(res.removed, 3);
  const slash = Clean.cleanup([[on(0, 0), on(200, 200)]]);
  assert.equal(slash.contours.length, 0);
  assert.equal(slash.removed, 2);
});

/* ---- validate and fix ---- */

test('validateGlyph finds nothing wrong with an empty glyph or a clean rectangle', function () {
  assert.deepEqual(Clean.validateGlyph({ name: 'space', cp: 32, advance: 300, contours: [] }), []);
  assert.deepEqual(Clean.validateGlyph({ name: 'A', cp: 65, advance: 600, contours: [rectNodes(50, 0, 550, 700)] }), []);
});

test('validateGlyph reports a wrong direction and fixGlyph repairs it', function () {
  const glyph = { name: 'A', cp: 65, advance: 600, contours: [reversed(rectNodes(50, 0, 550, 700))] };
  assert.deepEqual(Clean.validateGlyph(glyph), ['direction']);
  const fix = Clean.fixGlyph(glyph);
  assert.deepEqual(fix.fixed, ['direction']);
  assert.equal(fix.changed, 1);
  assert.deepEqual(Clean.validateGlyph({ contours: fix.contours }), []);
});

test('validateGlyph reports a missing extreme and fixGlyph adds the point', function () {
  const glyph = { name: 'A', cp: 65, advance: 600, contours: [[on(-100, 0), off(0, 200), on(100, 0)]] };
  assert.deepEqual(Clean.validateGlyph(glyph), ['extremes']);
  const fix = Clean.fixGlyph(glyph);
  assert.deepEqual(fix.fixed, ['extremes']);
  assert.equal(fix.added, 1);
  assert.deepEqual(Clean.validateGlyph({ contours: fix.contours }), []);
});

test('validateGlyph reports zero-length pieces and fixGlyph cleans them', function () {
  // Clockwise, with the first point twice.
  const dup = [on(0, 0), on(0, 0), on(0, 100), on(100, 100), on(100, 0)];
  assert.deepEqual(Clean.validateGlyph({ contours: [dup] }), ['zero']);
  const fix = Clean.fixGlyph({ contours: [dup] });
  assert.deepEqual(fix.fixed, ['zero']);
  assert.equal(fix.removed, 1);
  assert.deepEqual(Clean.validateGlyph({ contours: fix.contours }), []);

  const line = [on(0, 0), on(100, 100)];
  assert.ok(Clean.validateGlyph({ contours: [line] }).includes('zero'));
  const fix2 = Clean.fixGlyph({ contours: [line] });
  assert.equal(fix2.contours.length, 0);
  assert.deepEqual(Clean.validateGlyph({ contours: fix2.contours }), []);
});

test('validateGlyph reports crossing outlines, which fixGlyph leaves for a hand fix', function () {
  const bowtie = [on(0, 0), on(100, 100), on(100, 0), on(0, 100)];
  const probs = Clean.validateGlyph({ contours: [bowtie] });
  assert.ok(probs.includes('intersect'));
  const fix = Clean.fixGlyph({ contours: [bowtie] }, ['intersect']);
  assert.deepEqual(fix.fixed, []);
  assert.ok(Clean.validateGlyph({ contours: fix.contours }).includes('intersect'));

  // A hole that touches the outer outline at a corner also crosses.
  const outer = rectNodes(0, 0, 1000, 1000);
  const touching = reversed(rectNodes(0, 0, 400, 400));
  assert.ok(Clean.validateGlyph({ contours: [outer, touching] }).includes('intersect'));
  // A hole well inside does not cross.
  const inside = reversed(rectNodes(100, 100, 400, 400));
  assert.deepEqual(Clean.validateGlyph({ contours: [outer, inside] }), []);
});

test('fixGlyph repairs direction, extrema and zero-length pieces in one pass', function () {
  const glyph = {
    name: 'A', cp: 65, advance: 600,
    contours: [
      [on(0, 0), on(0, 0), on(500, 500), on(0, 500)], // counter-clockwise, first point twice
      [on(-300, 100), off(-200, 300), on(-100, 100)] // clockwise arch, missing its top point
    ]
  };
  const probs = Clean.validateGlyph(glyph);
  assert.deepEqual(probs, ['direction', 'extremes', 'zero']);
  const fix = Clean.fixGlyph(glyph, probs);
  assert.deepEqual(fix.fixed, ['zero', 'direction', 'extremes']);
  assert.equal(fix.removed, 1);
  assert.equal(fix.changed, 1); // the triangle; the arch already runs clockwise
  assert.equal(fix.added, 1);
  assert.deepEqual(Clean.validateGlyph({ contours: fix.contours }), []);
});

test('validateFont lists the glyphs with problems in code point order and Fix all clears them', function () {
  const font = Model.createFont();
  font.glyphs.A.contours = [reversed(rectNodes(50, 0, 550, 700))];
  font.glyphs.B.contours = [[on(50, 0), off(300, 700), on(550, 0)]];
  font.glyphs.zero.contours = [rectNodes(50, 0, 550, 700)];
  const res = Clean.validateFont(font);
  assert.equal(res.total, Object.keys(font.glyphs).length);
  assert.deepEqual(res.problems.map(function (p) { return p.name; }), ['A', 'B']);
  assert.deepEqual(res.problems[0], { name: 'A', cp: 65, problems: ['direction'] });
  assert.deepEqual(res.problems[1], { name: 'B', cp: 66, problems: ['extremes'] });

  for (const item of res.problems) {
    const glyph = font.glyphs[item.name];
    const fix = Clean.fixGlyph(glyph, item.problems);
    glyph.contours = fix.contours;
  }
  assert.deepEqual(Clean.validateFont(font).problems, []);
});

test('validateFont skips source glyphs that are not in the project', function () {
  const font = Model.createFont();
  font.source = { key: 'abc', file: 'Riviera.ttf', format: 'truetype', glyphs: 3320 };
  font.glyphs.A.contours = [rectNodes(50, 0, 550, 700)];
  const res = Clean.validateFont(font);
  assert.equal(res.total, Object.keys(font.glyphs).length);
  assert.deepEqual(res.problems, []);
});

/* ---- transform ---- */

test('matrix scales, moves and keeps the origin point in place', function () {
  const scale = Clean.applyMatrix([[on(100, 50)]], Clean.matrix({ scaleX: 2, scaleY: 3 }));
  assert.deepEqual(scale.contours[0][0], on(200, 150));
  assert.equal(scale.overflow, false);
  assert.equal(scale.mirrored, false);

  const moved = Clean.applyMatrix([[on(100, 50)]], Clean.matrix({ moveX: 25, moveY: -75 }));
  assert.deepEqual(moved.contours[0][0], on(125, -25));

  const around = Clean.applyMatrix([[on(100, 50), on(50, 50)]], Clean.matrix({ scaleX: 2, originX: 50, originY: 50 }));
  assert.deepEqual(around.contours[0][0], on(150, 50));
  assert.deepEqual(around.contours[0][1], on(50, 50));
});

test('matrix rotates counter-clockwise and skews along X in whole units', function () {
  const rot = Clean.applyMatrix([[on(100, 0), on(0, 50)]], Clean.matrix({ rotate: 90 }));
  assert.deepEqual(rot.contours[0][0], on(0, 100));
  assert.deepEqual(rot.contours[0][1], on(-50, 0));

  const skew = Clean.applyMatrix([[on(0, 100), on(100, 0)]], Clean.matrix({ skewX: 45 }));
  assert.deepEqual(skew.contours[0][0], on(100, 100));
  assert.deepEqual(skew.contours[0][1], on(100, 0));

  const odd = Clean.applyMatrix([[on(100, 0)]], Clean.matrix({ rotate: 30 }));
  assert.ok(Number.isInteger(odd.contours[0][0].x));
  assert.ok(Number.isInteger(odd.contours[0][0].y));
});

test('applyMatrix reverses outlines on a mirror so outer outlines stay clockwise', function () {
  const cw = [rectNodes(0, 0, 100, 100)];
  const res = Clean.applyMatrix(cw, Clean.matrix({ scaleX: -1 }));
  assert.equal(res.mirrored, true);
  assert.equal(Clean.directionOf(res.contours[0]), 'cw');
  const xs = res.contours[0].map(function (n) { return n.x; });
  assert.equal(Math.min.apply(null, xs), -100);
  assert.equal(Math.max.apply(null, xs), 0);
});

test('applyMatrix reports when a point lands outside the coordinate limit', function () {
  const res = Clean.applyMatrix([[on(16000, 0)]], Clean.matrix({ scaleX: 2 }));
  assert.equal(res.overflow, true);
  assert.equal(res.contours[0][0].x, 32000);
  const ok = Clean.applyMatrix([[on(16000, 0)]], Clean.matrix({ scaleX: 1 }));
  assert.equal(ok.overflow, false);
});
