const test = require('node:test');
const assert = require('node:assert/strict');
const Find = require('../js/cmfind.js');

test('parse: an empty search', () => {
  assert.deepEqual(Find.parse(''), { text: '', kind: 'empty', cp: null, name: '' });
  assert.deepEqual(Find.parse('   '), { text: '', kind: 'empty', cp: null, name: '' });
  assert.equal(Find.parse(null).kind, 'empty');
  assert.equal(Find.parse(undefined).kind, 'empty');
});

test('parse: explicit code points (#65, &#65, U+0041, 0x41, &#x41)', () => {
  assert.deepEqual(Find.parse('U+0041'), { text: 'U+0041', kind: 'code', cp: 65, name: '' });
  assert.equal(Find.parse('u+41').cp, 65);
  assert.equal(Find.parse('0x41').cp, 65);
  assert.equal(Find.parse('0X0410').cp, 0x410);
  assert.equal(Find.parse('&#x41').cp, 65);
  assert.equal(Find.parse('#65').cp, 65);
  assert.equal(Find.parse('&#65').cp, 65);
  assert.equal(Find.parse('#65').kind, 'code');
  assert.equal(Find.parse('&#128512').cp, 128512);
  assert.equal(Find.parse('U+ZZ').kind, 'none');
  assert.equal(Find.parse('0x').kind, 'none');
});

test('parse: hex code points without a prefix need three digits or more', () => {
  assert.equal(Find.parse('041').cp, 0x41);
  assert.equal(Find.parse('0041').cp, 65);
  assert.equal(Find.parse('4E00').cp, 0x4e00);
  assert.equal(Find.parse('abc').cp, 0xabc);
  assert.equal(Find.parse('41').kind, 'name', 'two digits are a name search');
  assert.equal(Find.parse('123456').cp, 0x123456);
  assert.equal(Find.parse('1234567').kind, 'name', 'seven hex digits are a name search');
});

test('parse: a single character is a character search', () => {
  assert.deepEqual(Find.parse('\u0410'), { text: '\u0410', kind: 'character', cp: 0x410, name: '' });
  assert.equal(Find.parse('a').cp, 97);
  assert.equal(Find.parse('A').kind, 'character');
  assert.equal(Find.parse('\ud83d\ude00').cp, 128512);
  assert.equal(Find.parse('ab').kind, 'name');
});

test('parse: other text is a glyph name search in lower case', () => {
  assert.deepEqual(Find.parse('uni04'), { text: 'uni04', kind: 'name', cp: null, name: 'uni04' });
  assert.equal(Find.parse('ZERO').name, 'zero');
  assert.equal(Find.parse('  uni 0410 ').text, 'uni 0410');
});

test('filter finds characters by code point, character and glyph name', () => {
  const cps = [48, 65, 66, 97, 0x410, 0x411, 0x430];
  const names = { 48: 'zero', 65: 'A', 66: 'B', 97: 'a', 0x410: 'uni0410', 0x411: 'uni0411', 0x430: 'uni0430' };
  const nameOf = (cp) => names[cp] || '';
  assert.deepEqual(Find.filter(cps, 'U+0041', nameOf).cps, [65]);
  assert.deepEqual(Find.filter(cps, '0x41', nameOf).cps, [65]);
  assert.deepEqual(Find.filter(cps, '#65', nameOf).cps, [65]);
  assert.deepEqual(Find.filter(cps, '&#65', nameOf).cps, [65]);
  assert.deepEqual(Find.filter(cps, '0410', nameOf).cps, [0x410]);
  assert.deepEqual(Find.filter(cps, '\u0410', nameOf).cps, [0x410]);
  assert.deepEqual(Find.filter(cps, 'A', nameOf).cps, [65]);
  assert.deepEqual(Find.filter(cps, 'uni04', nameOf).cps, [0x410, 0x411, 0x430]);
  assert.deepEqual(Find.filter(cps, 'UNI04', nameOf).cps, [0x410, 0x411, 0x430]);
  assert.deepEqual(Find.filter(cps, 'zero', nameOf).cps, [48]);
  assert.deepEqual(Find.filter(cps, 'ZERO', nameOf).cps, [48]);
  assert.deepEqual(Find.filter(cps, 'zzz', nameOf).cps, []);
  assert.deepEqual(Find.filter(cps, 'U+ZZ', nameOf).cps, []);
  assert.deepEqual(Find.filter(cps, '', nameOf).cps, cps, 'an empty search returns a copy of the list');
  assert.notEqual(Find.filter(cps, '', nameOf).cps, cps);
});

test('filter keeps the input order, takes a Set and gives the parsed search', () => {
  const set = new Set([0x430, 0x410, 65]);
  const nameOf = (cp) => (cp === 65 ? 'A' : 'uni' + cp.toString(16).toUpperCase().padStart(4, '0'));
  const out = Find.filter(set, 'uni04', nameOf);
  assert.deepEqual(out.cps, [0x430, 0x410]);
  assert.equal(out.parsed.kind, 'name');
  assert.deepEqual(Find.filter([65, 66], '   ', nameOf).cps, [65, 66]);
  assert.deepEqual(Find.filter([65], 'U+0042', nameOf).cps, []);
});

test('status describes the search result', () => {
  assert.equal(Find.status('', 5), '');
  assert.equal(Find.status('   ', 5), '');
  assert.equal(Find.status('0410', 1), 'Search "0410": 1 character.');
  assert.equal(Find.status('uni04', 3), 'Search "uni04": 3 characters.');
  assert.equal(Find.status('U+0041', 1), 'Search "U+0041": 1 character.');
  assert.equal(Find.status('zzz', 0), 'No character matches "zzz".');
  assert.equal(Find.status('U+ZZ', 0), 'No character matches "U+ZZ".');
  assert.equal(Find.status('uni04', 3, 'English'), 'Search "uni04" in English: 3 characters.');
  assert.equal(Find.status('zzz', 0, 'English'), 'No character matches "zzz" in English.');
});
