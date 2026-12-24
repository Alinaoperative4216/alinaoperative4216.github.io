/* FontCraft — preflight checks (js/preflight.js).
 * Build 15, from FontWizard (github.com/karnyadavdev/FontWizard, MIT): it
 * checks the font files and the system state before it applies a change.
 * Fresh JavaScript; no code is copied.
 * UMD: window.FontCraftPreflight in the browser, require() in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FontCraftPreflight = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const GLYPH_LIMIT = 1024; // Model.LIMITS.glyphs; the most glyphs one project holds

  function textOf(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  function plural(n, one, many) {
    return n === 1 ? one : (many || one + 's');
  }

  /* The checks for one project. `font` is the project; `ctx` carries the
   * facts that need the app: { chars, outlined, source, limit }. `chars` is
   * the number of characters in the project and its source font, `outlined`
   * how many of them have outlines, `source` is null, { state: 'connected',
   * file, glyphs } or { state: 'off', file, glyphs } and `limit` the glyph
   * limit (1024 by default). Each row is { id, label, state, text } with
   * state 'ok', 'note' or 'warn'. */
  function run(font, ctx) {
    const f = font || {};
    const c = ctx || {};
    const rows = [];
    function row(id, label, state, text) { rows.push({ id: id, label: label, state: state, text: text }); }

    // Names.
    const family = textOf(f.family);
    const style = textOf(f.style) || 'Regular';
    if (!family || family.toLowerCase() === 'untitled font') {
      row('names', 'Names', 'warn', 'The family name is empty or Untitled font. Pick a real family name before export.');
    } else {
      row('names', 'Names', 'ok', 'Family "' + family + '", style "' + style + '".');
    }

    // Designer and licence.
    const designer = textOf(f.designer);
    const licence = textOf(f.licence);
    if (designer && licence) {
      row('credit', 'Designer and licence', 'ok', 'Designer ' + designer + ', licence ' + licence + '.');
    } else if (!designer && !licence) {
      row('credit', 'Designer and licence', 'note', 'No designer or licence yet; the exported font does not name them.');
    } else if (!designer) {
      row('credit', 'Designer and licence', 'note', 'No designer yet; the exported font does not name one.');
    } else {
      row('credit', 'Designer and licence', 'note', 'No licence yet; the exported font does not name one.');
    }

    // Outlines.
    const chars = Number.isFinite(Number(c.chars)) ? Math.max(0, Math.floor(Number(c.chars))) : 0;
    const outlined = Number.isFinite(Number(c.outlined)) ? Math.max(0, Math.floor(Number(c.outlined))) : 0;
    if (outlined > 0) {
      row('outlines', 'Outlines', 'ok', outlined.toLocaleString('en-US') + ' of ' + chars.toLocaleString('en-US') + ' ' + plural(chars, 'character') + ' have outlines.');
    } else {
      row('outlines', 'Outlines', 'warn', 'No character has outlines yet. Draw a glyph or import a font first.');
    }

    // Kerning.
    const pairs = Array.isArray(f.kerning) ? f.kerning.length : 0;
    if (pairs > 0) row('kerning', 'Kerning', 'ok', pairs.toLocaleString('en-US') + ' kerning ' + plural(pairs, 'pair') + ' in this project.');
    else row('kerning', 'Kerning', 'note', 'No kerning pairs yet.');

    // Source font.
    const src = c.source;
    const projectGlyphs = f.glyphs && typeof f.glyphs === 'object' ? Object.keys(f.glyphs).length : 0;
    const glyphs = Number.isFinite(Number(c.projectGlyphs)) ? Math.max(0, Math.floor(Number(c.projectGlyphs))) : projectGlyphs;
    if (src && src.state === 'connected') {
      row('source', 'Source font', 'ok', 'Connected: ' + (textOf(src.file) || 'source font') + ', ' + Number(src.glyphs || 0).toLocaleString('en-US') + ' glyphs. Its characters count and merge on export.');
    } else if (src && (src.state === 'off' || textOf(src.file))) {
      row('source', 'Source font', 'warn', 'Not connected in this browser: ' + (textOf(src.file) || 'source font') + ' (' + Number(src.glyphs || 0).toLocaleString('en-US') + ' glyphs). Import the file again to merge its glyphs on export.');
    } else if (f.source && typeof f.source === 'object') {
      row('source', 'Source font', 'warn', 'The link to the source font is not connected in this browser. Import the file again to merge its glyphs on export.');
    } else {
      row('source', 'Source font', 'ok', 'No source font: every glyph is in the project.');
    }

    // Project size.
    const limit = Number.isFinite(Number(c.limit)) && Number(c.limit) > 0 ? Math.floor(Number(c.limit)) : GLYPH_LIMIT;
    if (glyphs >= Math.ceil(limit * 0.8)) {
      row('size', 'Project size', 'note', glyphs.toLocaleString('en-US') + ' glyphs in the project; the limit is ' + limit + '.');
    } else {
      row('size', 'Project size', 'ok', glyphs.toLocaleString('en-US') + ' ' + plural(glyphs, 'glyph') + ' in the project (limit ' + limit + ').');
    }

    const counts = { ok: 0, note: 0, warn: 0 };
    rows.forEach(function (r) { counts[r.state] += 1; });
    let summary = 'Preflight: ' + counts.ok + ' ok';
    if (counts.note) summary += ', ' + counts.note + ' ' + plural(counts.note, 'note');
    if (counts.warn) summary += ', ' + counts.warn + ' ' + plural(counts.warn, 'warning');
    if (counts.warn) summary += '. Fix the ' + plural(counts.warn, 'warning') + ' before export.';
    else if (counts.note) summary += '. Ready to export; the ' + plural(counts.note, 'note') + ' ' + (counts.note === 1 ? 'is' : 'are') + ' optional.';
    else summary += '. All checks pass. Ready to export.';

    return { rows: rows, counts: counts, summary: summary };
  }

  return { GLYPH_LIMIT: GLYPH_LIMIT, run: run };
});
