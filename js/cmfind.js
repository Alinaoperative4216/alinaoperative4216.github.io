/* FontCraft — find characters in the character map (js/cmfind.js).
 * Build 16, from Font Manager (github.com/FontManager/font-manager, GPL-3.0):
 * its character map has a search bar that jumps to a character by character,
 * by code point (#65, &#65, U+0041, 0x41, 0041) or by name. FontCraft has no
 * Unicode name table, so the name search matches the glyph names. Fresh
 * JavaScript; no code is copied.
 * UMD: window.FontCraftCharmapFind in the browser, require() in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FontCraftCharmapFind = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  /* Read a search text. Returns { text, kind, cp, name }:
   * kind 'empty' (nothing typed), 'code' (a code point in cp), 'character'
   * (one character typed, its code point in cp), 'name' (glyph name
   * substring in name) or 'none' (a code point prefix with no number). */
  function parse(raw) {
    const text = String(raw == null ? '' : raw).trim();
    const out = { text: text, kind: 'empty', cp: null, name: '' };
    if (!text) return out;
    let m = text.match(/^(?:&#|#)(\d+)$/);
    if (m) {
      out.kind = 'code';
      out.cp = parseInt(m[1], 10);
      return out;
    }
    if (/^(?:u\+|0x|&#x)/i.test(text)) {
      const hex = text.replace(/^(?:&#x|u\+|0x)/i, '');
      if (!/^[0-9a-f]{1,6}$/i.test(hex)) { out.kind = 'none'; return out; }
      out.kind = 'code';
      out.cp = parseInt(hex, 16);
      return out;
    }
    // Hex code point without a prefix: Font Manager takes three or more hex
    // digits (041, 0041, 4E00).
    if (/^[0-9a-f]{3,6}$/i.test(text)) {
      out.kind = 'code';
      out.cp = parseInt(text, 16);
      return out;
    }
    const chars = Array.from(text);
    if (chars.length === 1) {
      out.kind = 'character';
      out.cp = chars[0].codePointAt(0);
      return out;
    }
    out.kind = 'name';
    out.name = text.toLowerCase();
    return out;
  }

  /* True when code point cp matches the search. `nameOf(cp)` gives the glyph
   * name of a character. */
  function matches(cp, parsed, nameOf) {
    if (!parsed || !Number.isInteger(cp)) return false;
    if (parsed.kind === 'code' || parsed.kind === 'character') return cp === parsed.cp;
    if (parsed.kind !== 'name') return false;
    const name = String(nameOf ? nameOf(cp) : '').toLowerCase();
    return name.indexOf(parsed.name) >= 0;
  }

  /* Filter the code points cps (array or Set) in their order. Returns
   * { parsed, cps }; an empty search returns a copy of the list. */
  function filter(cps, raw, nameOf) {
    const parsed = parse(raw);
    const list = Array.isArray(cps) ? cps : Array.from(cps || []);
    if (parsed.kind === 'empty') return { parsed: parsed, cps: list.slice() };
    if (parsed.kind === 'none') return { parsed: parsed, cps: [] };
    return { parsed: parsed, cps: list.filter(function (cp) { return matches(cp, parsed, nameOf); }) };
  }

  /* A status line for a search: '' when nothing is typed, otherwise
   * Search "0410": 1 character. / No character matches "zzz". `where` is an
   * optional place name, such as English. */
  function status(raw, count, where) {
    const parsed = parse(raw);
    if (parsed.kind === 'empty') return '';
    const n = Number.isFinite(Number(count)) ? Math.max(0, Math.floor(Number(count))) : 0;
    const place = where ? ' in ' + String(where) : '';
    if (!n) return 'No character matches "' + parsed.text + '"' + place + '.';
    return 'Search "' + parsed.text + '"' + place + ': ' + n.toLocaleString('en-US') + (n === 1 ? ' character' : ' characters') + '.';
  }

  return { parse: parse, matches: matches, filter: filter, status: status };
});
