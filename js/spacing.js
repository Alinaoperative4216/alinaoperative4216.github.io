/* FontCraft — spacing and kerning math (js/spacing.js).
 *
 * Pure functions over the font object (js/model.js), used by the Spacing and
 * kerning dialog in js/app.js and by the TTF `kern` table:
 *
 * - kernFor(font, leftName, rightName) -> number (0 when no pair)
 * - setKern(font, leftName, rightName, value) -> number | null
 *     Adds or changes a pair; a value of 0 removes it. Values clamp to
 *     ±2000, at most 2048 pairs. Returns null when a glyph is missing or
 *     the pair table is full.
 * - layout(font, cps) -> { items, width }
 *     Places the glyphs of `cps` that this font has. Each item is
 *     { cp, name, x, advance, kern } where `x` is the pen position in font
 *     units and `kern` is the kerning between this glyph and the next one
 *     (0 after the last glyph). width = the pen position after the last
 *     glyph's advance.
 * - textCps(text) -> codepoints of a sample string.
 * - sideBearings(glyph) -> { lsb, rsb, width } | null (null with no outline)
 * - bearingPresets(unitsPerEm) -> [{ id, label, value }] tight / normal / loose
 *     (3%, 6% and 10% of the em, whole font units)
 * - applyBearings(font, left, right) -> { glyphs, left, right }
 *     Moves every glyph that has an outline so that its left side bearing is
 *     `left` and its right side bearing is `right` (units, 0 or more), and
 *     sets the advance to left + width + right. Plain glyphs (space, .notdef,
 *     anything without contours) are left alone.
 * - equalSpacing(font) -> { glyphs, value }
 *     One equal-spacing pass: sets left and right side bearings of every
 *     outlined glyph to one value = the average of all current side bearings.
 * - copySourceAdvances(font, source) -> { glyphs, changed }
 *     Sets the advance of each project glyph to the advance of the same
 *     codepoint in `source` (a parsed SfntFont or a like object with hasCp,
 *     gidForCp and advance).
 *
 * The auto-spacing functions change the font object in place; the page wraps
 * each call in one undo step. `applyBearings` and `equalSpacing` clamp
 * coordinates to ±16384 and advances to 0..16384 (the model limits).
 *
 * Browser: window.FontCraftSpacing. Node: require('./js/spacing.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftSpacing = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MAX_VALUE = 2000;
  const MAX_PAIRS = 2048;

  function clampValue(value) {
    const v = Math.round(Number(value) || 0);
    return Math.max(-MAX_VALUE, Math.min(MAX_VALUE, v));
  }

  function kernFor(font, leftName, rightName) {
    const list = font && Array.isArray(font.kerning) ? font.kerning : [];
    for (const pair of list) {
      if (pair.left === leftName && pair.right === rightName) return pair.value;
    }
    return 0;
  }

  function setKern(font, leftName, rightName, value) {
    if (!font || !font.glyphs || !font.glyphs[leftName] || !font.glyphs[rightName]) return null;
    if (!Array.isArray(font.kerning)) font.kerning = [];
    const v = clampValue(value);
    const index = font.kerning.findIndex(function (p) { return p.left === leftName && p.right === rightName; });
    if (v === 0) {
      if (index >= 0) font.kerning.splice(index, 1);
      return 0;
    }
    if (index >= 0) { font.kerning[index].value = v; return v; }
    if (font.kerning.length >= MAX_PAIRS) return null;
    font.kerning.push({ left: leftName, right: rightName, value: v });
    return v;
  }

  function textCps(text) {
    const out = [];
    for (const ch of String(text || '')) out.push(ch.codePointAt(0));
    return out;
  }

  function nameForCp(font, cp) {
    const glyphs = font && font.glyphs ? font.glyphs : {};
    for (const name of Object.keys(glyphs)) {
      const g = glyphs[name];
      if (g && g.cp === cp) return name;
    }
    return null;
  }

  function layout(font, cps) {
    const glyphs = font && font.glyphs ? font.glyphs : {};
    const list = [];
    for (const cp of cps || []) {
      const name = nameForCp(font, cp);
      if (!name) continue;
      list.push({ cp: cp, name: name, glyph: glyphs[name] });
    }
    const items = [];
    let x = 0;
    for (let i = 0; i < list.length; i++) {
      const it = list[i];
      const next = list[i + 1];
      const advance = Math.max(0, Math.round(Number(it.glyph.advance) || 0));
      const kern = next ? kernFor(font, it.name, next.name) : 0;
      items.push({ cp: it.cp, name: it.name, x: x, advance: advance, kern: kern });
      x += advance + kern;
    }
    const last = items[items.length - 1];
    return { items: items, width: last ? last.x + last.advance : 0 };
  }

  // ---- auto-spacing help ----

  const COORD_LIMIT = 16384;
  const ADVANCE_LIMIT = 16384;

  function outlineBounds(glyph) {
    if (!glyph || !Array.isArray(glyph.contours)) return null;
    let xMin = Infinity, xMax = -Infinity, count = 0;
    for (const nodes of glyph.contours) {
      if (!Array.isArray(nodes)) continue;
      for (const n of nodes) {
        if (!n || !Number.isFinite(n.x)) continue;
        xMin = Math.min(xMin, n.x);
        xMax = Math.max(xMax, n.x);
        count++;
      }
    }
    return count ? { xMin: xMin, xMax: xMax } : null;
  }

  function sideBearings(glyph) {
    const b = outlineBounds(glyph);
    if (!b) return null;
    const advance = Math.max(0, Math.round(Number(glyph.advance) || 0));
    return { lsb: b.xMin, rsb: advance - b.xMax, width: b.xMax - b.xMin };
  }

  function outlinedGlyphs(font) {
    const glyphs = font && font.glyphs ? Object.values(font.glyphs) : [];
    return glyphs.filter(function (g) {
      return g && g.cp !== null && g.cp !== undefined && Array.isArray(g.contours) && g.contours.length > 0;
    });
  }

  function bearingPresets(unitsPerEm) {
    const upm = Number(unitsPerEm) > 0 ? Number(unitsPerEm) : 1000;
    return [
      { id: 'tight', label: 'Tight', value: Math.max(1, Math.round(upm * 0.03)) },
      { id: 'normal', label: 'Normal', value: Math.max(1, Math.round(upm * 0.06)) },
      { id: 'loose', label: 'Loose', value: Math.max(1, Math.round(upm * 0.10)) }
    ];
  }

  function setGlyphBearings(glyph, left, right) {
    const b = outlineBounds(glyph);
    if (!b) return false;
    const L = Math.max(0, Math.min(COORD_LIMIT, Math.round(left)));
    const R = Math.max(0, Math.min(COORD_LIMIT, Math.round(right)));
    const dx = L - b.xMin;
    if (dx) {
      for (const nodes of glyph.contours) {
        for (const n of nodes) n.x = Math.max(-COORD_LIMIT, Math.min(COORD_LIMIT, Math.round(n.x + dx)));
      }
    }
    const width = Math.max(0, Math.round(b.xMax - b.xMin));
    glyph.advance = Math.max(0, Math.min(ADVANCE_LIMIT, L + width + R));
    return true;
  }

  function applyBearings(font, left, right) {
    const L = Math.max(0, Math.min(COORD_LIMIT, Math.round(Number(left) || 0)));
    const R = Math.max(0, Math.min(COORD_LIMIT, Math.round(Number(right) || 0)));
    const glyphs = outlinedGlyphs(font);
    let n = 0;
    for (const g of glyphs) if (setGlyphBearings(g, L, R)) n++;
    return { glyphs: n, left: L, right: R };
  }

  function equalSpacing(font) {
    const glyphs = outlinedGlyphs(font);
    if (!glyphs.length) return { glyphs: 0, value: 0 };
    let sum = 0;
    let count = 0;
    for (const g of glyphs) {
      const b = sideBearings(g);
      sum += b.lsb + b.rsb;
      count += 2;
    }
    const value = Math.max(0, Math.round(sum / count));
    for (const g of glyphs) setGlyphBearings(g, value, value);
    return { glyphs: glyphs.length, value: value };
  }

  function copySourceAdvances(font, source) {
    if (!font || !font.glyphs || !source) return { glyphs: 0, changed: 0 };
    let seen = 0;
    let changed = 0;
    for (const g of Object.values(font.glyphs)) {
      if (!g || g.cp === null || g.cp === undefined) continue;
      const has = typeof source.hasCp === 'function' ? source.hasCp(g.cp) : false;
      if (!has) continue;
      const gid = source.gidForCp(g.cp);
      if (!gid) continue;
      seen++;
      const adv = Math.round(Number(source.advance(gid)));
      if (!Number.isFinite(adv) || adv < 0) continue;
      const value = Math.min(ADVANCE_LIMIT, adv);
      if (g.advance !== value) { g.advance = value; changed++; }
    }
    return { glyphs: seen, changed: changed };
  }

  return {
    MAX_VALUE: MAX_VALUE,
    MAX_PAIRS: MAX_PAIRS,
    kernFor: kernFor,
    setKern: setKern,
    textCps: textCps,
    layout: layout,
    sideBearings: sideBearings,
    bearingPresets: bearingPresets,
    applyBearings: applyBearings,
    equalSpacing: equalSpacing,
    copySourceAdvances: copySourceAdvances
  };
});
