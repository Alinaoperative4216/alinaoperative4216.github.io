const test = require('node:test');
const assert = require('node:assert/strict');
const Specimen = require('../js/specimen.js');

function range(a, b) {
  let s = '';
  for (let cp = a; cp <= b; cp++) s += String.fromCodePoint(cp);
  return s;
}
function cps(text) {
  return Array.from(text).map(function (ch) { return ch.codePointAt(0); });
}
// A simple fixed-width measure for layout tests: 0.5 em per character.
function measure(text, px) {
  return String(text).length * px * 0.5;
}
const BASIC = cps(range(65, 90) + range(97, 122) + range(48, 57) + '.,!?');

test('specimen cleanSample: single spaces, fallback, capitals and a length limit', () => {
  assert.equal(Specimen.cleanSample('  Hello   world  ', false), 'Hello world');
  assert.equal(Specimen.cleanSample('', false), 'Handgloves');
  assert.equal(Specimen.cleanSample(null, true), 'HANDGLOVES');
  assert.equal(Specimen.cleanSample('Type  is  fun', true), 'TYPE IS FUN');
  assert.equal(Specimen.cleanSample('x'.repeat(200), false).length, Specimen.MAX_SAMPLE);
  assert.equal(Specimen.DEFAULT_SAMPLE, 'Handgloves');
});

test('specimen fileName: family and style in a safe file name', () => {
  assert.equal(Specimen.fileName('Shift Test', 'Regular'), 'shift-test-specimen.png');
  assert.equal(Specimen.fileName('Shift Test', 'Bold Italic'), 'shift-test-bold-italic-specimen.png');
  assert.equal(Specimen.fileName('', ''), 'font-specimen.png');
  assert.equal(Specimen.fileName('  A/B  C!', 'regular'), 'a-b-c-specimen.png');
  assert.equal(Specimen.fileName('Font', 'Regular'), 'font-specimen.png');
});

test('specimen alphaGroups: A-Z, a-z, digits, punctuation, then other letters', () => {
  const all = cps(range(65, 90) + range(97, 122) + range(48, 57) + '.,!?áéñ€');
  const g = Specimen.alphaGroups(all);
  assert.equal(g.upper, range(65, 90));
  assert.equal(g.lower, range(97, 122));
  assert.equal(g.digits, range(48, 57));
  assert.equal(g.punct, '.,!?€', 'only the punctuation and symbols that are in the font, in the PUNCT order');
  assert.equal(g.extra, 'áéñ', 'other printable characters in code point order');
  // A small font has only what it has; controls and surrogates never show.
  const small = Specimen.alphaGroups(new Set([65, 66, 97, 48, 0x20, 0x7f, 0x0a, 0xd800, 0xe9]));
  assert.deepEqual(small, { upper: 'AB', lower: 'a', digits: '0', punct: '', extra: 'é' });
  assert.deepEqual(Specimen.alphaGroups(null), { upper: '', lower: '', digits: '', punct: '', extra: '' });
  // The punctuation order follows PUNCT, not the code points: '.' comes before '!'.
  const order = Specimen.alphaGroups(new Set(cps('!.,?')));
  assert.equal(order.punct, '.,!?');
});

test('specimen sheet: rows, order, credit and footer', () => {
  const sheet = Specimen.sheet({
    family: 'Shift Test', style: 'Regular', designer: 'Ada', licence: 'OFL 1.1',
    unitsPerEm: 1000, glyphCount: 96, cps: BASIC, sample: 'Handgloves', caps: false, measure: measure
  });
  assert.equal(sheet.width, Specimen.WIDTH);
  assert.equal(sheet.name, 'shift-test-specimen.png');
  assert.equal(sheet.sample, 'Handgloves');
  assert.deepEqual(sheet.sizes, Specimen.SIZES);
  assert.ok(sheet.height > 800 && sheet.height < 4000, 'a sensible sheet height: ' + sheet.height);

  const title = sheet.rows[0];
  assert.equal(title.kind, 'title');
  assert.equal(title.text, 'Shift Test');
  assert.equal(title.face, 'font');
  const meta = sheet.rows[1];
  assert.equal(meta.kind, 'meta');
  assert.equal(meta.text, 'Regular · 96 glyphs · 1000 units per em');
  const credit = sheet.rows[2];
  assert.equal(credit.kind, 'credit');
  assert.equal(credit.text, 'Designer: Ada · Licence: OFL 1.1');
  const last = sheet.rows[sheet.rows.length - 1];
  assert.equal(last.kind, 'footer');
  assert.equal(last.text, 'Made with FontCraft · 96 glyphs · 1000 units per em');

  // Alphabet block: 26 capitals, 26 small letters, digits + punctuation.
  const alpha = sheet.rows.filter(function (r) { return r.kind === 'alphabet'; });
  assert.deepEqual(alpha.map(function (r) { return r.text; }), [range(65, 90), range(97, 122), range(48, 57) + ' .,!?']); // wrap joins words with one space
  // Sample rows: one label per size and sample text at every size, in order.
  const sizes = sheet.rows.filter(function (r) { return r.kind === 'size'; }).map(function (r) { return Number(r.text); });
  assert.deepEqual(sizes, Specimen.SIZES);
  const sampleRows = sheet.rows.filter(function (r) { return r.kind === 'sample'; });
  assert.ok(sampleRows.length >= Specimen.SIZES.length);
  assert.equal(sampleRows[0].text, 'Handgloves');
  assert.equal(sampleRows[0].px, 14);
  assert.equal(sampleRows[sampleRows.length - 1].px, 100);
  // Sample rows are in size order.
  for (let i = 1; i < sampleRows.length; i++) assert.ok(sampleRows[i].px >= sampleRows[i - 1].px);

  // Baselines move down the page, and nothing rests on the edge.
  for (let i = 1; i < sheet.rows.length; i++) assert.ok(sheet.rows[i].y >= sheet.rows[i - 1].y, 'row ' + i + ' goes down');
  for (const r of sheet.rows) {
    assert.ok(r.y > 0 && r.y < sheet.height, r.kind + ' baseline on the sheet');
    assert.ok(r.x >= Specimen.MARGIN && r.x < sheet.width - Specimen.MARGIN, r.kind + ' starts inside the margins');
    if (r.kind === 'sample' || r.kind === 'alphabet') {
      assert.ok(r.x + measure(r.text, r.px) <= sheet.width - Specimen.MARGIN + 0.01, r.kind + ' line fits the column');
    }
  }
  // Rules: two without an alphabet block's start and end, three with it; all inside the margins.
  assert.equal(sheet.rules.length, 3);
  for (const rule of sheet.rules) {
    assert.equal(rule.x, Specimen.MARGIN);
    assert.equal(rule.w, Specimen.WIDTH - Specimen.MARGIN * 2);
    assert.ok(rule.y > 0 && rule.y < sheet.height);
  }
});

test('specimen sheet: caps, wrapping, empty fonts and defaults', () => {
  // Capitals and a long sample wrap on wide text (the 100 px line breaks).
  const wide = function (text, px) { return String(text).length * px * 0.9; };
  const longText = 'The quick brown fox jumps over the lazy dog again and again';
  const wrapped = Specimen.sheet({ family: 'F', style: 'Bold', glyphCount: 1, cps: [], sample: longText, caps: true, measure: wide });
  assert.equal(wrapped.sample, longText.toUpperCase());
  const hundred = wrapped.rows.filter(function (r) { return r.kind === 'sample' && r.px === 100; });
  assert.ok(hundred.length >= 2, 'the 100 px sample wraps to more than one line');
  for (const r of hundred) assert.ok(r.x + wide(r.text, r.px) <= Specimen.WIDTH - Specimen.MARGIN + 0.01);
  // No characters: no alphabet rows, no credits, two rules, default sample text.
  const bare = Specimen.sheet({});
  assert.equal(bare.rows.filter(function (r) { return r.kind === 'alphabet'; }).length, 0);
  assert.equal(bare.rows.filter(function (r) { return r.kind === 'credit'; }).length, 0);
  assert.equal(bare.rules.length, 2);
  assert.equal(bare.rows[0].text, 'Untitled font');
  assert.equal(bare.rows[1].text, 'Regular · 0 glyphs · 1000 units per em');
  assert.equal(bare.rows.filter(function (r) { return r.kind === 'sample'; })[0].text, 'Handgloves');
  assert.ok(bare.height < wrapped.height, 'a shorter sheet without the alphabet block');
  assert.equal(Specimen.sheet({ glyphCount: 1 }).rows[1].text, 'Regular · 1 glyph · 1000 units per em');
  assert.equal(Specimen.sheet({ style: 'Italic' }).name, 'untitled-font-italic-specimen.png');
});

test('specimen wrap: breaks at spaces and splits a word that is too wide', () => {
  const lines = Specimen.wrap('one two three', 20, 'font', '400', measure('one two', 20), measure);
  assert.deepEqual(lines, ['one two', 'three']);
  const split = Specimen.wrap('abcdefghij', 10, 'font', '400', 25, measure); // 5 chars per line at 0.5 em
  assert.deepEqual(split, ['abcde', 'fghij']);
  assert.deepEqual(Specimen.wrap('', 10, 'font', '400', 100, measure), ['']);
});
