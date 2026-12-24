'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const P = require('../js/preflight.js');

const LABELS = ['Names', 'Designer and licence', 'Outlines', 'Kerning', 'Source font', 'Project size'];

function states(report) {
  const o = {};
  report.rows.forEach(function (r) { o[r.id] = r.state; });
  return o;
}

const HEALTHY = {
  family: 'B14 Test', style: 'Regular', designer: 'Grace Hopper', licence: 'MIT',
  glyphs: { notdef: {}, A: {}, space: {} }, kerning: [{ left: 'A', right: 'V', value: -40 }]
};

test('GLYPH_LIMIT and the healthy project: all checks pass', function () {
  assert.equal(P.GLYPH_LIMIT, 1024);
  const r = P.run(HEALTHY, { chars: 126, outlined: 126, source: null });
  assert.deepEqual(r.rows.map(function (x) { return x.label; }), LABELS);
  assert.deepEqual(states(r), { names: 'ok', credit: 'ok', outlines: 'ok', kerning: 'ok', source: 'ok', size: 'ok' });
  assert.deepEqual(r.counts, { ok: 6, note: 0, warn: 0 });
  assert.equal(r.summary, 'Preflight: 6 ok. All checks pass. Ready to export.');
  assert.equal(r.rows[0].text, 'Family "B14 Test", style "Regular".');
  assert.equal(r.rows[1].text, 'Designer Grace Hopper, licence MIT.');
  assert.equal(r.rows[2].text, '126 of 126 characters have outlines.');
  assert.equal(r.rows[3].text, '1 kerning pair in this project.');
  assert.equal(r.rows[4].text, 'No source font: every glyph is in the project.');
  assert.equal(r.rows[5].text, '3 glyphs in the project (limit 1024).');
});

test('blank font: two warnings and two notes', function () {
  const font = { family: 'Untitled font', style: '', designer: '', licence: '', glyphs: { notdef: {} }, kerning: [] };
  const r = P.run(font, { chars: 0, outlined: 0, source: null });
  assert.deepEqual(states(r), { names: 'warn', credit: 'note', outlines: 'warn', kerning: 'note', source: 'ok', size: 'ok' });
  assert.deepEqual(r.counts, { ok: 2, note: 2, warn: 2 });
  assert.equal(r.summary, 'Preflight: 2 ok, 2 notes, 2 warnings. Fix the warnings before export.');
  assert.equal(r.rows[0].text, 'The family name is empty or Untitled font. Pick a real family name before export.');
  assert.equal(r.rows[1].text, 'No designer or licence yet; the exported font does not name them.');
  assert.equal(r.rows[2].text, 'No character has outlines yet. Draw a glyph or import a font first.');
  assert.equal(r.rows[3].text, 'No kerning pairs yet.');
  assert.equal(r.rows[0].state, 'warn');
});

test('run works with no font and no context', function () {
  const r = P.run();
  assert.equal(r.rows.length, 6);
  assert.equal(states(r).names, 'warn');
  assert.equal(states(r).outlines, 'warn');
  assert.equal(states(r).source, 'ok');
  assert.equal(P.run({}, {}).rows[2].text, 'No character has outlines yet. Draw a glyph or import a font first.');
});

test('source font: connected, not connected and a bare link', function () {
  const ok = P.run(HEALTHY, { chars: 3, outlined: 2, source: { state: 'connected', file: 'b14.ttf', glyphs: 288 } });
  assert.equal(states(ok).source, 'ok');
  assert.equal(ok.rows[4].text, 'Connected: b14.ttf, 288 glyphs. Its characters count and merge on export.');
  const off = P.run(HEALTHY, { chars: 3, outlined: 2, source: { state: 'off', file: 'b14.ttf', glyphs: 288 } });
  assert.equal(states(off).source, 'warn');
  assert.equal(off.rows[4].text, 'Not connected in this browser: b14.ttf (288 glyphs). Import the file again to merge its glyphs on export.');
  const bare = P.run(Object.assign({}, HEALTHY, { source: { key: 'k', file: 'x.ttf', glyphs: 9 } }), { chars: 3, outlined: 2 });
  assert.equal(states(bare).source, 'warn');
  assert.equal(bare.rows[4].text, 'The link to the source font is not connected in this browser. Import the file again to merge its glyphs on export.');
  const nofile = P.run(HEALTHY, { chars: 3, outlined: 2, source: { state: 'connected', file: '', glyphs: 5 } });
  assert.equal(nofile.rows[4].text, 'Connected: source font, 5 glyphs. Its characters count and merge on export.');
});

test('notes only: optional notes and a ready summary', function () {
  const font = { family: 'Solo', style: 'Bold Italic', designer: 'Ada', licence: '', glyphs: { A: {} }, kerning: [] };
  const r = P.run(font, { chars: 4, outlined: 3, source: null });
  assert.deepEqual(states(r), { names: 'ok', credit: 'note', outlines: 'ok', kerning: 'note', source: 'ok', size: 'ok' });
  assert.equal(r.rows[0].text, 'Family "Solo", style "Bold Italic".');
  assert.equal(r.rows[1].text, 'No licence yet; the exported font does not name one.');
  assert.equal(r.rows[2].text, '3 of 4 characters have outlines.');
  assert.equal(r.summary, 'Preflight: 4 ok, 2 notes. Ready to export; the notes are optional.');
  const one = P.run(Object.assign({}, font, { kerning: [{ left: 'A', right: 'V', value: -10 }] }), { chars: 1, outlined: 1, source: null });
  assert.equal(one.summary, 'Preflight: 5 ok, 1 note. Ready to export; the note is optional.');
  const designer = P.run(Object.assign({}, font, { designer: '', licence: 'OFL' }), { chars: 1, outlined: 1 });
  assert.equal(designer.rows[1].text, 'No designer yet; the exported font does not name one.');
});

test('project size: a note near the limit, and the ctx limit is used', function () {
  const glyphs = {};
  for (let i = 0; i < 820; i++) glyphs['g' + i] = {};
  const r = P.run({ family: 'Big', style: 'Regular', glyphs: glyphs, kerning: [] }, { chars: 820, outlined: 800, limit: 1024 });
  assert.equal(states(r).size, 'note');
  assert.equal(r.rows[5].text, '820 glyphs in the project; the limit is 1024.');
  const small = P.run({ family: 'Big', style: 'Regular', glyphs: { a: {}, b: {}, c: {} }, kerning: [] }, { chars: 3, outlined: 3, limit: 100 });
  assert.equal(small.rows[5].state, 'ok');
  assert.equal(small.rows[5].text, '3 glyphs in the project (limit 100).');
  const edge = P.run({ family: 'Big', style: 'Regular', glyphs: { a: {}, b: {}, c: {}, d: {}, e: {} }, kerning: [] }, { chars: 5, outlined: 5, limit: 6 });
  assert.equal(edge.rows[5].state, 'note');
});
