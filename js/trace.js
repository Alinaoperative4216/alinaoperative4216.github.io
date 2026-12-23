/* FontCraft — picture tracing (js/trace.js).
 *
 * Turns a picture into vector outlines, in the way VectorCraft's Image Trace
 * works (storytold/vectorcraft, crates/trace): a preset, a threshold, Paths
 * (fidelity), Corners, Noise (small areas left out) and Snap Curves To Lines.
 * A font glyph is one colour, black ink on clear paper, so FontCraft uses the
 * Black and White presets: the dark areas become filled shapes and the light
 * areas they enclose become holes (outer outlines clockwise, holes
 * counter-clockwise, as TrueType wants them).
 *
 * Browser: window.FontCraftTrace.  Node: require('./js/trace.js').
 */
(function (root, factory) {
  let curve = null;
  if (typeof module === 'object' && module.exports) curve = require('./curve.js');
  else curve = root.FontCraftCurve;
  const api = factory(curve);
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.FontCraftTrace = api;
})(typeof self !== 'undefined' ? self : this, function (Curve) {
  'use strict';

  /* The Black and White presets of VectorCraft's Image Trace panel, with the
   * same values (crates/trace/src/params.rs, preset()). Every one of them
   * leaves out white, which is always so for a glyph. */
  const PRESETS = [
    { id: 'default', name: 'Default', threshold: 128, paths: 50, corners: 75, noise: 25, snap: false },
    { id: 'black-and-white-logo', name: 'Black and White Logo', threshold: 128, paths: 50, corners: 75, noise: 5, snap: true },
    { id: 'sketched-art', name: 'Sketched Art', threshold: 150, paths: 50, corners: 50, noise: 20, snap: false },
    { id: 'silhouettes', name: 'Silhouettes', threshold: 200, paths: 50, corners: 50, noise: 90, snap: false },
    { id: 'line-art', name: 'Line Art', threshold: 128, paths: 50, corners: 75, noise: 20, snap: false },
    { id: 'technical-drawing', name: 'Technical Drawing', threshold: 128, paths: 50, corners: 100, noise: 1, snap: true }
  ];

  const DEFAULTS = { threshold: 128, paths: 50, corners: 75, noise: 25, snap: false };

  function clamp(v, lo, hi, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, n));
  }

  function settings(options) {
    const o = options && typeof options === 'object' ? options : {};
    return {
      threshold: Math.round(clamp(o.threshold, 0, 255, DEFAULTS.threshold)),
      paths: clamp(o.paths, 0, 100, DEFAULTS.paths),
      corners: clamp(o.corners, 0, 100, DEFAULTS.corners),
      noise: Math.round(clamp(o.noise, 0, 100, DEFAULTS.noise)),
      snap: !!o.snap
    };
  }

  function presetSettings(id) {
    const p = PRESETS.find(function (x) { return x.id === id; }) || PRESETS[0];
    return { threshold: p.threshold, paths: p.paths, corners: p.corners, noise: p.noise, snap: p.snap };
  }

  /* Ink mask: a pixel is ink when it is not transparent and its luminance
   * (0–255) is below the threshold. */
  function buildMask(imageData, threshold, out) {
    const W = imageData.width;
    const H = imageData.height;
    const data = imageData.data;
    const mask = out || new Uint8Array(W * H);
    for (let i = 0, p = 0; i < W * H; i++, p += 4) {
      const a = data[p + 3];
      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      mask[i] = a > 127 && lum < threshold ? 1 : 0;
    }
    return mask;
  }

  /* Noise: ink areas smaller than `noise` pixels become paper, and enclosed
   * paper areas smaller than `noise` pixels (tiny specks in the ink) become
   * ink, as VectorCraft's Nozzle/Noise setting does. */
  function denoise(mask, W, H, noise) {
    const min = Math.max(1, Math.round(noise));
    const seen = new Uint8Array(W * H);
    const stack = new Int32Array(W * H);
    const comp = new Int32Array(W * H);
    const fill = function (value) {
      for (let pass = 0; pass < 2; pass++) {
        seen.fill(0);
        const target = pass === 0 ? 1 : 0;
        for (let start = 0; start < W * H; start++) {
          if (seen[start] || mask[start] !== target) continue;
          let top = 0;
          let size = 0;
          let touchesBorder = false;
          stack[top++] = start;
          seen[start] = 1;
          while (top > 0) {
            const idx = stack[--top];
            comp[size++] = idx;
            const x = idx % W;
            const y = (idx - x) / W;
            if (x === 0 || y === 0 || x === W - 1 || y === H - 1) touchesBorder = true;
            if (x > 0) { const n = idx - 1; if (!seen[n] && mask[n] === target) { seen[n] = 1; stack[top++] = n; } }
            if (x < W - 1) { const n = idx + 1; if (!seen[n] && mask[n] === target) { seen[n] = 1; stack[top++] = n; } }
            if (y > 0) { const n = idx - W; if (!seen[n] && mask[n] === target) { seen[n] = 1; stack[top++] = n; } }
            if (y < H - 1) { const n = idx + W; if (!seen[n] && mask[n] === target) { seen[n] = 1; stack[top++] = n; } }
          }
          if (size < min && (pass === 0 || !touchesBorder)) {
            const next = pass === 0 ? 0 : 1;
            for (let k = 0; k < size; k++) mask[comp[k]] = next;
          }
        }
      }
    };
    if (min > 1) fill(0);
    return mask;
  }

  /* Boundary loops of the ink: every edge between an ink pixel and a paper
   * pixel, walked with the ink on the right. In the image's coordinates an
   * outer loop runs one way and a hole the other; after the y flip into font
   * units, outer loops come out clockwise and holes counter-clockwise. */
  function edgeLoops(mask, W, H) {
    const stride = W + 1;
    const from = [];
    const to = [];
    const dirs = [];
    const out = new Map();
    const addEdge = function (x0, y0, x1, y1, d) {
      const a = y0 * stride + x0;
      const b = y1 * stride + x1;
      const idx = from.length;
      from.push(a);
      to.push(b);
      dirs.push(d);
      let list = out.get(a);
      if (!list) { list = []; out.set(a, list); }
      list.push(idx);
    };
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        if (!mask[y * W + x]) continue;
        if (y === 0 || !mask[(y - 1) * W + x]) addEdge(x, y, x + 1, y, 0); // top: east
        if (x === W - 1 || !mask[y * W + x + 1]) addEdge(x + 1, y, x + 1, y + 1, 1); // right: south
        if (y === H - 1 || !mask[(y + 1) * W + x]) addEdge(x + 1, y + 1, x, y + 1, 2); // bottom: west
        if (x === 0 || !mask[y * W + x - 1]) addEdge(x, y + 1, x, y, 3); // left: north
      }
    }
    const used = new Uint8Array(from.length);
    const loops = [];
    for (let e = 0; e < from.length; e++) {
      if (used[e]) continue;
      const start = from[e];
      const pts = [];
      let cur = e;
      let guard = 0;
      while (guard++ <= from.length) {
        used[cur] = 1;
        const a = from[cur];
        pts.push([a % stride, Math.floor(a / stride)]);
        const end = to[cur];
        if (end === start) break;
        const candidates = out.get(end) || [];
        let pick = -1;
        const order = [(dirs[cur] + 1) % 4, dirs[cur], (dirs[cur] + 3) % 4, (dirs[cur] + 2) % 4];
        for (let o = 0; o < order.length && pick < 0; o++) {
          for (let k = 0; k < candidates.length; k++) {
            const c = candidates[k];
            if (!used[c] && dirs[c] === order[o]) { pick = c; break; }
          }
        }
        if (pick < 0) break;
        cur = pick;
      }
      if (pts.length >= 3) loops.push(pts);
    }
    return loops;
  }

  /* Snap nearly level or upright straight sides exactly level or upright and
   * replace nearly straight curves with straight lines (2.5 degrees, 0.5
   * pixel, as VectorCraft's Snap Curves To Lines does). */
  function snapContour(nodes, pxPerUnit) {
    const segs = Curve.segments(Curve.normalize(nodes));
    if (!segs.length) return Curve.normalize(nodes);
    const tol = 0.5 * pxPerUnit;
    const res = [];
    res.push({ x: segs[0].x0, y: segs[0].y0, on: true });
    for (const s of segs) {
      if (s.type === 'quad') {
        const mx = (s.x0 + s.x1) / 2;
        const my = (s.y0 + s.y1) / 2;
        const dev = Math.hypot(s.cx - mx, s.cy - my) / 2;
        if (dev > tol) res.push({ x: s.cx, y: s.cy, on: false });
      }
      res.push({ x: s.x1, y: s.y1, on: true });
    }
    // res ends on the first point again: drop the repeat.
    if (res.length > 1) {
      const a = res[0];
      const b = res[res.length - 1];
      if (a.x === b.x && a.y === b.y) res.pop();
    }
    const tan = Math.tan((2.5 * Math.PI) / 180);
    for (let i = 0; i < res.length; i++) {
      const a = res[i];
      const j = (i + 1) % res.length;
      const b = res[j];
      if (!a.on || !b.on) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      if (Math.abs(dy) <= Math.abs(dx) * tan) {
        const y = Math.round((a.y + b.y) / 2);
        a.y = y;
        b.y = y;
      } else if (Math.abs(dx) <= Math.abs(dy) * tan) {
        const x = Math.round((a.x + b.x) / 2);
        a.x = x;
        b.x = x;
      }
    }
    return Curve.normalize(res);
  }

  function cleanContour(nodes) {
    const out = [];
    for (const n of nodes) {
      const c = {
        x: Math.max(-16384, Math.min(16384, Math.round(n.x))),
        y: Math.max(-16384, Math.min(16384, Math.round(n.y))),
        on: n.on !== false
      };
      const last = out[out.length - 1];
      if (last && last.x === c.x && last.y === c.y) continue;
      out.push(c);
    }
    while (out.length > 1) {
      const a = out[0];
      const b = out[out.length - 1];
      if (a.x === b.x && a.y === b.y) out.pop();
      else break;
    }
    if (out.length < 3) return null;
    return Curve.normalize(out);
  }

  /* Trace a picture. `imageData` is { width, height, data } (RGBA bytes);
   * `placement` is the rectangle in font units the picture maps onto
   * { x, y, width, height } with x, y the lower-left corner. Returns
   * { contours, paths, anchors }. */
  function trace(imageData, placement, options) {
    if (!imageData || !imageData.width || !imageData.height || !imageData.data) {
      throw new Error('trace needs image data');
    }
    const W = imageData.width;
    const H = imageData.height;
    const place = placement && typeof placement === 'object' ? placement : { x: 0, y: 0, width: W, height: H };
    const s = settings(options);
    const mask = buildMask(imageData, s.threshold);
    denoise(mask, W, H, s.noise);
    const loops = edgeLoops(mask, W, H);

    // Paths (fidelity): the curve fits the pixels within 0.75 px at 100,
    // 1.10 px at 50 and 1.75 px at 0. VectorCraft fits a smoothed boundary
    // (0.08 / 0.33 / 0.78 px); FontCraft fits the pixel edge directly, where
    // the steps of a diagonal alone reach 0.5 px from their line.
    const p = s.paths / 100;
    const tol = 0.75 + 1.0 * Math.pow(1 - p, 1.5);
    const cornerDeg = 90 - 55 * (s.corners / 100);
    const pxPerUnit = ((W / Math.max(1, place.width)) + (H / Math.max(1, place.height))) / 2;
    const toFont = function (x, y) {
      return [
        place.x + (x / W) * place.width,
        place.y + ((H - y) / H) * place.height
      ];
    };

    const contours = [];
    for (const loop of loops) {
      const ring = loop.map(function (pt) { return [pt[0], pt[1]]; });
      const reduced = ring.length > 4 ? Curve.simplifyRing(ring, tol) : ring;
      if (reduced.length < 3) continue;
      const mapped = reduced.map(function (pt) { return toFont(pt[0], pt[1]); });
      let nodes = Curve.fitPolygon(mapped, { cornerDeg: cornerDeg });
      if (s.snap) nodes = snapContour(nodes, pxPerUnit);
      const clean = cleanContour(nodes);
      if (clean) contours.push(clean);
    }
    let anchors = 0;
    for (const c of contours) anchors += c.length;
    return { contours: contours, paths: contours.length, anchors: anchors };
  }

  return {
    PRESETS: PRESETS,
    DEFAULTS: DEFAULTS,
    settings: settings,
    presetSettings: presetSettings,
    buildMask: buildMask,
    denoise: denoise,
    edgeLoops: edgeLoops,
    trace: trace
  };
});
