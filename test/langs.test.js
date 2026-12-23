const test = require('node:test');
const assert = require('node:assert/strict');
const Langs = require('../js/langs.js');

function cps(text) {
  return Array.from(text).map(function (ch) { return ch.codePointAt(0); });
}

test('langs: the language list has unique codes, names and character sets', () => {
  const codes = Langs.LANGUAGES.map(function (l) { return l.code; });
  assert.equal(new Set(codes).size, codes.length);
  for (const lang of Langs.LANGUAGES) {
    assert.ok(lang.name, lang.code + ' has a name');
    const list = Langs.chars(lang);
    assert.equal(new Set(list).size, list.length, lang.name + ' has no repeated characters');
    for (let i = 1; i < list.length; i++) assert.ok(list[i] > list[i - 1], lang.name + ' is in code point order');
  }
});

test('langs: every Latin language needs A-Z and a-z, and its own extra letters', () => {
  const ascii = Langs.chars('en');
  assert.equal(ascii.length, 52);
  assert.equal(ascii[0], 65);
  assert.equal(ascii[ascii.length - 1], 122);
  for (const code of ['es', 'fr', 'de', 'pl', 'cs', 'tr', 'is', 'hu']) {
    const list = Langs.chars(code);
    for (const cp of ascii) assert.ok(list.includes(cp), code + ' needs U+' + cp.toString(16));
    assert.ok(list.length > 52, code + ' has extra letters');
  }
  assert.ok(Langs.chars('pl').includes(0x0142)); // ł
  assert.ok(Langs.chars('de').includes(0x00df)); // ß
  assert.ok(Langs.chars('es').includes(0x00bf)); // ¿
  assert.ok(Langs.chars('tr').includes(0x0131)); // ı
});

test('langs: Russian, Ukrainian and Greek have whole alphabets', () => {
  assert.equal(Langs.chars('ru').length, 66); // 33 capitals + 33 small
  assert.equal(Langs.chars('uk').length, 74); // 66 + Її Іі Єє Ґґ
  assert.ok(Langs.chars('ru').includes(0x0410) && Langs.chars('ru').includes(0x044f) && Langs.chars('ru').includes(0x0451));
  assert.ok(Langs.chars('uk').includes(0x0490)); // Ґ
  const greek = Langs.chars('el');
  assert.ok(greek.includes(0x0391) && greek.includes(0x03c9) && greek.includes(0x03c2));
  assert.ok(!greek.includes(0x03a2), 'the unassigned Greek code is left out');
  assert.ok(greek.length >= 50);
});

test('langs: coverage counts the present and missing characters', () => {
  const font = new Set(cps('ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'));
  const en = Langs.coverage(font, 'en');
  assert.equal(en.total, 52);
  assert.equal(en.have.length, 52);
  assert.equal(en.missing.length, 0);
  assert.equal(en.list.length, 52);

  const es = Langs.coverage(font, Langs.language('es'));
  assert.ok(es.total > 52);
  assert.equal(es.have.length, 52);
  const miss = new Set(es.missing);
  assert.ok(miss.has(0x00bf) && miss.has(0x00f1) && miss.has(0x00dc));
  assert.equal(es.missing.length, es.total - 52);
  // The list is in code point order and marks each character.
  for (let i = 0; i < es.list.length; i++) {
    const item = es.list[i];
    if (i) assert.ok(item.cp > es.list[i - 1].cp);
    assert.equal(item.have, !miss.has(item.cp));
  }

  // A plain array works too, and an empty font misses everything.
  const none = Langs.coverage([], 'ru');
  assert.equal(none.have.length, 0);
  assert.equal(none.missing.length, 66);
  const some = Langs.coverage([0x0410, 0x0411, 0x0412], 'ru');
  assert.equal(some.have.length, 3);
  assert.equal(some.missing.length, 63);
});

test('langs: language() finds an entry by code and chars() takes a code or an entry', () => {
  assert.equal(Langs.language('fr').name, 'French');
  assert.equal(Langs.language('zz'), null);
  assert.deepEqual(Langs.chars('en'), Langs.chars(Langs.language('en')));
  assert.deepEqual(Langs.chars('zz'), []);
  assert.deepEqual(Langs.chars(null), []);
});
