const test = require('node:test');
const assert = require('node:assert/strict');
const Classify = require('../js/classify.js');

const BOX = [{ x: 60, y: 0, on: true }, { x: 60, y: 700, on: true }, { x: 540, y: 700, on: true }, { x: 540, y: 0, on: true }];

function glyph(cp, advance, outlined) {
  return { cp: cp, advance: advance, contours: outlined === false ? [] : [BOX.map(function (n) { return Object.assign({}, n); })] };
}

function fontWith(items, upm) {
  const glyphs = { notdef: { cp: null, advance: 600, contours: [] }, space: { cp: 32, advance: 300, contours: [BOX.map(function (n) { return Object.assign({}, n); })] } };
  items.forEach(function (g) { glyphs[String(g.cp)] = g; });
  return { family: 'Test', style: 'Regular', unitsPerEm: upm || 1000, glyphs: glyphs };
}

test('classify weightOf: style words map to the OpenType weight classes', () => {
  assert.deepEqual(Classify.weightOf('Regular'), { name: 'Regular', value: 400 });
  assert.deepEqual(Classify.weightOf('Bold'), { name: 'Bold', value: 700 });
  assert.deepEqual(Classify.weightOf('Bold Italic'), { name: 'Bold', value: 700 });
  assert.deepEqual(Classify.weightOf('Semi Bold'), { name: 'Semi Bold', value: 600 });
  assert.deepEqual(Classify.weightOf('SemiBold'), { name: 'Semi Bold', value: 600 });
  assert.deepEqual(Classify.weightOf('Demi Bold Italic'), { name: 'Semi Bold', value: 600 });
  assert.deepEqual(Classify.weightOf('Extra Light'), { name: 'Extra Light', value: 200 });
  assert.deepEqual(Classify.weightOf('ExtraLight Oblique'), { name: 'Extra Light', value: 200 });
  assert.deepEqual(Classify.weightOf('Extra Bold'), { name: 'Extra Bold', value: 800 });
  assert.deepEqual(Classify.weightOf('Ultra Bold'), { name: 'Extra Bold', value: 800 });
  assert.deepEqual(Classify.weightOf('Thin'), { name: 'Thin', value: 100 });
  assert.deepEqual(Classify.weightOf('Light'), { name: 'Light', value: 300 });
  assert.deepEqual(Classify.weightOf('Medium'), { name: 'Medium', value: 500 });
  assert.deepEqual(Classify.weightOf('Black'), { name: 'Black', value: 900 });
  assert.deepEqual(Classify.weightOf('Heavy'), { name: 'Black', value: 900 });
  assert.deepEqual(Classify.weightOf('Book'), { name: 'Regular', value: 400 }, 'Book is not a weight word here');
  assert.deepEqual(Classify.weightOf(''), { name: 'Regular', value: 400 });
  assert.deepEqual(Classify.weightOf(null), { name: 'Regular', value: 400 });
});

test('classify weightOf: a numeric class is used when no weight word is present', () => {
  assert.deepEqual(Classify.weightOf('700'), { name: 'Bold', value: 700 });
  assert.deepEqual(Classify.weightOf('Text 300'), { name: 'Light', value: 300 });
  assert.deepEqual(Classify.weightOf('w600'), { name: 'Semi Bold', value: 600 });
  assert.deepEqual(Classify.weightOf('Weight 900 Italic'), { name: 'Black', value: 900 });
  assert.deepEqual(Classify.weightOf('Bold 300'), { name: 'Bold', value: 700 }, 'a weight word wins over a number');
  assert.deepEqual(Classify.weightOf('500'), { name: 'Medium', value: 500 });
});

test('classify slantOf: Italic, Oblique or Upright from the style name', () => {
  assert.equal(Classify.slantOf('Regular'), 'Upright');
  assert.equal(Classify.slantOf('Bold Italic'), 'Italic');
  assert.equal(Classify.slantOf('Italic'), 'Italic');
  assert.equal(Classify.slantOf('Oblique'), 'Oblique');
  assert.equal(Classify.slantOf('Bold Oblique'), 'Oblique');
  assert.equal(Classify.slantOf('Italic Oblique'), 'Italic', 'Italic is named first');
  assert.equal(Classify.slantOf(''), 'Upright');
  assert.equal(Classify.slantOf(null), 'Upright');
});

test('classify advanceStats: only outlined characters (33 and up) with an advance count', () => {
  const font = fontWith([glyph(65, 600), glyph(66, 600), glyph(67, 400, false), glyph(68, 0), glyph(69, 500)]);
  const s = Classify.advanceStats(font);
  assert.equal(s.count, 3, 'space, empty C and zero-advance D are left out');
  assert.equal(s.avgAdvance, 567);
  assert.equal(s.minAdvance, 500);
  assert.equal(s.maxAdvance, 600);
  assert.equal(s.ratio, 0.567);
  assert.deepEqual(Classify.advanceStats(null), { count: 0, avgAdvance: 0, minAdvance: 0, maxAdvance: 0, ratio: 0 });
  assert.equal(Classify.advanceStats(fontWith([], 2048)).count, 0);
  // Units per em scale the ratio.
  const big = fontWith([glyph(65, 1000), glyph(66, 1000)], 2000);
  assert.equal(Classify.advanceStats(big).ratio, 0.5);
});

test('classify spacingOf: Monospace for one shared advance, Proportional for mixed advances', () => {
  const mono = fontWith([glyph(65, 600), glyph(66, 600), glyph(67, 601)]);
  assert.equal(Classify.spacingOf(mono), 'Monospace', 'one unit of difference still counts as one advance');
  const mixed = fontWith([glyph(65, 600), glyph(66, 520), glyph(67, 400)]);
  assert.equal(Classify.spacingOf(mixed), 'Proportional');
  assert.equal(Classify.spacingOf(fontWith([glyph(65, 600), glyph(66, 600, false)])), 'Unknown', 'one outlined character is not enough');
  assert.equal(Classify.spacingOf(fontWith([])), 'Unknown');
  assert.equal(Classify.spacingOf(null), 'Unknown');
});

test('classify widthOf: mean advance below 0.48 em is Condensed, above 0.78 em is Expanded', () => {
  assert.equal(Classify.widthOf(fontWith([glyph(65, 300), glyph(66, 320)])), 'Condensed');
  assert.equal(Classify.widthOf(fontWith([glyph(65, 470), glyph(66, 470)])), 'Condensed', '0.47 em');
  assert.equal(Classify.widthOf(fontWith([glyph(65, 480), glyph(66, 480)])), 'Normal', '0.48 em is the limit');
  assert.equal(Classify.widthOf(fontWith([glyph(65, 600), glyph(66, 520)])), 'Normal');
  assert.equal(Classify.widthOf(fontWith([glyph(65, 780), glyph(66, 780)])), 'Normal', '0.78 em is the limit');
  assert.equal(Classify.widthOf(fontWith([glyph(65, 800), glyph(66, 900)])), 'Expanded');
  assert.equal(Classify.widthOf(fontWith([glyph(65, 900)], 2048)), 'Condensed', 'ratio uses the font units per em');
  assert.equal(Classify.widthOf(fontWith([])), 'Unknown');
  assert.equal(Classify.widthOf(null), 'Unknown');
});

test('classify classify: the four categories and the advance facts together', () => {
  const font = fontWith([glyph(65, 600), glyph(66, 600)]);
  font.style = 'Bold Italic';
  const c = Classify.classify(font);
  assert.equal(c.weight, 'Bold');
  assert.equal(c.weightValue, 700);
  assert.equal(c.slant, 'Italic');
  assert.equal(c.spacing, 'Monospace');
  assert.equal(c.width, 'Normal');
  assert.deepEqual(c.stats, { count: 2, avgAdvance: 600, minAdvance: 600, maxAdvance: 600, ratio: 0.6 });
  const none = Classify.classify(null);
  assert.deepEqual([none.weight, none.weightValue, none.slant, none.spacing, none.width], ['Regular', 400, 'Upright', 'Unknown', 'Unknown']);
  assert.equal(Classify.classify({ style: 'Light', glyphs: {}, unitsPerEm: 1000 }).weight, 'Light');
});

test('classify names: full name and PostScript name', () => {
  assert.deepEqual(Classify.names({ family: 'Shift Test', style: 'Bold Italic' }), { fullName: 'Shift Test Bold Italic', postScriptName: 'ShiftTest-BoldItalic' });
  assert.deepEqual(Classify.names({ family: 'Shift Test', style: 'Regular' }), { fullName: 'Shift Test', postScriptName: 'ShiftTest-Regular' });
  assert.deepEqual(Classify.names({ family: 'B12 Test', style: 'SemiBold' }), { fullName: 'B12 Test SemiBold', postScriptName: 'B12Test-SemiBold' });
  assert.deepEqual(Classify.names({}), { fullName: 'Untitled font', postScriptName: 'Untitledfont-Regular' });
  assert.deepEqual(Classify.names({ family: 'A/B C!', style: 'Book 2' }), { fullName: 'A/B C! Book 2', postScriptName: 'ABC-Book2' });
  const long = Classify.names({ family: 'X'.repeat(70), style: 'Bold' });
  assert.equal(long.postScriptName.length, 63, 'PostScript names stop at 63 characters');
});
