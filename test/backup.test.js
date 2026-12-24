'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const B = require('../js/backup.js');

const TEXT = '{"format":"fontcraft.font","family":"B14 Test"}';
const INFO = { family: 'B14 Test', style: 'Regular', glyphs: 128, chars: 126 };

test('KEY and MAX', function () {
  assert.equal(B.KEY, 'fontcraft.backups.v1');
  assert.equal(B.MAX, 3);
});

test('create: entry fields from the text and the facts', function () {
  const e = B.create(TEXT, INFO, '2026-12-24T10:00:00.000Z', 'b1');
  assert.deepEqual(e, {
    id: 'b1', at: '2026-12-24T10:00:00.000Z', family: 'B14 Test', style: 'Regular',
    glyphs: 128, chars: 126, size: TEXT.length, text: TEXT
  });
  assert.equal(e.size, TEXT.length);
  assert.equal(B.create(TEXT, INFO, '', 'b1'), null);
  assert.equal(B.create(TEXT, INFO, '2026-12-24T10:00:00.000Z', ''), null);
  assert.equal(B.create('', INFO, '2026-12-24T10:00:00.000Z', 'b1'), null);
  const empty = B.create(TEXT, {}, '2026-12-24T10:00:00.000Z', 'b2');
  assert.deepEqual([empty.family, empty.style, empty.glyphs, empty.chars], ['', '', 0, 0]);
});

test('label: family and style, with fallbacks', function () {
  assert.equal(B.label({ family: 'B14 Test', style: 'Bold Italic' }), 'B14 Test \u00b7 Bold Italic');
  assert.equal(B.label({ family: 'Riviera', style: 'Regular' }), 'Riviera \u00b7 Regular');
  assert.equal(B.label({ family: '', style: '' }), 'Untitled font \u00b7 Regular');
  assert.equal(B.label(null), 'Untitled font \u00b7 Regular');
});

test('clean: text or array, bad entries dropped, numbers and strings cut', function () {
  const good = { id: 'a', at: '2026-12-24T10:00:00Z', family: 'Fam', style: 'Bold', glyphs: '12', chars: 9, size: -5, text: '{"a":1}' };
  const list = B.clean(JSON.stringify([good, null, { id: 'x', at: '', text: 't' }, { id: 'y', at: 'now' }, { id: 'z', at: 'now', text: '' }, 'nope']));
  assert.equal(list.length, 1);
  assert.deepEqual(list[0], { id: 'a', at: '2026-12-24T10:00:00Z', family: 'Fam', style: 'Bold', glyphs: 12, chars: 9, size: 0, text: '{"a":1}' });
  assert.deepEqual(B.clean(null), []);
  assert.deepEqual(B.clean('not json'), []);
  assert.deepEqual(B.clean('{"a":1}'), []);
  assert.deepEqual(B.clean(42), []);
  assert.equal(B.clean([{ id: 'a', at: 'now', text: 'x' }, { id: 'a', at: 'later', text: 'y' }]).length, 1);
  assert.equal(B.clean([{ id: 'a', at: 'now', text: 'x' }])[0].at, 'now');
});

test('add: newest first, at most MAX, the oldest drops, a repeated id wins', function () {
  let list = [];
  for (let i = 1; i <= 4; i++) {
    const e = B.create('{"n":' + i + '}', { family: 'F', style: 'Regular', glyphs: i, chars: i }, '2026-12-24T10:0' + i + ':00Z', 'b' + i);
    list = B.add(list, e);
  }
  assert.deepEqual(list.map(function (e) { return e.id; }), ['b4', 'b3', 'b2']);
  assert.equal(list.length, B.MAX);
  const again = B.add(list, B.create('{"n":9}', { family: 'F2', style: 'Bold' }, '2026-12-24T11:00:00Z', 'b3'));
  assert.deepEqual(again.map(function (e) { return e.id; }), ['b3', 'b4', 'b2']);
  assert.equal(again[0].family, 'F2');
  assert.deepEqual(B.add(list, null).map(function (e) { return e.id; }), ['b4', 'b3', 'b2']);
  assert.equal(B.add([], B.create('{"n":1}', {}, 'now', 'solo'))[0].id, 'solo');
});

test('remove: drops the entry with the id and nothing else', function () {
  const list = ['a', 'b', 'c'].map(function (id) { return B.create('{"id":"' + id + '"}', { family: id }, 'now', id); });
  assert.deepEqual(B.remove(list, 'b').map(function (e) { return e.id; }), ['a', 'c']);
  assert.deepEqual(B.remove(list, 'zzz').map(function (e) { return e.id; }), ['a', 'b', 'c']);
  assert.deepEqual(B.remove(null, 'a'), []);
});
