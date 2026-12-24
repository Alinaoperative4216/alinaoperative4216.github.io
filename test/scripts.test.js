'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/scripts.js');

function range(a, b) {
  const out = [];
  for (let cp = a; cp <= b; cp++) out.push(cp);
  return out;
}

test('SCRIPTS: twelve writing systems in the Scripts order', function () {
  assert.deepEqual(S.SCRIPTS.map(function (s) { return s.id; }),
    ['latin', 'cyrillic', 'greek', 'arabic', 'hebrew', 'devanagari', 'bengali', 'tamil', 'thai', 'cjk', 'hangul', 'kana']);
  assert.deepEqual(S.SCRIPTS.map(function (s) { return s.name; }),
    ['Latin', 'Cyrillic', 'Greek', 'Arabic', 'Hebrew', 'Devanagari', 'Bengali', 'Tamil', 'Thai', 'CJK', 'Hangul', 'Kana']);
  S.SCRIPTS.forEach(function (s) {
    assert.ok(s.sample.length > 5, s.id + ' has a sample');
    assert.ok(Array.isArray(s.chars) && s.chars.length > 0, s.id + ' has characters');
  });
});

test('letter sets: Latin 52, Cyrillic 66, Greek 49, Arabic 28, Hebrew 27', function () {
  assert.equal(S.SCRIPTS[0].chars.length, 52);
  assert.equal(S.SCRIPTS[1].chars.length, 66);
  assert.equal(S.SCRIPTS[2].chars.length, 49);
  assert.equal(S.SCRIPTS[3].chars.length, 28);
  assert.equal(S.SCRIPTS[4].chars.length, 27);
  assert.equal(S.SCRIPTS[5].chars.length, 53); // Devanagari U+0905..U+0939
  assert.ok(S.SCRIPTS[0].chars.indexOf(0x41) >= 0 && S.SCRIPTS[0].chars.indexOf(0x7a) >= 0 && S.SCRIPTS[0].chars.indexOf(0x30) < 0);
  assert.ok(S.SCRIPTS[1].chars.indexOf(0x0401) >= 0 && S.SCRIPTS[1].chars.indexOf(0x0451) >= 0);
  assert.ok(S.SCRIPTS[2].chars.indexOf(0x03c2) >= 0 && S.SCRIPTS[2].chars.indexOf(0x03a2) < 0);
});

test('CJK, Hangul and Kana count the different characters of the sample', function () {
  ['cjk', 'hangul', 'kana'].forEach(function (id) {
    const s = S.SCRIPTS.find(function (x) { return x.id === id; });
    assert.deepEqual(s.chars, S.textChars(s.sample), id);
    assert.equal(new Set(s.chars).size, s.chars.length, id + ' has no repeats');
  });
  assert.equal(S.SCRIPTS.find(function (x) { return x.id === 'hangul'; }).chars.length, 11);
});

test('coverage: None, Partial and Complete with the missing list', function () {
  const none = S.coverage(new Set(), 'latin');
  assert.deepEqual([none.id, none.name, none.total, none.have.length, none.missing.length, none.state], ['latin', 'Latin', 52, 0, 52, 'None']);
  const half = S.coverage(range(0x41, 0x5a), S.SCRIPTS[0]);
  assert.deepEqual([half.total, half.have.length, half.missing.length, half.state], [52, 26, 26, 'Partial']);
  assert.equal(half.missing[0], 0x61);
  const full = S.coverage(new Set(range(0x41, 0x5a).concat(range(0x61, 0x7a), [0x20, 0x31])), 'latin');
  assert.deepEqual([full.have.length, full.missing.length, full.state], [52, 0, 'Complete']);
  assert.equal(S.coverage(new Set(), 'nope'), null);
});

test('coverage accepts arrays and Sets and does not change the script', function () {
  const before = S.SCRIPTS[1].chars.length;
  const a = S.coverage([0x0410, 0x0430, 0x0411], 'cyrillic');
  const b = S.coverage(new Set([0x0410, 0x0430, 0x0411]), 'cyrillic');
  assert.equal(a.have.length, 3);
  assert.equal(b.have.length, 3);
  assert.equal(a.missing.length, 63);
  assert.equal(a.state, 'Partial');
  assert.equal(S.SCRIPTS[1].chars.length, before);
});

test('list: one row per script in order', function () {
  const rows = S.list(new Set(range(0x41, 0x5a).concat(range(0x61, 0x7a))));
  assert.equal(rows.length, 12);
  assert.deepEqual(rows.map(function (r) { return r.id; }), S.SCRIPTS.map(function (s) { return s.id; }));
  assert.equal(rows[0].state, 'Complete');
  assert.equal(rows[1].state, 'None');
  assert.equal(rows[1].have.length, 0);
});

test('sample, textStats, preset and match', function () {
  assert.equal(S.sample('greek'), S.SCRIPTS[2].sample);
  assert.equal(S.sample('nope'), '');
  const latinOnly = new Set(range(0x41, 0x5a).concat(range(0x61, 0x7a), [0x2e]));
  const pangram = S.textStats(latinOnly, S.PRESETS[0].text);
  assert.deepEqual(pangram, { total: 28, have: 28, missing: 0 }); // 26 letters + T + .
  assert.equal(S.textStats(latinOnly, S.sample('cyrillic')).have, 1); // only the full stop
  const cyr = S.textStats(new Set(range(0x41, 0x5a)), S.sample('cyrillic'));
  assert.equal(cyr.have, 0);
  assert.ok(cyr.total > 20 && cyr.missing === cyr.total);
  assert.equal(S.textStats(latinOnly, '').total, 0);
  assert.equal(S.preset('numbers').text, '0123456789');
  assert.equal(S.preset('nope'), null);
  assert.equal(S.PRESETS.length, 4);
  assert.deepEqual(S.match('0123456789'), { kind: 'preset', id: 'numbers', label: 'Numbers' });
  assert.deepEqual(S.match(S.sample('kana')), { kind: 'script', id: 'kana', label: 'Kana' });
  assert.equal(S.match('Handgloves'), null);
  assert.equal(S.match(''), null);
});

test('textChars: different non-space code points in first-seen order', function () {
  assert.deepEqual(S.textChars('aab b\u00e9'), [0x61, 0x62, 0xe9]);
  assert.deepEqual(S.textChars('  '), []);
  assert.deepEqual(S.textChars(null), []);
  const pangram = S.PRESETS[0].text;
  const letters = S.textChars(pangram).filter(function (cp) { return cp >= 0x61 && cp <= 0x7a; });
  assert.equal(letters.length, 26);
});
