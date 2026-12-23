/* FontCraft — starter sets for the start screen (js/starter.js).
 *
 * A starter set is a short character repertoire to begin a font with: the
 * project gets only these glyphs (and .notdef), so the Characters panel and
 * the exports stay small until more characters are added with + Character.
 * A new glyph has an empty outline and the default advance width (space
 * 300, others 600; see js/model.js).
 *
 * SETS: [{ id, name, note, cps }], in start screen order.
 *   caps       A–Z and space
 *   lowercase  a–z and space
 *   numbers    0–9, + - = . , : / and space
 *   cps is the list of Unicode code points of the set, in display order.
 *
 * find(id) -> the set object, or null for an unknown id (or 'blank').
 * fontFor(id, options) -> a new font object from js/model.js that holds
 *   only the set (plus .notdef). options.family sets the family name
 *   (default 'Untitled font'). An unknown id gives a plain blank font.
 * glyphCount(set) -> the number of glyphs the set has, without .notdef.
 *
 * Browser: window.FontCraftStarter. Node: require('./js/starter.js').
 * Needs FontCraftModel (js/model.js loaded before this file, or required).
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftStarter = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  function modelApi() {
    return root.FontCraftModel || (typeof require === 'function' ? require('./js/model.js') : null);
  }

  function range(from, to) {
    const out = [];
    for (let cp = from; cp <= to; cp++) out.push(cp);
    return out;
  }

  const SPACE = 32;
  const SETS = [
    {
      id: 'caps',
      name: 'Caps first',
      note: '26 capital letters and a space: a fast first font.',
      cps: range(65, 90).concat([SPACE]) // A–Z, space
    },
    {
      id: 'lowercase',
      name: 'Lowercase',
      note: '26 small letters and a space to go with the capitals.',
      cps: range(97, 122).concat([SPACE]) // a–z, space
    },
    {
      id: 'numbers',
      name: 'Numbers',
      note: 'Digits 0–9 and the signs for prices and dates.',
      cps: range(48, 57).concat([43, 45, 61, 46, 44, 58, 47, SPACE]) // 0–9 + - = . , : / space
    }
  ];

  function find(id) {
    for (const set of SETS) {
      if (set.id === id) return set;
    }
    return null;
  }

  function glyphCount(set) {
    return set && Array.isArray(set.cps) ? set.cps.length : 0;
  }

  function fontFor(id, options) {
    const M = modelApi();
    if (!M) throw new Error('FontCraftStarter needs FontCraftModel.');
    const family = (options && options.family) || 'Untitled font';
    const font = M.createFont({ family: family });
    const set = find(id);
    if (!set) return font;
    const keep = new Set();
    for (const cp of set.cps) {
      const g = M.glyphFor(font, cp);
      if (g && g.name !== 'notdef') keep.add(g.name);
    }
    Object.keys(font.glyphs).forEach(function (name) {
      if (name !== 'notdef' && !keep.has(name)) delete font.glyphs[name];
    });
    return font;
  }

  return {
    SETS: SETS,
    find: find,
    glyphCount: glyphCount,
    fontFor: fontFor
  };
});
