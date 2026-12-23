/* FontCraft — language coverage (js/langs.js).
 *
 * Shift's "Plan language coverage" (github.com/shift-editor/shift): a list
 * of languages, each with the characters it needs, and a count of how many
 * of them a font has. The app shows the missing characters and can
 * generate them as empty glyphs.
 *
 * Shift uses the Hyperglot language data. FontCraft keeps a small built-in
 * list instead: the Latin letters A-Z and a-z, the extra letters of each
 * language, and the Russian, Ukrainian and Greek alphabets.
 *
 * This file holds the data and the count only: no DOM, no font model.
 * Browser: window.FontCraftLangs.  Node: require('./js/langs.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftLangs = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  function range(fromCp, toCp) {
    let out = '';
    for (let cp = fromCp; cp <= toCp; cp++) out += String.fromCodePoint(cp);
    return out;
  }

  // The 26 Latin capitals and small letters, plus the extra letters given.
  function latin(extra) {
    return range(65, 90) + range(97, 122) + (extra || '');
  }

  const CYRILLIC = range(0x410, 0x44F) + 'Ёё'; // А-Я, а-я, Ё ё

  // Α-Ω (0x3A2 is unassigned), α-ω with final sigma, and the tonos vowels.
  const GREEK = range(0x391, 0x3A1) + range(0x3A3, 0x3A9) + range(0x3B1, 0x3C9) +
    'άέήίόύώΆΈΉΊΌΎΏϊϋΐΰ';

  const LANGUAGES = [
    { code: 'en', name: 'English', chars: latin('') },
    { code: 'es', name: 'Spanish', chars: latin('áéíóúüñÁÉÍÓÚÜÑ¿¡') },
    { code: 'fr', name: 'French', chars: latin('àâæçéèêëîïôœùûüÿÀÂÆÇÉÈÊËÎÏÔŒÙÛÜŸ') },
    { code: 'de', name: 'German', chars: latin('äöüßÄÖÜ') },
    { code: 'pt', name: 'Portuguese', chars: latin('áâãàçéêíóôõúüÁÂÃÀÇÉÊÍÓÔÕÚÜ') },
    { code: 'it', name: 'Italian', chars: latin('àèéìòùÀÈÉÌÒÙ') },
    { code: 'nl', name: 'Dutch', chars: latin('éëïÉËÏ') },
    { code: 'pl', name: 'Polish', chars: latin('ąćęłńóśźżĄĆĘŁŃÓŚŹŻ') },
    { code: 'cs', name: 'Czech', chars: latin('áčďéěíňóřšťúůýžÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ') },
    { code: 'sk', name: 'Slovak', chars: latin('áäčďéíĺľňóôŕšťúýžÁÄČĎÉÍĹĽŇÓÔŔŠŤÚÝŽ') },
    { code: 'tr', name: 'Turkish', chars: latin('çğıöşüÇĞİıÖŞÜ') },
    { code: 'sv', name: 'Swedish', chars: latin('åäöÅÄÖ') },
    { code: 'nb', name: 'Norwegian', chars: latin('æøåÆØÅ') },
    { code: 'da', name: 'Danish', chars: latin('æøåÆØÅ') },
    { code: 'fi', name: 'Finnish', chars: latin('åäöÅÄÖ') },
    { code: 'is', name: 'Icelandic', chars: latin('áðéíóúýþæöÁÐÉÍÓÚÝÞÆÖ') },
    { code: 'ro', name: 'Romanian', chars: latin('ăâîșțĂÂÎȘȚ') },
    { code: 'hu', name: 'Hungarian', chars: latin('áéíóöőúüűÁÉÍÓÖŐÚÜŰ') },
    { code: 'hr', name: 'Croatian', chars: latin('čćđšžČĆĐŠŽ') },
    { code: 'ru', name: 'Russian', chars: CYRILLIC },
    { code: 'uk', name: 'Ukrainian', chars: CYRILLIC + 'ЇїІіЄєҐґ' },
    { code: 'el', name: 'Greek', chars: GREEK }
  ];

  function language(code) {
    for (let i = 0; i < LANGUAGES.length; i++) {
      if (LANGUAGES[i].code === code) return LANGUAGES[i];
    }
    return null;
  }

  /* The character codes a language needs, once each, in code point order. */
  function chars(lang) {
    const entry = typeof lang === 'string' ? language(lang) : lang;
    if (!entry || typeof entry.chars !== 'string') return [];
    const seen = new Set();
    for (const ch of entry.chars) seen.add(ch.codePointAt(0));
    return Array.from(seen).sort(function (a, b) { return a - b; });
  }

  /* How much of a language a font covers.
   * present: an array or Set of the character codes the font has.
   * Returns { total, have: [cps], missing: [cps], list: [{ cp, have }] };
   * the lists are in code point order. */
  function coverage(present, lang) {
    const set = present instanceof Set ? present : new Set(Array.isArray(present) ? present : []);
    const all = chars(lang);
    const have = [];
    const missing = [];
    const list = [];
    for (let i = 0; i < all.length; i++) {
      const cp = all[i];
      const has = set.has(cp);
      if (has) have.push(cp);
      else missing.push(cp);
      list.push({ cp: cp, have: has });
    }
    return { total: all.length, have: have, missing: missing, list: list };
  }

  return {
    LANGUAGES: LANGUAGES,
    language: language,
    chars: chars,
    coverage: coverage
  };
});
