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

  return {
    MAX_VALUE: MAX_VALUE,
    MAX_PAIRS: MAX_PAIRS,
    kernFor: kernFor,
    setKern: setKern,
    textCps: textCps,
    layout: layout
  };
});
