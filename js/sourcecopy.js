/* FontCraft — copy characters from the source font (js/sourcecopy.js).
 * Build 15, from FontWizard (github.com/karnyadavdev/FontWizard, MIT): its
 * glyph transplant copies the Latin glyphs (below U+2E80) from a donor into
 * the target font. Fresh JavaScript; no code is copied.
 * UMD: window.FontCraftSourceCopy in the browser, require() in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FontCraftSourceCopy = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const LATIN_END = 0x2e80; // FontWizard's Latin set: U+0020 up to U+2E7F
  const LATIN_START = 0x20;

  function inLatin(cp) {
    return cp >= LATIN_START && cp < LATIN_END;
  }

  /* Characters that can live in a project: space and up, no controls or
   * surrogates. */
  function valid(cp) {
    return Number.isInteger(cp) && cp >= 0x20 && cp <= 0x10ffff && !(cp >= 0x7f && cp <= 0x9f) && !(cp >= 0xd800 && cp <= 0xdfff);
  }

  function has(list, cp) {
    if (!list) return false;
    return typeof list.has === 'function' ? list.has(cp) : list.indexOf(cp) >= 0;
  }

  /* Which source characters to copy into the project.
   * cps: the code points of the source font.
   * existing: the code points already in the project (array or Set).
   * opts: { mode: 'all' | 'latin', replace: true to copy over characters
   *         already in the project, limit: the most characters to copy }.
   * Returns { cps (all candidates, sorted), copy (what fits under limit),
   *   skipped (already in the project, not replaced), outside (outside the
   *   Latin set), invalid (not a usable character), full (limit cut the
   *   list), extra (left for the limit) }. */
  function plan(cps, existing, opts) {
    const o = opts || {};
    const latin = o.mode === 'latin';
    const replace = !!o.replace;
    const lim = o.limit === undefined || o.limit === null ? Infinity : Number(o.limit);
    const limit = lim === Infinity ? Infinity : (Number.isFinite(lim) ? Math.max(0, Math.floor(lim)) : Infinity);
    const list = Array.isArray(cps) ? cps : Array.from(cps || []);
    const seen = new Set();
    let skipped = 0;
    let outside = 0;
    let invalid = 0;
    const candidates = [];
    list.forEach(function (raw) {
      const cp = Number(raw);
      if (!valid(cp)) { invalid++; return; }
      if (seen.has(cp)) return;
      seen.add(cp);
      if (latin && !inLatin(cp)) { outside++; return; }
      if (has(existing, cp) && !replace) { skipped++; return; }
      candidates.push(cp);
    });
    candidates.sort(function (a, b) { return a - b; });
    const room = limit === Infinity ? candidates.length : Math.min(candidates.length, limit);
    return {
      cps: candidates,
      copy: candidates.slice(0, room),
      skipped: skipped,
      outside: outside,
      invalid: invalid,
      full: room < candidates.length,
      extra: candidates.length - room
    };
  }

  /* A short line that describes the plan. */
  function describe(p) {
    const n = p.copy.length;
    let text = n ? n.toLocaleString('en-US') + ' ' + (n === 1 ? 'character' : 'characters') + ' will be copied' : 'Nothing to copy';
    const extra = [];
    if (p.skipped) extra.push(p.skipped + ' already in this project');
    if (p.outside) extra.push(p.outside + ' outside the Latin set');
    if (p.full) extra.push(p.extra + ' left in the source font because the project is full');
    if (extra.length) text += ' (' + extra.join('; ') + ')';
    return text + '.';
  }

  return { LATIN_START: LATIN_START, LATIN_END: LATIN_END, inLatin: inLatin, plan: plan, describe: describe };
});
