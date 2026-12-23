const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Spacing = require('../js/spacing.js');

function sampleFont() {
  const font = Model.createFont({ family: 'Space Sample' });
  Model.setAdvance(font, 65, 600); // A
  Model.setAdvance(font, 86, 600); // V
  Model.setAdvance(font, 87, 560); // W
  return font;
}

test('kernFor reads a pair and returns 0 when there is none', () => {
  const font = sampleFont();
  assert.equal(Spacing.kernFor(font, 'A', 'V'), 0);
  font.kerning.push({ left: 'A', right: 'V', value: -60 });
  assert.equal(Spacing.kernFor(font, 'A', 'V'), -60);
  assert.equal(Spacing.kernFor(font, 'V', 'A'), 0);
});

test('setKern adds, changes and removes pairs; clamps the value', () => {
  const font = sampleFont();
  assert.equal(Spacing.setKern(font, 'A', 'V', -60), -60);
  assert.deepEqual(font.kerning, [{ left: 'A', right: 'V', value: -60 }]);
  assert.equal(Spacing.setKern(font, 'A', 'V', -45), -45);
  assert.equal(font.kerning.length, 1, 'updated in place');
  assert.equal(font.kerning[0].value, -45);
  assert.equal(Spacing.setKern(font, 'V', 'A', 99999), Spacing.MAX_VALUE);
  assert.equal(font.kerning.length, 2);
  assert.equal(Spacing.setKern(font, 'A', 'V', 0), 0);
  assert.equal(font.kerning.length, 1, 'a value of 0 removes the pair');
  assert.equal(Spacing.setKern(font, 'A', 'nope', 10), null, 'a missing glyph is refused');
  assert.equal(font.kerning.length, 1);
});

test('setKern refuses new pairs when the pair table is full', () => {
  const font = sampleFont();
  for (let i = 0; i < Spacing.MAX_PAIRS; i++) {
    font.kerning.push({ left: 'A', right: 'V', value: 1 });
  }
  assert.equal(Spacing.setKern(font, 'V', 'A', 10), null);
  assert.equal(Spacing.setKern(font, 'A', 'V', 20), 20, 'an existing pair can still change');
});

test('layout places glyphs by advance and kerning', () => {
  const font = sampleFont();
  const plain = Spacing.layout(font, Spacing.textCps('AVW'));
  assert.equal(plain.items.length, 3);
  assert.deepEqual(plain.items.map((i) => [i.name, i.x, i.advance, i.kern]), [
    ['A', 0, 600, 0],
    ['V', 600, 600, 0],
    ['W', 1200, 560, 0]
  ]);
  assert.equal(plain.width, 1760);

  Spacing.setKern(font, 'A', 'V', -60);
  Spacing.setKern(font, 'V', 'W', 25);
  const kerned = Spacing.layout(font, Spacing.textCps('AVW'));
  assert.deepEqual(kerned.items.map((i) => [i.name, i.x, i.kern]), [
    ['A', 0, -60],
    ['V', 540, 25],
    ['W', 1165, 0]
  ]);
  assert.equal(kerned.width, 1165 + 560);
});

test('layout skips characters the font does not have', () => {
  const font = sampleFont();
  delete font.glyphs.A;
  const run = Spacing.layout(font, Spacing.textCps('A V'));
  assert.deepEqual(run.items.map((i) => i.cp), [32, 86]);
  assert.equal(run.items[0].x, 0);
  assert.equal(run.items[1].x, 300, 'after the space advance');
});

test('textCps reads plain characters and astral codepoints', () => {
  assert.deepEqual(Spacing.textCps('A✓'), [65, 0x2713]);
  assert.deepEqual(Spacing.textCps(''), []);
});
