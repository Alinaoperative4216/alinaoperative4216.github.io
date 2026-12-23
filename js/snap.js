/* FontCraft — snapping for point drags and Pen placement (js/snap.js).
 *
 * Shift's "Snap to metrics and points" (github.com/shift-editor/shift):
 * a point you drag with Select or place with the Pen snaps to the
 * baseline, x-height, cap height, ascender and descender, and lines up
 * with other on-curve points on screen. The app draws a guide for each
 * snap. Hold Ctrl (or Cmd) to suspend snapping for one move, or Alt to
 * turn it off for the whole drag.
 *
 * This file holds the rules only: no DOM, no canvas.
 * Browser: window.FontCraftSnap.  Node: require('./js/snap.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftSnap = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const SNAP_PX = 6; // snap radius on screen, CSS pixels

  /* The horizontal metric lines of a font, top to bottom. */
  function metricLines(font) {
    const f = font || {};
    return [
      { name: 'Ascender', value: Number.isFinite(f.ascender) ? f.ascender : 800 },
      { name: 'Cap height', value: Number.isFinite(f.capHeight) ? f.capHeight : 700 },
      { name: 'x-height', value: Number.isFinite(f.xHeight) ? f.xHeight : 500 },
      { name: 'Baseline', value: 0 },
      { name: 'Descender', value: Number.isFinite(f.descender) ? f.descender : -200 }
    ];
  }

  /* Screen pixels to font units at a canvas scale (pixels per unit). */
  function pxToUnits(px, scale) {
    const s = Number.isFinite(scale) && scale > 0 ? scale : 1;
    return px / s;
  }

  /* The name of the metric line at y, or null. A point that rests exactly
   * on a metric line gets a soft halo in the canvas. */
  function metricAt(y, metrics) {
    const list = Array.isArray(metrics) ? metrics : [];
    for (let i = 0; i < list.length; i++) {
      if (list[i].value === y) return list[i].name;
    }
    return null;
  }

  /* Snap a point (x, y) in font units.
   *
   * opts = { metrics: [{ name, value }], points: [{ x, y }], threshold }
   *   metrics   horizontal lines to snap y to
   *   points    the other on-curve points of the glyph
   *   threshold snap radius in font units (default SNAP_PX)
   *
   * y snaps to a metric line or to the y of an on-curve point; x snaps to
   * the x of an on-curve point. A metric line wins a tie with a point.
   * Returns { x, y, guideX, guideY }. A guide is null, or
   * { value, name } where name is the metric name, or null for a point. */
  function snapPoint(x, y, opts) {
    const o = opts || {};
    const threshold = Number.isFinite(o.threshold) && o.threshold >= 0 ? o.threshold : SNAP_PX;
    const metrics = Array.isArray(o.metrics) ? o.metrics : [];
    const points = Array.isArray(o.points) ? o.points : [];

    let outX = x;
    let outY = y;
    let guideX = null;
    let guideY = null;

    // y: the nearest metric line; metrics win ties.
    let bestMetric = Infinity;
    for (let i = 0; i < metrics.length; i++) {
      const m = metrics[i];
      if (!m || !Number.isFinite(m.value)) continue;
      const d = Math.abs(y - m.value);
      if (d <= threshold && d <= bestMetric) {
        bestMetric = d;
        outY = m.value;
        guideY = { value: m.value, name: m.name || null };
      }
    }
    // y: another on-curve point's height, when it is closer than a metric.
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p || !Number.isFinite(p.y)) continue;
      const d = Math.abs(y - p.y);
      if (d <= threshold && d < bestMetric - 1e-9) {
        bestMetric = d;
        outY = p.y;
        guideY = { value: p.y, name: null };
      }
    }
    // x: another on-curve point's x.
    let bestX = Infinity;
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      if (!p || !Number.isFinite(p.x)) continue;
      const d = Math.abs(x - p.x);
      if (d <= threshold && d < bestX - 1e-9) {
        bestX = d;
        outX = p.x;
        guideX = { value: p.x, name: null };
      }
    }
    return { x: outX, y: outY, guideX: guideX, guideY: guideY };
  }

  return {
    SNAP_PX: SNAP_PX,
    metricLines: metricLines,
    pxToUnits: pxToUnits,
    metricAt: metricAt,
    snapPoint: snapPoint
  };
});
