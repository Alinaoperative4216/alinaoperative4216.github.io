const test = require('node:test');
const assert = require('node:assert/strict');
const Snap = require('../js/snap.js');

const METRICS = [
  { name: 'Ascender', value: 800 },
  { name: 'Cap height', value: 700 },
  { name: 'x-height', value: 500 },
  { name: 'Baseline', value: 0 },
  { name: 'Descender', value: -200 }
];

test('snap: a point near a metric line moves onto it and names the line', () => {
  const res = Snap.snapPoint(100, 4, { metrics: METRICS, points: [], threshold: 8 });
  assert.equal(res.y, 0);
  assert.deepEqual(res.guideY, { value: 0, name: 'Baseline' });
  assert.equal(res.x, 100);
  assert.equal(res.guideX, null);

  const top = Snap.snapPoint(100, 696, { metrics: METRICS, points: [], threshold: 8 });
  assert.equal(top.y, 700);
  assert.deepEqual(top.guideY, { value: 700, name: 'Cap height' });
});

test('snap: a point farther than the threshold does not move', () => {
  const res = Snap.snapPoint(100, 20, { metrics: METRICS, points: [{ x: 300, y: 300 }], threshold: 8 });
  assert.equal(res.x, 100);
  assert.equal(res.y, 20);
  assert.equal(res.guideX, null);
  assert.equal(res.guideY, null);
});

test('snap: lines up with the x and y of other on-curve points', () => {
  const res = Snap.snapPoint(297, 403, { metrics: METRICS, points: [{ x: 300, y: 400 }], threshold: 8 });
  assert.equal(res.x, 300);
  assert.equal(res.y, 400);
  assert.deepEqual(res.guideX, { value: 300, name: null });
  assert.deepEqual(res.guideY, { value: 400, name: null });
});

test('snap: a metric line wins a tie with a point', () => {
  // y = 3 is 3 units from the baseline and 3 units from the point at y = 6.
  const res = Snap.snapPoint(50, 3, { metrics: METRICS, points: [{ x: 0, y: 6 }], threshold: 8 });
  assert.equal(res.y, 0);
  assert.equal(res.guideY.name, 'Baseline');
  // A closer point still wins over a metric line.
  const near = Snap.snapPoint(50, 5, { metrics: METRICS, points: [{ x: 0, y: 6 }], threshold: 8 });
  assert.equal(near.y, 6);
  assert.deepEqual(near.guideY, { value: 6, name: null });
});

test('snap: the x only snaps to points, not to metric values', () => {
  const res = Snap.snapPoint(700, 250, { metrics: METRICS, points: [], threshold: 8 });
  assert.equal(res.x, 700);
  assert.equal(res.guideX, null);
});

test('snap: metricAt finds a point resting on a metric line', () => {
  assert.equal(Snap.metricAt(0, METRICS), 'Baseline');
  assert.equal(Snap.metricAt(-200, METRICS), 'Descender');
  assert.equal(Snap.metricAt(123, METRICS), null);
});

test('snap: metricLines gives the five font lines and pxToUnits scales', () => {
  const lines = Snap.metricLines({ ascender: 900, capHeight: 750, xHeight: 520, descender: -220 });
  assert.deepEqual(lines.map(function (m) { return m.name; }), ['Ascender', 'Cap height', 'x-height', 'Baseline', 'Descender']);
  assert.deepEqual(lines.map(function (m) { return m.value; }), [900, 750, 520, 0, -220]);
  assert.equal(Snap.metricLines(null).length, 5);
  assert.ok(Math.abs(Snap.pxToUnits(6, 0.02) - 300) < 1e-9);
  assert.equal(Snap.pxToUnits(6, 0), 6);
  assert.equal(Snap.SNAP_PX, 6);
});
