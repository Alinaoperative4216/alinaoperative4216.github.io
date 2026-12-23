/* FontCraft — outline checks and fixes (js/clean.js).
 *
 * The Element tools of FontForge (github.com/fontforge/fontforge), for
 * FontCraft's TrueType outlines:
 *   - Correct Direction: outer outlines run clockwise, holes run
 *     counter-clockwise (FontForge puts outer paths clockwise too);
 *   - Add Extrema: add a point where a curve reaches its highest, lowest,
 *     leftmost or rightmost place;
 *   - Cleanup Glyph: drop zero-length pieces and control points of curves
 *     that are really straight lines;
 *   - Transform: scale, rotate, skew and move outlines (a mirror keeps the
 *     winding by reversing each outline);
 *   - Validate: the rules a TrueType font must pass, checked glyph by glyph.
 *
 * FontForge keeps fractional coordinates and has "Round to Int" for that.
 * FontCraft stores whole font units only, so that command is always done
 * here and Transform rounds its results.
 *
 * Written from the font format rules; no FontForge code is copied.
 * Browser: window.FontCraftClean.  Node: require('./js/clean.js').
 */
(function (root, factory) {
  let curve = null;
  if (typeof module !== 'undefined' && module.exports) {
    curve = require('./curve.js');
  } else {
    curve = root.FontCraftCurve || null;
  }
  const api = factory(function () { return curve; });
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftClean = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (getCurve) {
  'use strict';

  const COORD_LIMIT = 16384; // the model's coordinate limit, font units
  const FLAT_TOL = 0.25;     // curve flattening for area and crossing tests
  const EXTREMA_MIN = 0.5;   // an extremum must stick out this far to get a point
  const EXTREMA_SKIP = 0.01; // ignore extrema this close to a curve end
  const STRAIGHT_TOL = 0.5;  // a control point this close to the chord is a line
  const EPS = 1e-9;

  /* Problem codes in the order the Validate dialog shows them. */
  const PROBLEM_ORDER = ['direction', 'extremes', 'intersect', 'zero'];
  const PROBLEM_LABEL = {
    direction: 'Outlines in the wrong direction',
    extremes: 'Missing points at curve extremes',
    intersect: 'Crossing outlines (fix by hand)',
    zero: 'Zero-length pieces'
  };
  /* The problems fixGlyph can repair. */
  const FIXABLE = ['zero', 'direction', 'extremes'];

  function num(v, fallback) {
    const n = Number(v);
    return Number.isFinite(n) ? n : fallback;
  }

  function copyNode(n) {
    return { x: n.x, y: n.y, on: n.on !== false };
  }

  function copyContour(c) {
    return (c || []).map(copyNode);
  }

  /* ---- area, direction and nesting ---- */

  /* Shoelace area of a ring [[x, y], ...]. Negative = clockwise (y up). */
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

  /* 'cw', 'ccw' or 'none' for a small or empty outline. */
  function directionOf(contour) {
    const pts = getCurve().flattenRing(contour, FLAT_TOL);
    if (pts.length < 3) return 'none';
    const area = signedArea(pts);
    if (Math.abs(area) < 0.05) return 'none';
    return area < 0 ? 'cw' : 'ccw';
  }

  function inRing(px, py, pts) {
    let inside = false;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const xi = pts[i][0], yi = pts[i][1];
      const xj = pts[j][0], yj = pts[j][1];
      if (((yi > py) !== (yj > py)) && (px < (xj - xi) * (py - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  /* Up to five points of the ring, used to ask "is this outline inside that
   * one?". Points on a crossing outline are not reliable; the crossing is
   * reported by its own problem. */
  function probesOf(pts) {
    const out = [];
    const step = Math.max(1, Math.floor(pts.length / 5));
    for (let i = 0; i < pts.length && out.length < 5; i += step) out.push(pts[i]);
    return out;
  }

  /* Nesting depth of each outline: how many other outlines hold it. */
  function depthsOf(rings) {
    return rings.map(function (pts, i) {
      if (pts.length < 3) return 0;
      const probes = probesOf(pts);
      let depth = 0;
      for (let j = 0; j < rings.length; j++) {
        if (i === j || rings[j].length < 3) continue;
        let inside = 0;
        for (const p of probes) if (inRing(p[0], p[1], rings[j])) inside++;
        if (inside * 2 > probes.length) depth++;
      }
      return depth;
    });
  }

  /* FontForge Correct Direction: the outermost outlines run clockwise, the
   * outlines inside them counter-clockwise, the next ones clockwise again.
   * Returns new contours and how many were reversed. */
  function correctDirection(contours) {
    const list = contours || [];
    const rings = list.map(function (c) { return getCurve().flattenRing(c, FLAT_TOL); });
    const depths = depthsOf(rings);
    const out = [];
    let changed = 0;
    for (let i = 0; i < list.length; i++) {
      const nodes = copyContour(list[i]);
      const pts = rings[i];
      if (pts.length >= 3) {
        const area = signedArea(pts);
        if (Math.abs(area) >= 0.05) {
          const isCw = area < 0;
          const wantCw = depths[i] % 2 === 0;
          if (isCw !== wantCw) {
            nodes.reverse();
            changed++;
          }
        }
      }
      out.push(nodes);
    }
    return { contours: out, changed: changed };
  }

  /* ---- curve extremes ---- */

  function quadAt(p0, p1, p2, t) {
    const u = 1 - t;
    return u * u * p0 + 2 * u * t * p1 + t * t * p2;
  }

  /* Parameters t in (0, 1) where the quadratic (a, c, b) turns around on the
   * x axis or the y axis, and where the curve sticks out past both ends by at
   * least EXTREMA_MIN. Sorted, no near duplicates. */
  function extremumParams(a, c, b) {
    const found = [];
    for (const axis of ['x', 'y']) {
      const p0 = a[axis], p1 = c[axis], p2 = b[axis];
      const den = p0 - 2 * p1 + p2;
      if (Math.abs(den) < EPS) continue;
      const t = (p0 - p1) / den;
      if (!(t > EXTREMA_SKIP && t < 1 - EXTREMA_SKIP)) continue;
      const v = quadAt(p0, p1, p2, t);
      const hi = Math.max(p0, p2), lo = Math.min(p0, p2);
      // A point is needed when the curve sticks out past both ends by at
      // least one whole unit after rounding.
      if (v > hi + EXTREMA_MIN - EPS || v < lo - EXTREMA_MIN + EPS) found.push(t);
    }
    found.sort(function (m, n) { return m - n; });
    const uniq = [];
    for (const t of found) {
      if (!uniq.length || t - uniq[uniq.length - 1] > 1e-4) uniq.push(t);
    }
    return uniq;
  }

  /* TrueType quads along a contour: [{ a, c, b }] with c null for a line. */
  function quadsOf(nml) {
    const segs = getCurve().segments(nml);
    const out = [];
    for (const seg of segs) {
      out.push({
        a: { x: seg.x0, y: seg.y0 },
        c: seg.type === 'quad' ? { x: seg.cx, y: seg.cy } : null,
        b: { x: seg.x1, y: seg.y1 }
      });
    }
    return out;
  }

  /* Add a point at every curve extreme of one contour. The shape stays the
   * same (de Casteljau split of the quadratic); the points are whole units.
   * A contour with nothing to add comes back unchanged. */
  function addExtrema(contour) {
    const C = getCurve();
    const nml = C.normalize(contour);
    const n = nml.length;
    if (n < 3) return { nodes: copyContour(contour), added: 0 };
    const out = [{ x: nml[0].x, y: nml[0].y, on: true }];
    let added = 0;
    for (let i = 0; i < n; i++) {
      const a = nml[i];
      if (!a.on) continue;
      const next = (i + 1) % n;
      const b = nml[next];
      if (b.on) {
        if (next === 0) continue; // the closing line ends at the first point
        out.push({ x: b.x, y: b.y, on: true });
        continue;
      }
      const toIdx = (i + 2) % n;
      const c = nml[toIdx];
      const ts = extremumParams(a, b, c);
      if (!ts.length) {
        out.push({ x: b.x, y: b.y, on: false });
        if (toIdx !== 0) out.push({ x: c.x, y: c.y, on: true });
        continue;
      }
      let p0 = { x: a.x, y: a.y };
      let p1 = { x: b.x, y: b.y };
      const p2 = { x: c.x, y: c.y };
      let prev = 0;
      for (const tAbs of ts) {
        const t = (tAbs - prev) / (1 - prev);
        const q0 = { x: p0.x + (p1.x - p0.x) * t, y: p0.y + (p1.y - p0.y) * t };
        const q1 = { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };
        const m = { x: q0.x + (q1.x - q0.x) * t, y: q0.y + (q1.y - q0.y) * t };
        out.push({ x: Math.round(q0.x), y: Math.round(q0.y), on: false });
        out.push({ x: Math.round(m.x), y: Math.round(m.y), on: true });
        added++;
        p0 = m;
        p1 = q1;
        prev = tAbs;
      }
      out.push({ x: Math.round(p1.x), y: Math.round(p1.y), on: false });
      if (toIdx !== 0) out.push({ x: Math.round(p2.x), y: Math.round(p2.y), on: true });
    }
    if (!added) return { nodes: copyContour(contour), added: 0 };
    return { nodes: out, added: added };
  }

  /* Add extrema to every contour. Returns new contours and the point count. */
  function addExtremaTo(contours) {
    let added = 0;
    const out = (contours || []).map(function (c) {
      const r = addExtrema(c);
      added += r.added;
      return r.nodes;
    });
    return { contours: out, added: added };
  }

  /* Does any curve lack a point at its extreme? */
  function hasExtrema(contours) {
    for (const contour of contours || []) {
      const nml = getCurve().normalize(contour);
      for (const seg of quadsOf(nml)) {
        if (seg.c && extremumParams(seg.a, seg.c, seg.b).length) return true;
      }
    }
    return false;
  }

  /* ---- cleanup ---- */

  /* Is the control point c on the closed chord a-b (near enough)? */
  function onChord(c, a, b, tol) {
    const dx = b.x - a.x, dy = b.y - a.y;
    const len2 = dx * dx + dy * dy;
    if (len2 < 1) return false;
    const t = ((c.x - a.x) * dx + (c.y - a.y) * dy) / len2;
    if (t < -0.02 || t > 1.02) return false;
    const px = a.x + dx * t, py = a.y + dy * t;
    return Math.hypot(c.x - px, c.y - py) <= tol;
  }

  /* A normalized contour without on-curve points that sit on the same spot
   * (the zero-length pieces cleanup removes). */
  function withoutRepeats(contour) {
    const C = getCurve();
    let nodes = C.normalize(contour).map(copyNode);
    let changed = true;
    while (changed && nodes.length) {
      changed = false;
      for (let i = 0; i < nodes.length && nodes.length > 1; i++) {
        const a = nodes[i];
        const b = nodes[(i + 1) % nodes.length];
        if (a.on && b.on && a.x === b.x && a.y === b.y) {
          nodes.splice(i, 1);
          changed = true;
          break;
        }
      }
    }
    return nodes;
  }

  /* FontForge Cleanup Glyph: join on-curve points that sit on the same spot,
   * turn a quadratic whose control point lies on the chord into a straight
   * line, and drop outlines that are only a line back and forth. */
  function cleanup(contours) {
    const C = getCurve();
    let removed = 0;
    const out = [];
    for (const contour of contours || []) {
      const nml = C.normalize(contour).map(copyNode);
      let nodes = withoutRepeats(contour);
      removed += nml.length - nodes.length;
      let changed = true;
      while (changed && nodes.length >= 3) {
        changed = false;
        for (let i = 0; i < nodes.length; i++) {
          const a = nodes[i];
          const c = nodes[(i + 1) % nodes.length];
          const b = nodes[(i + 2) % nodes.length];
          if (a.on && !c.on && b.on && onChord(c, a, b, STRAIGHT_TOL)) {
            nodes.splice(i + 1, 1);
            removed++;
            changed = true;
            break;
          }
        }
      }
      const pts = C.flattenRing(nodes, FLAT_TOL);
      if (nodes.length < 2 || pts.length < 3) {
        removed += nodes.length;
        continue;
      }
      out.push(nodes);
    }
    return { contours: out, removed: removed };
  }

  /* Any zero-length piece or outline with no area? */
  function hasZero(contours) {
    const C = getCurve();
    for (const contour of contours || []) {
      const nml = C.normalize(contour);
      if (nml.length < 2) return true;
      for (let i = 0; i < nml.length; i++) {
        const a = nml[i];
        const b = nml[(i + 1) % nml.length];
        if (a.on && b.on && a.x === b.x && a.y === b.y) return true;
      }
      const pts = C.flattenRing(nml, FLAT_TOL);
      if (pts.length < 3) return true;
    }
    return false;
  }

  /* ---- crossing outlines ---- */

  function cross(ax, ay, bx, by, cx, cy) {
    return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  }

  function onSeg(ax, ay, bx, by, px, py) {
    return px >= Math.min(ax, bx) - EPS && px <= Math.max(ax, bx) + EPS &&
      py >= Math.min(ay, by) - EPS && py <= Math.max(ay, by) + EPS;
  }

  /* Do the closed segments p-q and r-s cross or touch? */
  function segCross(p, q, r, s) {
    const d1 = cross(r[0], r[1], s[0], s[1], p[0], p[1]);
    const d2 = cross(r[0], r[1], s[0], s[1], q[0], q[1]);
    const d3 = cross(p[0], p[1], q[0], q[1], r[0], r[1]);
    const d4 = cross(p[0], p[1], q[0], q[1], s[0], s[1]);
    if (((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS)) &&
        ((d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS))) return true;
    if (Math.abs(d1) <= EPS && onSeg(r[0], r[1], s[0], s[1], p[0], p[1])) return true;
    if (Math.abs(d2) <= EPS && onSeg(r[0], r[1], s[0], s[1], q[0], q[1])) return true;
    if (Math.abs(d3) <= EPS && onSeg(p[0], p[1], q[0], q[1], r[0], r[1])) return true;
    if (Math.abs(d4) <= EPS && onSeg(p[0], p[1], q[0], q[1], s[0], s[1])) return true;
    return false;
  }

  function ringCrossesItself(pts) {
    const n = pts.length;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[(i + 1) % n];
      const pMinX = Math.min(p[0], q[0]), pMaxX = Math.max(p[0], q[0]);
      const pMinY = Math.min(p[1], q[1]), pMaxY = Math.max(p[1], q[1]);
      for (let j = i + 2; j < n; j++) {
        if (i === 0 && j === n - 1) continue; // neighbours through the closure
        const r = pts[j], s = pts[(j + 1) % n];
        if (pMaxX < Math.min(r[0], s[0]) - EPS || pMinX > Math.max(r[0], s[0]) + EPS) continue;
        if (pMaxY < Math.min(r[1], s[1]) - EPS || pMinY > Math.max(r[1], s[1]) + EPS) continue;
        if (segCross(p, q, r, s)) return true;
      }
    }
    return false;
  }

  function ringsCross(a, b) {
    for (let i = 0; i < a.length; i++) {
      const p = a[i], q = a[(i + 1) % a.length];
      const pMinX = Math.min(p[0], q[0]), pMaxX = Math.max(p[0], q[0]);
      const pMinY = Math.min(p[1], q[1]), pMaxY = Math.max(p[1], q[1]);
      for (let j = 0; j < b.length; j++) {
        const r = b[j], s = b[(j + 1) % b.length];
        if (pMaxX < Math.min(r[0], s[0]) - EPS || pMinX > Math.max(r[0], s[0]) + EPS) continue;
        if (pMaxY < Math.min(r[1], s[1]) - EPS || pMinY > Math.max(r[1], s[1]) + EPS) continue;
        if (segCross(p, q, r, s)) return true;
      }
    }
    return false;
  }

  function hasIntersections(contours) {
    // Zero-length repeats are the "zero" problem; they must not look like a
    // crossing where the repeated point touches its neighbour.
    const rings = (contours || [])
      .map(function (c) { return getCurve().flattenRing(withoutRepeats(c), FLAT_TOL); })
      .filter(function (r) { return r.length >= 3; });
    for (let i = 0; i < rings.length; i++) {
      if (ringCrossesItself(rings[i])) return true;
      for (let j = i + 1; j < rings.length; j++) {
        if (ringsCross(rings[i], rings[j])) return true;
      }
    }
    return false;
  }

  /* ---- validate and fix ---- */

  /* FontForge Validate for one glyph: a list of problem codes in display
   * order. An empty glyph (the space, for example) has no problems. */
  function validateGlyph(glyph) {
    const contours = glyph && Array.isArray(glyph.contours) ? glyph.contours : [];
    const out = [];
    if (!contours.length) return out;
    if (correctDirection(contours).changed > 0) out.push('direction');
    if (hasExtrema(contours)) out.push('extremes');
    if (hasIntersections(contours)) out.push('intersect');
    if (hasZero(contours)) out.push('zero');
    return out;
  }

  /* Validate every glyph of the project. Returns the glyph count and the
   * glyphs with problems, in code point order (notdef first). */
  function validateFont(font) {
    const glyphs = font && font.glyphs && typeof font.glyphs === 'object' ? font.glyphs : {};
    const list = Object.keys(glyphs).map(function (k) { return glyphs[k]; }).filter(Boolean);
    list.sort(function (a, b) {
      const ac = a.cp === null || a.cp === undefined ? -1 : a.cp;
      const bc = b.cp === null || b.cp === undefined ? -1 : b.cp;
      if (ac !== bc) return ac - bc;
      const an = String(a.name), bn = String(b.name);
      return an < bn ? -1 : an > bn ? 1 : 0;
    });
    const problems = [];
    for (const glyph of list) {
      const codes = validateGlyph(glyph);
      if (codes.length) {
        problems.push({ name: glyph.name, cp: glyph.cp === undefined ? null : glyph.cp, problems: codes });
      }
    }
    return { total: list.length, problems: problems };
  }

  /* Fix the fixable problems (zero-length pieces, direction, extrema) in
   * that order and say what was done. Crossing outlines are left for a hand
   * fix (Remove overlap or Simplify outline). */
  function fixGlyph(glyph, problems) {
    let contours = (glyph && Array.isArray(glyph.contours) ? glyph.contours : []).map(copyContour);
    const list = Array.isArray(problems) ? problems : validateGlyph(glyph);
    const fixed = [];
    let removed = 0, changed = 0, added = 0;
    if (list.indexOf('zero') >= 0) {
      const r = cleanup(contours);
      contours = r.contours;
      removed += r.removed;
      fixed.push('zero');
    }
    if (list.indexOf('direction') >= 0) {
      const r = correctDirection(contours);
      contours = r.contours;
      changed += r.changed;
      fixed.push('direction');
    }
    if (list.indexOf('extremes') >= 0) {
      // Fresh points may join spots left by rounded extrema: clean once more.
      const r = addExtremaTo(contours);
      contours = r.contours;
      added += r.added;
      const again = cleanup(contours);
      contours = again.contours;
      removed += again.removed;
      fixed.push('extremes');
    }
    return { contours: contours, fixed: fixed, removed: removed, changed: changed, added: added };
  }

  /* ---- transform (FontForge Element > Transform) ---- */

  /* Build the affine matrix { a, b, c, d, e, f } for
   *   x' = a*x + c*y + e,  y' = b*x + d*y + f
   * Scale (scaleX, scaleY) first, then skew X (skewX degrees), then rotate
   * (rotate degrees, positive = counter-clockwise with y up), then move
   * (moveX, moveY units). The origin point (originX, originY) stays put. */
  function matrix(opts) {
    const o = opts && typeof opts === 'object' ? opts : {};
    const sx = num(o.scaleX, 1);
    const sy = num(o.scaleY, 1);
    const rot = num(o.rotate, 0) * Math.PI / 180;
    const skew = num(o.skewX, 0) * Math.PI / 180;
    const ox = num(o.originX, 0);
    const oy = num(o.originY, 0);
    const mx = num(o.moveX, 0);
    const my = num(o.moveY, 0);
    const cos = Math.cos(rot), sin = Math.sin(rot);
    const tan = Math.tan(skew);
    const a = cos * sx;
    const b = sin * sx;
    const c = (cos * tan - sin) * sy;
    const d = (sin * tan + cos) * sy;
    const e = ox - a * ox - c * oy + mx;
    const f = oy - b * ox - d * oy + my;
    return { a: a, b: b, c: c, d: d, e: e, f: f };
  }

  /* Map every node through the matrix and round to whole font units. A
   * mirror (negative determinant) reverses each outline so outer outlines
   * keep their clockwise winding, as FontForge does. Reports when a point
   * lands outside the coordinate limit. */
  function applyMatrix(contours, m, limit) {
    const lim = Number.isFinite(limit) ? limit : COORD_LIMIT;
    const flip = m.a * m.d - m.b * m.c < 0;
    let overflow = false;
    const out = (contours || []).map(function (nodes) {
      const mapped = (nodes || []).map(function (n) {
        const x = Math.round(m.a * n.x + m.c * n.y + m.e);
        const y = Math.round(m.b * n.x + m.d * n.y + m.f);
        if (Math.abs(x) > lim || Math.abs(y) > lim) overflow = true;
        return { x: x, y: y, on: n.on !== false };
      });
      if (flip) mapped.reverse();
      return mapped;
    });
    return { contours: out, overflow: overflow, mirrored: flip };
  }

  return {
    COORD_LIMIT: COORD_LIMIT,
    PROBLEM_ORDER: PROBLEM_ORDER,
    PROBLEM_LABEL: PROBLEM_LABEL,
    FIXABLE: FIXABLE,
    signedArea: signedArea,
    directionOf: directionOf,
    correctDirection: correctDirection,
    addExtrema: addExtrema,
    addExtremaTo: addExtremaTo,
    cleanup: cleanup,
    matrix: matrix,
    applyMatrix: applyMatrix,
    validateGlyph: validateGlyph,
    validateFont: validateFont,
    fixGlyph: fixGlyph
  };
});
