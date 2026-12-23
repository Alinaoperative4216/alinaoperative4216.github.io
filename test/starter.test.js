const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Starter = require('../js/starter.js');

test('SETS: three starter sets with their codepoints', () => {
  assert.deepEqual(Starter.SETS.map((s) => s.id), ['caps', 'lowercase', 'numbers']);
  const byId = {};
  for (const set of Starter.SETS) {
    assert.ok(typeof set.name === 'string' && set.name.length > 0, set.id + ' name');
    assert.ok(typeof set.note === 'string' && set.note.length > 0, set.id + ' note');
    assert.ok(Array.isArray(set.cps) && set.cps.length > 0, set.id + ' cps');
    assert.equal(new Set(set.cps).size, set.cps.length, set.id + ' has no repeated code point');
    byId[set.id] = set;
  }
  assert.equal(new Set(Starter.SETS.map((s) => s.name)).size, 3, 'names differ');
  const caps = byId.caps.cps;
  assert.equal(caps.length, 27);
  assert.equal(caps[0], 65);
  assert.equal(caps[25], 90);
  assert.equal(caps[26], 32, 'ends with space');
  assert.ok(caps.includes(65) && caps.includes(90) && !caps.includes(97));
  const lower = byId.lowercase.cps;
  assert.equal(lower.length, 27);
  assert.equal(lower[0], 97);
  assert.equal(lower[25], 122);
  assert.equal(lower[26], 32);
  const numbers = byId.numbers.cps;
  assert.equal(numbers.length, 18);
  assert.deepEqual(numbers.slice(0, 10), [48, 49, 50, 51, 52, 53, 54, 55, 56, 57]);
  for (const ch of ['+', '-', '=', '.', ',', ':', '/', ' ']) assert.ok(numbers.includes(ch.codePointAt(0)), ch);
});

test('find returns a set or null', () => {
  assert.equal(Starter.find('caps').name, 'Caps first');
  assert.equal(Starter.find('numbers').id, 'numbers');
  assert.equal(Starter.find('blank'), null);
  assert.equal(Starter.find('nope'), null);
  assert.equal(Starter.find(''), null);
});

test('fontFor keeps only the set glyphs plus notdef', () => {
  const font = Starter.fontFor('caps');
  const names = Object.keys(font.glyphs);
  assert.equal(names.length, 28, '27 set glyphs + notdef');
  assert.ok(names.includes('notdef') && names.includes('A') && names.includes('Z') && names.includes('space'));
  assert.ok(!Model.glyphFor(font, 97), 'no lowercase a');
  assert.ok(!Model.glyphFor(font, 49), 'no digit 1');
  for (const name of names) assert.equal(font.glyphs[name].contours.length, 0, name + ' starts empty');
  assert.equal(Model.glyphFor(font, 65).advance, 600, 'A advance');
  assert.equal(Model.glyphFor(font, 32).advance, 300, 'space advance');
  // The font still cleans and serializes like any project.
  const clean = Model.cleanFont(font);
  assert.ok(clean);
  assert.equal(Object.keys(clean.glyphs).length, 28);
  assert.ok(Model.parseFont(Model.serializeFont(font)));
});

test('fontFor: numbers and lowercase sets, the family option and unknown ids', () => {
  const nums = Starter.fontFor('numbers');
  assert.equal(Object.keys(nums.glyphs).length, 19);
  assert.ok(Model.glyphFor(nums, 57) && !Model.glyphFor(nums, 65), 'digits only');
  const lower = Starter.fontFor('lowercase', { family: 'Demo Type' });
  assert.equal(lower.family, 'Demo Type');
  assert.equal(Object.keys(lower.glyphs).length, 28);
  assert.ok(Model.glyphFor(lower, 122) && !Model.glyphFor(lower, 90), 'a–z only');
  const blank = Starter.fontFor('blank');
  assert.equal(blank.family, 'Untitled font');
  assert.equal(Object.keys(blank.glyphs).length, 96, 'unknown id gives the plain blank font');
});

test('glyphCount counts the glyphs of a set without notdef', () => {
  assert.equal(Starter.glyphCount(Starter.find('caps')), 27);
  assert.equal(Starter.glyphCount(Starter.find('lowercase')), 27);
  assert.equal(Starter.glyphCount(Starter.find('numbers')), 18);
  assert.equal(Starter.glyphCount(null), 0);
  assert.equal(Starter.glyphCount({}), 0);
});
