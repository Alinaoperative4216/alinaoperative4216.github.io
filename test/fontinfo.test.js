const test = require('node:test');
const assert = require('node:assert/strict');
const FontInfo = require('../js/fontinfo.js');

test('LICENCES lists the known licences with names, URLs and words', () => {
  assert.ok(Array.isArray(FontInfo.LICENCES));
  assert.ok(FontInfo.LICENCES.length >= 12);
  const ids = new Set();
  for (const entry of FontInfo.LICENCES) {
    assert.match(entry.id, /^[a-z0-9-]+$/);
    assert.ok(!ids.has(entry.id), 'unique id ' + entry.id);
    ids.add(entry.id);
    assert.ok(entry.name.length > 2);
    assert.match(entry.url, /^https:\/\//);
    assert.ok(Array.isArray(entry.words) && entry.words.length > 0);
  }
  assert.equal(FontInfo.UNKNOWN.id, 'unknown');
  assert.equal(FontInfo.UNKNOWN.name, 'Unknown License');
  assert.equal(FontInfo.UNKNOWN.url, '');
});

test('licenceType finds OFL, Apache, MIT and the GNU licences', () => {
  const ofl = FontInfo.licenceType('This Font Software is licensed under the SIL Open Font License, Version 1.1.', '', '');
  assert.deepEqual(ofl, { id: 'ofl', name: 'SIL Open Font License 1.1', url: 'https://openfontlicense.org/' });
  assert.equal(FontInfo.licenceType('Released under the OFL 1.1', '', '').id, 'ofl');
  assert.equal(FontInfo.licenceType('Apache License, Version 2.0', '', '').id, 'apache');
  assert.equal(FontInfo.licenceType('Licensed under the Apache License', '', '').name, 'Apache License 2.0');
  assert.equal(FontInfo.licenceType('MIT', '', '').id, 'mit');
  assert.equal(FontInfo.licenceType('MIT License', '', '').name, 'MIT License');
  assert.equal(FontInfo.licenceType('M.I.T. style terms', '', '').id, 'mit');
  assert.equal(FontInfo.licenceType('GNU General Public License v2', '', '').id, 'gpl');
  assert.equal(FontInfo.licenceType('GPLv3', '', '').id, 'gpl');
  assert.equal(FontInfo.licenceType('GNU Lesser General Public License', '', '').id, 'lgpl');
  assert.equal(FontInfo.licenceType('LGPL', '', '').id, 'lgpl');
  assert.equal(FontInfo.licenceType('GNU General Public License, with font exception', '', '').id, 'gpl-font');
  assert.equal(FontInfo.licenceType('Ubuntu Font Licence 1.0', '', '').id, 'ufl');
  assert.equal(FontInfo.licenceType('Bitstream Vera Fonts', '', '').id, 'bitstream');
  assert.equal(FontInfo.licenceType('This font is freeware.', '', '').id, 'freeware');
  assert.equal(FontInfo.licenceType('Released into the Public Domain.', '', '').id, 'public-domain');
});

test('licenceType finds the Creative Commons licences in the right order', () => {
  assert.equal(FontInfo.licenceType('CC-BY-SA 3.0', '', '').id, 'cc-by-sa');
  assert.equal(FontInfo.licenceType('Creative Commons Attribution-ShareAlike 4.0', '', '').name, 'Creative Commons Attribution ShareAlike');
  assert.equal(FontInfo.licenceType('CC-BY 4.0', '', '').id, 'cc-by');
  assert.equal(FontInfo.licenceType('Creative Commons Attribution 4.0', '', '').id, 'cc-by');
  assert.equal(FontInfo.licenceType('CC0 1.0 Universal', '', '').id, 'cc0');
  assert.equal(FontInfo.licenceType('https://creativecommons.org/publicdomain/zero/1.0/', '', '').id, 'cc0');
});

test('licenceType returns null without text and Unknown License for other text', () => {
  assert.equal(FontInfo.licenceType('', '', ''), null);
  assert.equal(FontInfo.licenceType('   ', null, undefined), null);
  const unknown = FontInfo.licenceType('All rights reserved.', '', '');
  assert.deepEqual(unknown, { id: 'unknown', name: 'Unknown License', url: '' });
  assert.equal(FontInfo.licenceType('You may not permit this font to be modified.', '', '').id, 'unknown');
  const withUrl = FontInfo.licenceType('All rights reserved. See https://example.com/licence.', '', '');
  assert.equal(withUrl.id, 'unknown');
  assert.equal(withUrl.url, 'https://example.com/licence');
});

test('licenceType reads the copyright notice and the licence URL too', () => {
  assert.equal(FontInfo.licenceType('', 'Copyright 2024, released under the Apache License.', '').id, 'apache');
  const byUrl = FontInfo.licenceType('', '', 'https://scripts.sil.org/OFL');
  assert.equal(byUrl.id, 'ofl');
  assert.equal(byUrl.url, 'https://openfontlicense.org/');
  const fromText = FontInfo.licenceType('MIT License. See https://example.org/terms for more.', '', '');
  assert.equal(fromText.id, 'mit');
  assert.equal(fromText.url, 'https://opensource.org/license/mit');
  const unknownUrl = FontInfo.licenceType('', '', 'https://example.org/licence.txt');
  assert.equal(unknownUrl.id, 'unknown');
  assert.equal(unknownUrl.url, 'https://example.org/licence.txt');
});

test('firstUrl finds the first URL and drops trailing punctuation', () => {
  assert.equal(FontInfo.firstUrl('See http://example.com/a.txt. Or https://x.test/b'), 'http://example.com/a.txt');
  assert.equal(FontInfo.firstUrl('(https://example.org/open-font-license)'), 'https://example.org/open-font-license');
  assert.equal(FontInfo.firstUrl('no link here'), '');
  assert.equal(FontInfo.firstUrl(''), '');
  assert.equal(FontInfo.firstUrl(null), '');
});

test('embedding names the OS/2 embedding level and its notes', () => {
  assert.equal(FontInfo.embedding(0), 'Installable embedding');
  assert.equal(FontInfo.embedding(2), 'Restricted license embedding');
  assert.equal(FontInfo.embedding(4), 'Preview & print embedding');
  assert.equal(FontInfo.embedding(8), 'Editable embedding');
  assert.equal(FontInfo.embedding(8 | 0x0100), 'Editable embedding; no subsetting');
  assert.equal(FontInfo.embedding(4 | 0x0200), 'Preview & print embedding; bitmap embedding only');
  assert.equal(FontInfo.embedding(4 | 8), 'Editable embedding', 'the least restrictive bit wins');
  assert.equal(FontInfo.embedding(2 | 4), 'Preview & print embedding');
  assert.equal(FontInfo.embedding(0x0100), 'Installable embedding', 'no subsetting needs preview or editable');
  assert.equal(FontInfo.embedding(null), '');
  assert.equal(FontInfo.embedding(undefined), '');
  assert.equal(FontInfo.embedding('x'), '');
  assert.equal(FontInfo.embedding(-1), '');
});

test('familyKind names the PANOSE family kind', () => {
  assert.equal(FontInfo.familyKind([0, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'Any');
  assert.equal(FontInfo.familyKind([1, 0]), 'No Fit');
  assert.equal(FontInfo.familyKind([2, 0, 0, 0, 0, 0, 0, 0, 0, 0]), 'Text and Display');
  assert.equal(FontInfo.familyKind([3]), 'Script');
  assert.equal(FontInfo.familyKind([4]), 'Decorative');
  assert.equal(FontInfo.familyKind([5]), 'Pictorial');
  assert.equal(FontInfo.familyKind([9]), '');
  assert.equal(FontInfo.familyKind([]), '');
  assert.equal(FontInfo.familyKind(null), '');
  assert.equal(FontInfo.familyKind(undefined), '');
});
