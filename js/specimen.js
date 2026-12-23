/* FontCraft — specimen sheet layout (js/specimen.js).
 *
 * ZFontManager's "Export specimen": a PNG type specimen with the alphabet,
 * sizes and a sample text. This file lays the sheet out as rows of text and
 * rules in a fixed 1200 px column; the app draws the rows on a canvas and
 * saves the PNG. No DOM, no canvas here: text widths come from an optional
 * measure(text, px, face, weight) function (the app passes ctx.measureText).
 *
 * Browser: window.FontCraftSpecimen.  Node: require('./js/specimen.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftSpecimen = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const WIDTH = 1200;                       // sheet width, pixels
  const MARGIN = 72;                        // left and right margin, pixels
  const SIZES = [14, 20, 28, 38, 52, 72, 100]; // sample sizes, top to bottom
  const TITLE_PX = 58;
  const ALPHA_PX = 36;
  const DEFAULT_SAMPLE = 'Handgloves';
  const MAX_SAMPLE = 60;
  /* The punctuation and symbols tried first, in this order, for the alphabet block. */
  const PUNCT = '.,:;!?\'"-–—_()[]{}&@#%+=/\\<>*$€£¥©®™•·';

  function cleanText(value, fallback, max) {
    const t = String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
    return (t || fallback || '').slice(0, max || 80);
  }

  /* The sample text of the sheet: single spaces, a fallback, capitals when
   * asked, at most MAX_SAMPLE characters. */
  function cleanSample(text, caps) {
    let s = String(text == null ? '' : text).replace(/\s+/g, ' ').trim();
    if (!s) s = DEFAULT_SAMPLE;
    if (caps) s = s.toUpperCase();
    return s.slice(0, MAX_SAMPLE);
  }

  /* File name for the PNG, in the same style as the other download names:
   * family-style-specimen.png ('Regular' is left out). */
  function fileName(family, style) {
    const slug = function (s) {
      return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    };
    const base = slug(family) || 'font';
    const st = slug(style);
    return base + (st && st !== 'regular' ? '-' + st : '') + '-specimen.png';
  }

  /* The characters of the alphabet block, grouped: A-Z, a-z, 0-9, the
   * punctuation of PUNCT that is in the font, then every other printable
   * character in code point order (letters with accents and the like). */
  function alphaGroups(cps) {
    const set = cps instanceof Set ? cps : new Set(Array.isArray(cps) ? cps : []);
    let upper = '';
    let lower = '';
    let digits = '';
    let punct = '';
    let extra = '';
    const used = new Set();
    for (let cp = 65; cp <= 90; cp++) {
      if (set.has(cp)) { upper += String.fromCodePoint(cp); used.add(cp); }
    }
    for (let cp = 97; cp <= 122; cp++) {
      if (set.has(cp)) { lower += String.fromCodePoint(cp); used.add(cp); }
    }
    for (let cp = 48; cp <= 57; cp++) {
      if (set.has(cp)) { digits += String.fromCodePoint(cp); used.add(cp); }
    }
    for (const ch of PUNCT) {
      const cp = ch.codePointAt(0);
      if (set.has(cp) && !used.has(cp)) { punct += ch; used.add(cp); }
    }
    const rest = Array.from(set).filter(function (cp) {
      return !used.has(cp) && cp >= 0xa0 && !(cp >= 0xd800 && cp <= 0xdfff) && cp <= 0x10ffff;
    }).sort(function (a, b) { return a - b; });
    for (let i = 0; i < rest.length && extra.length < 120; i++) {
      try { extra += String.fromCodePoint(rest[i]); } catch (err) { /* bad code point */ }
    }
    return { upper: upper, lower: lower, digits: digits, punct: punct, extra: extra };
  }

  /* Wrap text into lines no wider than maxW. Words break at spaces; a word
   * that is wider than a line on its own breaks between characters. */
  function wrap(text, px, face, weight, maxW, measure) {
    const width = function (t) { return measure(t, px, face, weight); };
    const lines = [];
    let line = '';
    const words = String(text).split(' ');
    for (let w of words) {
      while (w.length > 1 && width(w) > maxW) {
        let cut = w.length;
        while (cut > 1 && width(w.slice(0, cut)) > maxW) cut--;
        if (line) { lines.push(line); line = ''; }
        lines.push(w.slice(0, cut));
        w = w.slice(cut);
      }
      if (!w) continue;
      const test = line ? line + ' ' + w : w;
      if (line && width(test) > maxW) { lines.push(line); line = w; }
      else line = test;
    }
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  /* Lay out the specimen sheet.
   *
   * info = { family, style, designer, licence, unitsPerEm, glyphCount, cps,
   *          sample, caps, measure }
   *   cps      an array or Set of the character codes the font has
   *   measure  optional measure(text, px, face, weight) -> width in pixels
   *            (face is 'font' for the font being shown, 'ui' for labels)
   *
   * Returns { width, height, name, rows, rules, sample, sizes }.
   * A row is { kind, text, x, y, px, face, weight, color }: y is the text
   * baseline in pixels from the top, color is a theme name ('fg', 'muted').
   * Kinds: title, meta, credit, alphabet, size, sample, footer.
   * A rule is { x, y, w }: a thin horizontal line. */
  function sheet(info) {
    const o = info || {};
    const measure = typeof o.measure === 'function'
      ? o.measure
      : function (text, px) { return String(text).length * px * 0.56; };
    const family = cleanText(o.family, 'Untitled font', 64);
    const style = cleanText(o.style, 'Regular', 32);
    const designer = cleanText(o.designer, '', 80);
    const licence = cleanText(o.licence, '', 240);
    const upm = Number.isFinite(o.unitsPerEm) ? o.unitsPerEm : 1000;
    const glyphCount = Number.isFinite(o.glyphCount) ? Math.max(0, Math.round(o.glyphCount)) : 0;
    const sample = cleanSample(o.sample, o.caps);
    const x0 = MARGIN;
    const maxW = WIDTH - MARGIN * 2;
    const rows = [];
    const rules = [];
    const row = function (kind, text, x, y, px, face, weight, color) {
      rows.push({ kind: kind, text: text, x: x, y: y, px: px, face: face, weight: weight, color: color });
    };

    // Title, facts and credits.
    let y = 132;
    row('title', family, x0, y, TITLE_PX, 'font', '400', 'fg');
    y += 40;
    row('meta', style + ' · ' + glyphCount + (glyphCount === 1 ? ' glyph' : ' glyphs') + ' · ' + upm + ' units per em',
      x0, y, 20, 'ui', '400', 'muted');
    y += 30;
    const credit = [];
    if (designer) credit.push('Designer: ' + designer);
    if (licence) credit.push('Licence: ' + licence);
    if (credit.length) {
      row('credit', credit.join(' · '), x0, y, 18, 'ui', '400', 'muted');
      y += 28;
    }
    rules.push({ x: x0, y: y, w: maxW });
    y += 54;

    // The alphabet block: A-Z, a-z, digits and punctuation, other letters.
    const g = alphaGroups(o.cps);
    const digitsAndPunct = g.digits + (g.digits && g.punct ? '  ' : '') + g.punct;
    const groups = [g.upper, g.lower, digitsAndPunct, g.extra];
    let alphaRows = 0;
    groups.forEach(function (group) {
      if (!group) return;
      wrap(group, ALPHA_PX, 'font', '400', maxW, measure).forEach(function (line) {
        row('alphabet', line, x0, y, ALPHA_PX, 'font', '400', 'fg');
        y += 48;
        alphaRows++;
      });
    });
    if (alphaRows) {
      y += 6;
      rules.push({ x: x0, y: y, w: maxW });
      y += 46;
    }

    // The sample text at every size, with a small size label on the left.
    const indent = 78;
    SIZES.forEach(function (px) {
      const lines = wrap(sample, px, 'font', '400', maxW - indent, measure);
      const lineH = Math.round(px * 1.28);
      const first = y + Math.round(px * 0.82);
      row('size', String(px), x0, first, 18, 'ui', '600', 'muted');
      lines.forEach(function (line, i) {
        row('sample', line, x0 + indent, first + i * lineH, px, 'font', '400', 'fg');
      });
      y = first + (lines.length - 1) * lineH + Math.round(px * 0.3) + 34;
    });

    // Footer.
    rules.push({ x: x0, y: y, w: maxW });
    y += 38;
    row('footer', 'Made with FontCraft · ' + glyphCount + (glyphCount === 1 ? ' glyph' : ' glyphs') + ' · ' + upm + ' units per em',
      x0, y, 18, 'ui', '400', 'muted');
    const height = y + 54;

    return {
      width: WIDTH,
      height: height,
      name: fileName(family, style),
      rows: rows,
      rules: rules,
      sample: sample,
      sizes: SIZES.slice()
    };
  }

  return {
    WIDTH: WIDTH,
    MARGIN: MARGIN,
    SIZES: SIZES,
    DEFAULT_SAMPLE: DEFAULT_SAMPLE,
    MAX_SAMPLE: MAX_SAMPLE,
    cleanSample: cleanSample,
    fileName: fileName,
    alphaGroups: alphaGroups,
    wrap: wrap,
    sheet: sheet
  };
});
