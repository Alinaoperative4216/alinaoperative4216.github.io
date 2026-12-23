const test = require('node:test');
const assert = require('node:assert/strict');
const Style = require('../js/style.js');

test('style cleanHex: accepts three and six digits, with or without #, and refuses the rest', () => {
  assert.equal(Style.cleanHex('#2563EB'), '#2563eb');
  assert.equal(Style.cleanHex('2563eb'), '#2563eb');
  assert.equal(Style.cleanHex(' #ABC '), '#aabbcc');
  assert.equal(Style.cleanHex('#a1b2c3'), '#a1b2c3');
  assert.equal(Style.cleanHex('#12345'), null);
  assert.equal(Style.cleanHex('red'), null);
  assert.equal(Style.cleanHex('#gggggg'), null);
  assert.equal(Style.cleanHex(''), null);
  assert.equal(Style.cleanHex(null), null);
  assert.equal(Style.cleanHex(123), null);
});

test('style contrastInk: dark ink on a light accent, white ink on a dark one', () => {
  assert.equal(Style.contrastInk('#ffffff'), Style.contrastInk('#ffff00'), 'both light');
  assert.equal(Style.contrastInk('#ffffff'), '#161412');
  assert.equal(Style.contrastInk('#facc15'), '#161412', 'yellow');
  assert.equal(Style.contrastInk('#000000'), '#ffffff');
  assert.equal(Style.contrastInk('#2563eb'), '#ffffff', 'blue');
  assert.equal(Style.contrastInk('#c2185b'), '#ffffff', 'pink');
  assert.equal(Style.contrastInk('#c2185b'), Style.contrastInk('#0f766e'), 'dark accents share white ink');
  assert.ok(Style.luminance('#ffffff') > 0.99);
  assert.equal(Style.luminance('#000000'), 0);
  assert.ok(Style.luminance('#facc15') > 0.45 && Style.luminance('#2563eb') < 0.45);
  assert.equal(Style.luminance('nope'), 0);
});

test('style soft: alpha 0x1f on a light theme and 0x26 on a dark one', () => {
  assert.equal(Style.soft('#2563eb', false), '#2563eb1f');
  assert.equal(Style.soft('#2563eb', true), '#2563eb26');
  assert.equal(Style.soft('#ABC', true), '#aabbcc26');
  assert.equal(Style.soft('nope', true), null);
});

test('style appearanceFrom: keeps valid values and falls back on bad ones', () => {
  assert.deepEqual(Style.appearanceFrom({ accent: '#2563EB', font: 'serif' }), { accent: '#2563eb', font: 'serif' });
  assert.deepEqual(Style.appearanceFrom({ accent: 'blue', font: 'comic' }), { accent: null, font: 'default' });
  assert.deepEqual(Style.appearanceFrom(null), { accent: null, font: 'default' });
  assert.deepEqual(Style.appearanceFrom('text'), { accent: null, font: 'default' });
  assert.deepEqual(Style.appearanceFrom({ font: 'mono' }), { accent: null, font: 'mono' });
});

test('style fonts and accents', () => {
  assert.equal(Style.ACCENTS.length, 6);
  for (const a of Style.ACCENTS) assert.equal(Style.cleanHex(a), a, a + ' is a clean hex');
  assert.equal(new Set(Style.ACCENTS).size, 6);
  assert.equal(Style.UI_FONTS.length, 3);
  assert.equal(Style.fontStack('default'), '');
  assert.ok(Style.fontStack('serif').indexOf('Georgia') === 0);
  assert.ok(Style.fontStack('mono').indexOf('monospace') > 0);
  assert.equal(Style.fontStack('nope'), '');
});
