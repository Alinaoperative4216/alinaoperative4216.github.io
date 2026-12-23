const test = require('node:test');
const assert = require('node:assert/strict');
const Palette = require('../js/palette.js');

const MENUS = [
  {
    label: 'File',
    items: [
      { label: 'Save', keys: 'Ctrl+S', cmd: 'save', hint: 'Save the project' },
      { label: 'Export specimen…', cmd: 'specimen', hint: 'Save a specimen sheet PNG' },
      { sep: true },
      { label: 'Export TTF', cmd: 'export-ttf', hint: 'Write a TrueType font' }
    ]
  },
  {
    label: 'Edit',
    items: [
      { label: 'Undo', keys: 'Ctrl+Z', cmd: 'undo', need: 'undo' },
      { label: 'Paste outline', cmd: 'paste-outline', need: 'clipboard', hint: 'Replace the outlines of this glyph' },
      { label: 'Copy outline', cmd: 'copy-outline', need: 'outline' }
    ]
  },
  {
    label: 'View',
    items: [
      { label: 'Zoom in', keys: 'Ctrl++', cmd: 'zoom-in' },
      { label: 'Languages…', cmd: 'languages', hint: 'Language coverage and missing glyphs' }
    ]
  }
];

const THEMES = [
  { id: 'system', name: 'System', note: 'Follow the computer' },
  { id: 'dracula', name: 'Dracula', note: 'Dracula' }
];

test('palette build: one entry per command and per theme, no separators', () => {
  const items = Palette.build(MENUS, THEMES);
  assert.equal(items.length, 10);
  assert.deepEqual(items.slice(0, 3).map(function (i) { return i.cmd; }), ['save', 'specimen', 'export-ttf']);
  const undo = items.find(function (i) { return i.cmd === 'undo'; });
  assert.deepEqual(undo, { cmd: 'undo', label: 'Undo', menu: 'Edit', keys: 'Ctrl+Z', hint: '', need: 'undo' });
  const copy = items.find(function (i) { return i.cmd === 'copy-outline'; });
  assert.equal(copy.need, 'outline');
  const theme = items.find(function (i) { return i.cmd === 'theme:dracula'; });
  assert.deepEqual(theme, { cmd: 'theme:dracula', label: 'Theme: Dracula', menu: 'Appearance', keys: '', hint: 'Dracula', need: '' });
  assert.deepEqual(Palette.build(null, null), []);
});

test('palette filter: an empty query keeps the whole list in order', () => {
  const items = Palette.build(MENUS, THEMES);
  const all = Palette.filter(items, '');
  assert.deepEqual(all.map(function (i) { return i.cmd; }), items.map(function (i) { return i.cmd; }));
  assert.deepEqual(Palette.filter(items, '   ').length, items.length);
  assert.notEqual(Palette.filter(items, ''), items, 'a copy, not the same array');
  assert.deepEqual(Palette.filter(null, 'save'), []);
});

test('palette filter: matches labels, ranks label starts first and is case-insensitive', () => {
  const items = Palette.build(MENUS, THEMES);
  const out = Palette.filter(items, 'SAVE');
  assert.ok(out.length >= 2);
  assert.equal(out[0].cmd, 'save', 'Save comes before commands that only name save in a hint');
  assert.ok(out.some(function (i) { return i.cmd === 'specimen'; }), 'Export specimen matches through its hint');

  const exp = Palette.filter(items, 'export');
  assert.deepEqual(exp.map(function (i) { return i.cmd; }), ['specimen', 'export-ttf'],
    'both labels start with export, so the menu order stays');
  const exportTtf = Palette.filter(items, 'export ttf');
  assert.deepEqual(exportTtf.map(function (i) { return i.cmd; }), ['export-ttf'],
    'every word must match: the specimen sheet does not name TTF');

  const zoom = Palette.filter(items, 'zoom');
  assert.equal(zoom[0].cmd, 'zoom-in');
  assert.equal(Palette.filter(items, 'zzz').length, 0);
});

test('palette filter: every word must match, across label, menu, hint and keys', () => {
  const items = Palette.build(MENUS, THEMES);
  const one = Palette.filter(items, 'copy edit');
  assert.deepEqual(one.map(function (i) { return i.cmd; }), ['copy-outline']);
  const two = Palette.filter(items, 'theme dracula');
  assert.deepEqual(two.map(function (i) { return i.cmd; }), ['theme:dracula']);
  const key = Palette.filter(items, 'ctrl++');
  assert.deepEqual(key.map(function (i) { return i.cmd; }), ['zoom-in']);
  const menuOnly = Palette.filter(items, 'view languages');
  assert.deepEqual(menuOnly.map(function (i) { return i.cmd; }), ['languages']);
  assert.deepEqual(Palette.filter(items, 'copy save'), []);
});

test('palette step: moves through enabled entries, wraps, and skips disabled ones', () => {
  const list = [
    { cmd: 'a' }, { cmd: 'b', disabled: true }, { cmd: 'c' }, { cmd: 'd' }
  ];
  assert.equal(Palette.step(list, -1, 1), 0, 'from nothing, down picks the first');
  assert.equal(Palette.step(list, -1, -1), 3, 'from nothing, up picks the last');
  assert.equal(Palette.step(list, 0, 1), 2, 'skips the disabled entry');
  assert.equal(Palette.step(list, 2, 1), 3);
  assert.equal(Palette.step(list, 3, 1), 0, 'wraps down');
  assert.equal(Palette.step(list, 0, -1), 3, 'wraps up');
  assert.equal(Palette.step(list, 2, -1), 0, 'skips the disabled entry upward');

  const allOff = [{ disabled: true }, { disabled: true }];
  assert.equal(Palette.step(allOff, -1, 1), -1);
  assert.equal(Palette.step([], -1, 1), -1);
  assert.equal(Palette.step(null, 0, 1), -1);
  const singleDisabled = [{ disabled: true }];
  assert.equal(Palette.step(singleDisabled, -1, 1), -1);
});
