/* FontCraft — vector outline helpers (js/vector.js).
 *
 * The boolean work uses the Craft plugin's polygon clipper: PluginsCraft
 * include/craft-polyclip.js (polygon-clipping 0.15.7, MIT), the same file the
 * other heavy-vector Craft projects load. The copy lives in js/vendor/.
 *
 * Everything stays vector: curves are flattened to straight steps only for
 * the clipping sum and only inside a tolerance (0.15 font units by default,
 * about 1/6600 em on a 1000-unit em). The result is written back as plain
 * on-curve vector contours, outer shapes clockwise and holes counter-clockwise
 * as TrueType wants them.
 *
 * Browser: window.FontCraftVector.  Node: require('./js/vector.js').
 */
(function (root, factory) {
  let clip = null;
  if (typeof module !== 'undefined' && module.exports) {
    clip = require('./vendor/craft-polyclip.js');
  } else {
    clip = root.polygonClipping || null;
  }
  const api = factory(function () { return clip; });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftVector = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (getClip) {
  'use strict';

  const DEFAULT_TOLERANCE = 0.15;

  function clampInt(v, lo, hi) {
    const n = Math.round(Number(v) || 0);
    return Math.max(lo, Math.min(hi, n));
  }

  /* Split one quadratic (p0, c, p1) into straight steps [x, y] that stay
   * within tol of the curve. */
  function flattenQuad(p0x, p0y, cx, cy, p1x, p1y, tol, out, depth) {
    const d = depth || 0;
    const ex = p0x - 2 * cx + p1x;
    const ey = p0y - 2 * cy + p1y;
    const err = Math.hypot(ex, ey) / 4;
    if (err <= tol || d >= 10) {
      out.push([p1x, p1y]);
      return;
    }
    const a1x = (p0x + cx) / 2, a1y = (p0y + cy) / 2;
    const b1x = (cx + p1x) / 2, b1y = (cy + p1y) / 2;
    const mx = (a1x + b1x) / 2, my = (a1y + b1y) / 2;
    flattenQuad(p0x, p0y, a1x, a1y, mx, my, tol, out, d + 1);
    flattenQuad(mx, my, b1x, b1y, p1x, p1y, tol, out, d + 1);
  }

  /* A closed contour of nodes -> a closed ring of [x, y] points (the first
   * point is not repeated at the end). */
  function flattenContour(nodes, tolerance) {
    const tol = tolerance === undefined ? DEFAULT_TOLERANCE : tolerance;
    const n = Array.isArray(nodes) ? nodes.length : 0;
    if (n < 2) return [];
    const pts = nodes.map(function (p) { return [p.x, p.y]; });
    let startIdx = 0;
    while (startIdx < n && !nodes[startIdx].on) startIdx++;
    let start;
    if (startIdx < n) start = pts[startIdx];
    else {
      start = [(pts[n - 1][0] + pts[0][0]) / 2, (pts[n - 1][1] + pts[0][1]) / 2];
      startIdx = 0;
    }
    const out = [[start[0], start[1]]];
    let ctrl = null;
    let cur = start;
    for (let k = 1; k <= n; k++) {
      const i = (startIdx + k) % n;
      const p = pts[i];
      if (nodes[i].on) {
        if (ctrl) {
          flattenQuad(cur[0], cur[1], ctrl[0], ctrl[1], p[0], p[1], tol, out, 0);
          ctrl = null;
        } else {
          out.push([p[0], p[1]]);
        }
        cur = p;
      } else {
        if (ctrl) {
          const mx = (ctrl[0] + p[0]) / 2;
          const my = (ctrl[1] + p[1]) / 2;
          flattenQuad(cur[0], cur[1], ctrl[0], ctrl[1], mx, my, tol, out, 0);
          cur = [mx, my];
        }
        ctrl = p;
      }
    }
    if (ctrl) flattenQuad(cur[0], cur[1], ctrl[0], ctrl[1], start[0], start[1], tol, out, 0);
    // The last point equals the first (closed): drop it.
    if (out.length > 1) {
      const a = out[0];
      const b = out[out.length - 1];
      if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) out.pop();
    }
    // Drop exact repeats in a row.
    const clean = [];
    for (const p of out) {
      const q = clean[clean.length - 1];
      if (!q || Math.abs(q[0] - p[0]) > 1e-9 || Math.abs(q[1] - p[1]) > 1e-9) clean.push(p);
    }
    if (clean.length > 1) {
      const a = clean[0];
      const b = clean[clean.length - 1];
      if (Math.abs(a[0] - b[0]) < 1e-9 && Math.abs(a[1] - b[1]) < 1e-9) clean.pop();
    }
    return clean;
  }

  /* Shoelace area of a ring [[x,y], ...]. Negative = clockwise (y up). */
  function signedArea(points) {
    let sum = 0;
    const n = points.length;
    for (let i = 0; i < n; i++) {
      const a = points[i];
      const b = points[(i + 1) % n];
      sum += a[0] * b[1] - b[0] * a[1];
    }
    return sum / 2;
  }

  /* Ring [[x,y],...] -> contour nodes {x,y,on:true}; null when too small. */
  function ringToNodes(ring, clockwise) {
    const pts = [];
    for (const p of ring) {
      const x = clampInt(p[0], -32767, 32767);
      const y = clampInt(p[1], -32767, 32767);
      const q = pts[pts.length - 1];
      if (q && q.x === x && q.y === y) continue;
      pts.push({ x: x, y: y, on: true });
    }
    while (pts.length > 1) {
      const a = pts[0];
      const b = pts[pts.length - 1];
      if (a.x === b.x && a.y === b.y) pts.pop();
      else break;
    }
    if (pts.length < 3) return null;
    const area = signedArea(pts.map(function (p) { return [p.x, p.y]; }));
    if (clockwise ? area > 0 : area < 0) pts.reverse();
    return pts;
  }

  function clipApi() {
    const clip = getClip();
    if (!clip) throw new Error('The polygon clipper (craft-polyclip.js) is not loaded.');
    return clip;
  }

  function toleranceOf(options) {
    const opt = options && typeof options === 'object' ? options : {};
    return opt.tolerance === undefined ? DEFAULT_TOLERANCE : opt.tolerance;
  }

  /* A clipper result (multipolygon) -> contour nodes: each polygon's first
   * ring is an outer shape (clockwise), the rest are holes. */
  function resultToContours(result) {
    const out = [];
    for (const poly of result || []) {
      if (!Array.isArray(poly) || !poly.length) continue;
      for (let r = 0; r < poly.length; r++) {
        const nodes = ringToNodes(poly[r], r === 0);
        if (nodes) out.push(nodes);
      }
    }
    return out;
  }

  /* Merge all contours of a glyph into non-overlapping outlines with the
   * plugin's polygon clipper. Clockwise (negative area) contours are outer
   * shapes, counter-clockwise contours are holes, as TrueType fills them.
   * Returns [] when nothing is left. */
  function removeOverlap(contours, options) {
    const clip = clipApi();
    const tol = toleranceOf(options);
    const outers = [];
    const holes = [];
    for (const nodes of contours || []) {
      const ring = flattenContour(nodes, tol);
      if (ring.length < 3) continue;
      if (signedArea(ring) > 0) holes.push(ring);
      else outers.push(ring);
    }
    if (!outers.length) {
      while (holes.length) outers.push(holes.pop());
    }
    if (!outers.length) return [];
    const toMulti = function (rings) { return rings.map(function (r) { return [r]; }); };
    let result = clip.union(toMulti(outers));
    if (holes.length) {
      const holeMulti = clip.union(toMulti(holes));
      result = clip.difference(result, holeMulti);
    }
    return resultToContours(result);
  }

  /* Each contour as its own polygon (one ring), for the Pathfinder tools. */
  function shapesOf(contours, tol) {
    const shapes = [];
    for (const nodes of contours || []) {
      const ring = flattenContour(nodes, tol);
      if (ring.length >= 3) shapes.push([ring]);
    }
    return shapes;
  }

  /* Pathfinder Subtract (VectorCraft): cut the picked contour (`index`) out
   * of all the other contours. Returns null for a bad index. */
  function subtractShape(contours, index, options) {
    const clip = clipApi();
    const tol = toleranceOf(options);
    if (!Array.isArray(contours) || contours.length < 2) return null;
    if (!Number.isInteger(index) || index < 0 || index >= contours.length) return null;
    const others = contours.filter(function (_, i) { return i !== index; });
    const base = shapesOf(others, tol);
    const cutter = flattenContour(contours[index], tol);
    if (!base.length || cutter.length < 3) return [];
    const result = clip.difference(clip.union(base), [[cutter]]);
    return resultToContours(result);
  }

  /* Pathfinder Intersect: the area every contour covers. */
  function intersectShapes(contours, options) {
    const clip = clipApi();
    const shapes = shapesOf(contours, toleranceOf(options));
    if (!shapes.length) return [];
    let result = shapes[0];
    for (let i = 1; i < shapes.length; i++) result = clip.intersection(result, shapes[i]);
    return resultToContours(result);
  }

  /* Pathfinder Exclude: the areas covered by an odd number of contours. */
  function excludeShapes(contours, options) {
    const clip = clipApi();
    const shapes = shapesOf(contours, toleranceOf(options));
    if (!shapes.length) return [];
    let result = shapes[0];
    for (let i = 1; i < shapes.length; i++) result = clip.xor(result, shapes[i]);
    return resultToContours(result);
  }

  return {
    DEFAULT_TOLERANCE: DEFAULT_TOLERANCE,
    flattenContour: flattenContour,
    signedArea: signedArea,
    ringToNodes: ringToNodes,
    removeOverlap: removeOverlap,
    subtractShape: subtractShape,
    intersectShapes: intersectShapes,
    excludeShapes: excludeShapes
  };
});
