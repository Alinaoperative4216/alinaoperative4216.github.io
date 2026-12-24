/* FontCraft — automatic font categories (js/classify.js).
 *
 * Font Manager (github.com/FontManager/font-manager) sorts fonts into
 * categories from their properties: Weight, Width, Slant and Spacing (its
 * Categories list). FontCraft has one project font, so it classifies that
 * font: Weight and Slant come from the style name, Spacing and Width from
 * the advances of the outlined characters. Nothing here changes the font.
 *
 * Browser: window.FontCraftClassify.  Node: require('./js/classify.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftClassify = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* Weight classes, as in OpenType (OS/2 usWeightClass 100..900). */
  const WEIGHT_NAMES = {
    100: 'Thin', 200: 'Extra Light', 300: 'Light', 400: 'Regular', 500: 'Medium',
    600: 'Semi Bold', 700: 'Bold', 800: 'Extra Bold', 900: 'Black'
  };
  const WEIGHT_VALUES = [100, 200, 300, 400, 500, 600, 700, 800, 900];

  /* Width limits: the mean advance of the outlined letters as a share of the
   * em. Below CONDENSED the font is Condensed, above EXPANDED it is Expanded. */
  const CONDENSED = 0.48;
  const EXPANDED = 0.78;

  /* Weight from the style name: words first (Extra Light, Semi Bold, Bold,
   * Black…), then a numeric class such as 700. Regular when nothing matches. */
  function weightOf(style) {
    const s = String(style == null ? '' : style).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
    const words = s.split(' ').filter(Boolean);
    let value = 400;
    let fromWord = false;
    if (/extra\s*light|ultra\s*light/.test(s)) { value = 200; fromWord = true; }
    else if (/semi\s*bold|demi\s*bold/.test(s)) { value = 600; fromWord = true; }
    else if (/extra\s*bold|ultra\s*bold/.test(s)) { value = 800; fromWord = true; }
    else if (/\bthin\b|\bhairline\b/.test(s)) { value = 100; fromWord = true; }
    else if (/\blight\b/.test(s)) { value = 300; fromWord = true; }
    else if (/\bmedium\b/.test(s)) { value = 500; fromWord = true; }
    else if (/\bbold\b/.test(s)) { value = 700; fromWord = true; }
    else if (/\bblack\b|\bheavy\b/.test(s)) { value = 900; fromWord = true; }
    if (!fromWord) {
      for (let i = 0; i < words.length; i++) {
        const m = /^(?:w|weight)?([1-9])00$/.exec(words[i]);
        if (m) { value = Number(m[1]) * 100; break; }
      }
    }
    return { name: WEIGHT_NAMES[value] || 'Regular', value: WEIGHT_VALUES.indexOf(value) >= 0 ? value : 400 };
  }

  /* Slant from the style name: Italic, Oblique or Upright. */
  function slantOf(style) {
    const s = String(style == null ? '' : style).toLowerCase();
    if (/italic/.test(s)) return 'Italic';
    if (/oblique/.test(s)) return 'Oblique';
    return 'Upright';
  }

  /* Advance facts of the outlined characters: code points 33 and up that have
   * at least one outline and an advance above 0. Space, .notdef and empty
   * glyphs are left out. */
  function advanceStats(font) {
    const upm = font && Number.isFinite(font.unitsPerEm) && font.unitsPerEm > 0 ? font.unitsPerEm : 1000;
    const glyphs = font && font.glyphs ? Object.keys(font.glyphs).map(function (k) { return font.glyphs[k]; }) : [];
    let count = 0;
    let sum = 0;
    let min = Infinity;
    let max = 0;
    glyphs.forEach(function (g) {
      if (!g || !Number.isInteger(g.cp) || g.cp < 33) return;
      if (!Array.isArray(g.contours) || !g.contours.length) return;
      if (!Number.isFinite(g.advance) || g.advance <= 0) return;
      count++;
      sum += g.advance;
      if (g.advance < min) min = g.advance;
      if (g.advance > max) max = g.advance;
    });
    if (!count) return { count: 0, avgAdvance: 0, minAdvance: 0, maxAdvance: 0, ratio: 0 };
    const avg = sum / count;
    return {
      count: count,
      avgAdvance: Math.round(avg),
      minAdvance: min,
      maxAdvance: max,
      ratio: Math.round((avg / upm) * 1000) / 1000
    };
  }

  function statsOr(font, stats) {
    return stats && typeof stats.count === 'number' ? stats : advanceStats(font);
  }

  /* Spacing: Monospace when two or more outlined characters share one advance
   * (within 1 unit), Proportional when their advances differ, Unknown when
   * fewer than two characters have an outline. */
  function spacingOf(font, stats) {
    const s = statsOr(font, stats);
    if (s.count < 2) return 'Unknown';
    return s.maxAdvance - s.minAdvance <= 1 ? 'Monospace' : 'Proportional';
  }

  /* Width: an estimate from the mean advance of the outlined characters as a
   * share of the em (ratio): below CONDENSED (0.48) is Condensed, above
   * EXPANDED (0.78) is Expanded, else Normal. Unknown without outlines. */
  function widthOf(font, stats) {
    const s = statsOr(font, stats);
    if (!s.count) return 'Unknown';
    if (s.ratio < CONDENSED) return 'Condensed';
    if (s.ratio > EXPANDED) return 'Expanded';
    return 'Normal';
  }

  /* The four categories of the font, with the advance facts behind Width and
   * Spacing: { weight, weightValue, width, slant, spacing, stats }. */
  function classify(font) {
    const weight = weightOf(font && font.style);
    const stats = advanceStats(font);
    return {
      weight: weight.name,
      weightValue: weight.value,
      width: widthOf(font, stats),
      slant: slantOf(font && font.style),
      spacing: spacingOf(font, stats),
      stats: stats
    };
  }

  /* The full name and the PostScript name of the font, as name table IDs 4
   * and 6 hold them: 'Family Style' (just the family for Regular) and
   * 'Family-Style' without spaces, at most 63 characters. */
  function names(font) {
    const o = font || {};
    const family = String(o.family == null ? '' : o.family).trim() || 'Untitled font';
    const style = String(o.style == null ? '' : o.style).trim() || 'Regular';
    const fullName = style.toLowerCase() === 'regular' ? family : family + ' ' + style;
    const slug = function (s) { return s.replace(/[^A-Za-z0-9]+/g, ''); };
    const postScriptName = (slug(family) + '-' + slug(style)).slice(0, 63).replace(/-+$/, '');
    return { fullName: fullName, postScriptName: postScriptName };
  }

  return {
    CONDENSED: CONDENSED,
    EXPANDED: EXPANDED,
    WEIGHT_NAMES: WEIGHT_NAMES,
    weightOf: weightOf,
    slantOf: slantOf,
    advanceStats: advanceStats,
    spacingOf: spacingOf,
    widthOf: widthOf,
    classify: classify,
    names: names
  };
});
