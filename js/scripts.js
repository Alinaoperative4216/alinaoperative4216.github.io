/* FontCraft — script coverage and preview presets (js/scripts.js).
 * Build 14, from Typestash (github.com/jatinkrmalik/typestash, MIT): the
 * Scripts menu and the preview presets. Fresh JavaScript; no code is copied.
 * UMD: window.FontCraftScripts in the browser, require() in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FontCraftScripts = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  function range(a, b) {
    const out = [];
    for (let cp = a; cp <= b; cp++) out.push(cp);
    return out;
  }

  /* The different non-space characters of a text, in first-seen order. */
  function textChars(text) {
    const seen = new Set();
    const out = [];
    Array.from(String(text == null ? '' : text)).forEach(function (ch) {
      const cp = ch.codePointAt(0);
      if (cp <= 32 || seen.has(cp)) return;
      seen.add(cp);
      out.push(cp);
    });
    return out;
  }

  const LATIN = range(0x41, 0x5a).concat(range(0x61, 0x7a));
  const CYRILLIC = [0x0401].concat(range(0x0410, 0x042f), [0x0451], range(0x0430, 0x044f));
  const GREEK = range(0x0391, 0x03a1).concat(range(0x03a3, 0x03a9), range(0x03b1, 0x03c1), [0x03c2], range(0x03c3, 0x03c9));
  // The 28 Arabic letters: alef to yeh, as written without the hamza forms.
  const ARABIC = [
    0x0627, 0x0628, 0x062a, 0x062b, 0x062c, 0x062d, 0x062e, 0x062f, 0x0630, 0x0631, 0x0632, 0x0633, 0x0634, 0x0635,
    0x0636, 0x0637, 0x0638, 0x0639, 0x063a, 0x0641, 0x0642, 0x0643, 0x0644, 0x0645, 0x0646, 0x0647, 0x0648, 0x064a
  ];

  /* Writing systems of Typestash's Scripts menu. `chars` is the set of
   * characters that counts as coverage: the base letters of the script (upper
   * and lower case where it has case), or for CJK, Hangul and Kana the
   * different characters of the sample text (`chars: null`). */
  const SCRIPTS = [
    { id: 'latin', name: 'Latin', sample: 'The quick brown fox jumps over the lazy dog.', chars: LATIN },
    { id: 'cyrillic', name: 'Cyrillic', sample: '\u0421\u044a\u0435\u0448\u044c \u0435\u0449\u0451 \u044d\u0442\u0438\u0445 \u043c\u044f\u0433\u043a\u0438\u0445 \u0444\u0440\u0430\u043d\u0446\u0443\u0437\u0441\u043a\u0438\u0445 \u0431\u0443\u043b\u043e\u043a, \u0434\u0430 \u0432\u044b\u043f\u0435\u0439 \u0447\u0430\u044e.', chars: CYRILLIC },
    { id: 'greek', name: 'Greek', sample: '\u039e\u03b5\u03c3\u03ba\u03b5\u03c0\u03ac\u03b6\u03c9 \u03c4\u03b7\u03bd \u03c8\u03c5\u03c7\u03bf\u03c6\u03b8\u03cc\u03c1\u03b1 \u03b2\u03b4\u03b5\u03bb\u03c5\u03b3\u03bc\u03af\u03b1.', chars: GREEK },
    { id: 'arabic', name: 'Arabic', sample: '\u0646\u0635 \u062d\u0643\u064a\u0645 \u0644\u0647 \u0633\u0631 \u0642\u0627\u0637\u0639 \u0648\u0630\u0648 \u0634\u0623\u0646 \u0639\u0638\u064a\u0645.', chars: ARABIC },
    { id: 'hebrew', name: 'Hebrew', sample: '\u05d3\u05d2 \u05e1\u05e7\u05e8\u05df \u05e9\u05d8 \u05d1\u05d9\u05dd \u05de\u05d0\u05d5\u05db\u05d6\u05d1 \u05d5\u05dc\u05e4\u05ea\u05e2 \u05de\u05e6\u05d0 \u05d7\u05d1\u05e8\u05d4.', chars: range(0x05d0, 0x05ea) },
    { id: 'devanagari', name: 'Devanagari', sample: '\u092a\u0942\u0930\u094d\u0923 \u0935\u093f\u0936\u094d\u0935\u093e\u0938 \u0915\u0947 \u0938\u093e\u0925 \u0915\u093e\u0930\u094d\u092f \u0915\u0930\u094b\u0964', chars: range(0x0905, 0x0939) },
    { id: 'bengali', name: 'Bengali', sample: '\u0986\u09ae\u09be\u09b0 \u09b8\u09cb\u09a8\u09be\u09b0 \u09ac\u09be\u0982\u09b2\u09be, \u0986\u09ae\u09bf \u09a4\u09cb\u09ae\u09be\u09af\u09bc \u09ad\u09be\u09b2\u09cb\u09ac\u09be\u09b8\u09bf\u0964', chars: range(0x0985, 0x09b9) },
    { id: 'tamil', name: 'Tamil', sample: '\u0ba4\u0bae\u0bbf\u0bb4\u0bcd \u0bae\u0bca\u0bb4\u0bbf \u0b87\u0ba9\u0bbf\u0bae\u0bc8\u0baf\u0bbe\u0ba9\u0ba4\u0bc1.', chars: range(0x0b85, 0x0bb9) },
    { id: 'thai', name: 'Thai', sample: '\u0e2a\u0e27\u0e31\u0e2a\u0e14\u0e35\u0e04\u0e23\u0e31\u0e1a \u0e22\u0e34\u0e19\u0e14\u0e35\u0e15\u0e49\u0e2d\u0e19\u0e23\u0e31\u0e1a', chars: range(0x0e01, 0x0e2e) },
    { id: 'cjk', name: 'CJK', sample: '\u5b57\u578b\u5009\u5eab\u842c\u570b\u8a9e\u8a00', chars: null },
    { id: 'hangul', name: 'Hangul', sample: '\ub2e4\ub78c\uc950 \ud5cc \ucc47\ubc14\ud034\uc5d0 \ud0c0\uace0\ud30c', chars: null },
    { id: 'kana', name: 'Kana', sample: '\u3044\u308d\u306f\u306b\u307b\u3078\u3068\u3061\u308a\u306c\u308b\u3092', chars: null }
  ];
  SCRIPTS.forEach(function (script) {
    if (!script.chars) script.chars = textChars(script.sample);
  });

  /* One-click sample texts for the Preview dialog. */
  const PRESETS = [
    { id: 'pangram', label: 'Pangram', text: 'The quick brown fox jumps over the lazy dog.' },
    { id: 'alphabet', label: 'Alphabet', text: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ abcdefghijklmnopqrstuvwxyz' },
    { id: 'numbers', label: 'Numbers', text: '0123456789' },
    { id: 'punctuation', label: 'Punctuation', text: '.,;:!?&@#%$()[]{}' }
  ];

  function getScript(id) {
    for (let i = 0; i < SCRIPTS.length; i++) if (SCRIPTS[i].id === id) return SCRIPTS[i];
    return null;
  }

  function has(presentCps, cp) {
    if (!presentCps) return false;
    return typeof presentCps.has === 'function' ? presentCps.has(cp) : presentCps.indexOf(cp) >= 0;
  }

  function stateOf(have, total) {
    if (!have) return 'None';
    if (have >= total) return 'Complete';
    return 'Partial';
  }

  /* How much of a script the font has. `presentCps` is an array or Set of
   * code points; `script` is a script object or its id. */
  function coverage(presentCps, script) {
    const s = typeof script === 'string' ? getScript(script) : script;
    if (!s || !s.chars) return null;
    const have = [];
    const missing = [];
    s.chars.forEach(function (cp) { (has(presentCps, cp) ? have : missing).push(cp); });
    return { id: s.id, name: s.name, total: s.chars.length, have: have, missing: missing, state: stateOf(have.length, s.chars.length) };
  }

  /* One coverage row for each script, in the order of the Scripts menu. */
  function list(presentCps) {
    return SCRIPTS.map(function (s) { return coverage(presentCps, s); });
  }

  function sample(id) {
    const s = getScript(id);
    return s ? s.sample : '';
  }

  /* How much of a sample text the font has: the different non-space
   * characters of the text. */
  function textStats(presentCps, text) {
    const cps = textChars(text);
    let have = 0;
    cps.forEach(function (cp) { if (has(presentCps, cp)) have++; });
    return { total: cps.length, have: have, missing: cps.length - have };
  }

  function getPreset(id) {
    for (let i = 0; i < PRESETS.length; i++) if (PRESETS[i].id === id) return PRESETS[i];
    return null;
  }

  /* The preset or script whose text is `text`, or null. */
  function match(text) {
    const t = String(text == null ? '' : text);
    if (!t) return null;
    for (let i = 0; i < PRESETS.length; i++) {
      if (PRESETS[i].text === t) return { kind: 'preset', id: PRESETS[i].id, label: PRESETS[i].label };
    }
    for (let j = 0; j < SCRIPTS.length; j++) {
      if (SCRIPTS[j].sample === t) return { kind: 'script', id: SCRIPTS[j].id, label: SCRIPTS[j].name };
    }
    return null;
  }

  return {
    SCRIPTS: SCRIPTS,
    PRESETS: PRESETS,
    textChars: textChars,
    coverage: coverage,
    list: list,
    sample: sample,
    textStats: textStats,
    preset: getPreset,
    match: match
  };
});
