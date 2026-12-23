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

// ---- auto-spacing help (Build 8) ----

function shapeFont() {
  const font = Model.createFont({ family: 'Shape Sample' });
  Model.glyphFor(font, 65).contours.push(Model.rectangleContour(100, 0, 500, 700)); // A: advance 600, lsb 100, rsb 100
  Model.glyphFor(font, 66).contours.push(Model.rectangleContour(20, 0, 620, 700));  // B: advance 600, lsb 20, rsb -20
  return font;
}

test('sideBearings reads the side bearings of an outlined glyph and null for a plain one', () => {
  const font = shapeFont();
  assert.deepEqual(Spacing.sideBearings(Model.glyphFor(font, 65)), { lsb: 100, rsb: 100, width: 400 });
  assert.deepEqual(Spacing.sideBearings(Model.glyphFor(font, 66)), { lsb: 20, rsb: -20, width: 600 });
  assert.equal(Spacing.sideBearings(Model.glyphFor(font, 32)), null, 'space has no outline');
  assert.equal(Spacing.sideBearings(null), null);
});

test('bearingPresets scale with the em: 3%, 6% and 10%', () => {
  assert.deepEqual(Spacing.bearingPresets(1000), [
    { id: 'tight', label: 'Tight', value: 30 },
    { id: 'normal', label: 'Normal', value: 60 },
    { id: 'loose', label: 'Loose', value: 100 }
  ]);
  assert.deepEqual(Spacing.bearingPresets(2048).map((p) => p.value), [61, 123, 205]);
  assert.deepEqual(Spacing.bearingPresets(0).map((p) => p.value), [30, 60, 100], 'bad em falls back to 1000');
});

test('applyBearings sets the left and right side bearings of every outlined glyph', () => {
  const font = shapeFont();
  const spaceBefore = Model.glyphFor(font, 32).advance;
  const r = Spacing.applyBearings(font, 60, 60);
  assert.deepEqual(r, { glyphs: 2, left: 60, right: 60 });
  const A = Model.glyphFor(font, 65);
  const B = Model.glyphFor(font, 66);
  assert.deepEqual(Spacing.sideBearings(A), { lsb: 60, rsb: 60, width: 400 });
  assert.equal(A.advance, 520);
  assert.equal(Spacing.sideBearings(B).lsb, 60);
  assert.equal(Spacing.sideBearings(B).rsb, 60);
  assert.equal(B.advance, 720);
  assert.equal(Model.glyphFor(font, 32).advance, spaceBefore, 'the space glyph is left alone');
  assert.equal(font.glyphs.notdef.contours.length, 0, 'notdef is left alone');
  // A second press changes nothing.
  const before = Model.serializeFont(font);
  const again = Spacing.applyBearings(font, 60, 60);
  assert.equal(again.glyphs, 2);
  assert.equal(Model.serializeFont(font), before, 'idempotent');
  // Negative values clamp to 0.
  assert.equal(Spacing.applyBearings(font, -50, -1).left, 0);
  assert.equal(Spacing.sideBearings(Model.glyphFor(font, 65)).lsb, 0);
});

test('applyBearings does nothing in a font with no outlines', () => {
  const font = Model.createFont({ family: 'Blank' });
  const before = Model.serializeFont(font);
  assert.deepEqual(Spacing.applyBearings(font, 60, 60), { glyphs: 0, left: 60, right: 60 });
  assert.equal(Model.serializeFont(font), before);
});

test('equalSpacing gives every outlined glyph the average side bearing on both sides', () => {
  const font = shapeFont();
  // Side bearings: A 100/100, B 20/-20 -> average (100+100+20-20)/4 = 50.
  const r = Spacing.equalSpacing(font);
  assert.deepEqual(r, { glyphs: 2, value: 50 });
  const A = Model.glyphFor(font, 65);
  const B = Model.glyphFor(font, 66);
  assert.deepEqual(Spacing.sideBearings(A), { lsb: 50, rsb: 50, width: 400 });
  assert.equal(A.advance, 500);
  assert.deepEqual(Spacing.sideBearings(B), { lsb: 50, rsb: 50, width: 600 });
  assert.equal(B.advance, 700);
  const blank = Model.createFont({ family: 'Blank' });
  assert.deepEqual(Spacing.equalSpacing(blank), { glyphs: 0, value: 0 });
});

test('copySourceAdvances copies the advance of the same codepoint from the source font', () => {
  const font = shapeFont(); // A 600, B 600
  const advances = new Map([[65, 720], [66, 600]]);
  const source = {
    hasCp: (cp) => advances.has(cp),
    gidForCp: (cp) => (advances.has(cp) ? cp : 0),
    advance: (gid) => advances.get(gid)
  };
  const r = Spacing.copySourceAdvances(font, source);
  assert.deepEqual(r, { glyphs: 2, changed: 1 });
  assert.equal(Model.glyphFor(font, 65).advance, 720);
  assert.equal(Model.glyphFor(font, 66).advance, 600, 'same advance: unchanged');
  const again = Spacing.copySourceAdvances(font, source);
  assert.deepEqual(again, { glyphs: 2, changed: 0 });
  assert.deepEqual(Spacing.copySourceAdvances(font, null), { glyphs: 0, changed: 0 });
});
