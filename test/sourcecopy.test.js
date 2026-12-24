'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../js/sourcecopy.js');

test('Latin set: U+0020 up to U+2E7F, like FontWizard', function () {
  assert.equal(S.LATIN_START, 0x20);
  assert.equal(S.LATIN_END, 0x2e80);
  assert.equal(S.inLatin(0x1f), false);
  assert.equal(S.inLatin(0x20), true);
  assert.equal(S.inLatin(0x41), true);
  assert.equal(S.inLatin(0x7e), true);
  assert.equal(S.inLatin(0xe9), true);
  assert.equal(S.inLatin(0x430), true); // Cyrillic is below U+2E80 too
  assert.equal(S.inLatin(0x2e7f), true);
  assert.equal(S.inLatin(0x4e00), false);
  assert.equal(S.inLatin(0x2e80), false);
  assert.equal(S.inLatin(0x3000), false);
  assert.equal(S.inLatin(0x1f600), false);
});

test('plan, all characters: skips what is already in the project, drops bad code points', function () {
  const p = S.plan([0x20, 0x41, 0x42, 0x430, 0x3000, 0x41, 0x0a, 0x7f], [0x41], { mode: 'all' });
  assert.deepEqual(p.cps, [0x20, 0x42, 0x430, 0x3000]);
  assert.deepEqual(p.copy, [0x20, 0x42, 0x430, 0x3000]);
  assert.deepEqual([p.skipped, p.outside, p.invalid, p.full, p.extra], [1, 0, 2, false, 0]);
});

test('plan, all characters with replace: existing ones are copied too', function () {
  const p = S.plan([0x41, 0x42], new Set([0x41]), { mode: 'all', replace: true });
  assert.deepEqual(p.copy, [0x41, 0x42]);
  assert.equal(p.skipped, 0);
  const q = S.plan([0x41, 0x42], [0x41], { mode: 'all', replace: false });
  assert.deepEqual(q.copy, [0x42]);
  assert.equal(q.skipped, 1);
});

test('plan, Latin only: characters outside the Latin set are counted apart', function () {
  const cps = [0x20, 0x41, 0x430, 0x2e7f, 0x2e80, 0x4e00, 0x1f600];
  const p = S.plan(cps, [], { mode: 'latin' });
  assert.deepEqual(p.cps, [0x20, 0x41, 0x430, 0x2e7f]);
  assert.equal(p.outside, 3);
  assert.equal(p.skipped, 0);
  const all = S.plan(cps, [], { mode: 'all' });
  assert.equal(all.cps.length, 7);
  assert.equal(all.outside, 0);
  const missing = S.plan(cps, new Set([0x2e7f]), { mode: 'latin' });
  assert.deepEqual(missing.copy, [0x20, 0x41, 0x430]); // Cyrillic is below U+2E80
  assert.equal(missing.skipped, 1);
});

test('plan with a limit: only what fits is copied, the rest stays in the source', function () {
  const p = S.plan([0x44, 0x41, 0x43, 0x42], [], { mode: 'all', limit: 2 });
  assert.deepEqual(p.cps, [0x41, 0x42, 0x43, 0x44]);
  assert.deepEqual(p.copy, [0x41, 0x42]);
  assert.equal(p.full, true);
  assert.equal(p.extra, 2);
  const zero = S.plan([0x41, 0x42], [], { mode: 'all', limit: 0 });
  assert.deepEqual(zero.copy, []);
  assert.equal(zero.full, true);
  assert.equal(zero.extra, 2);
  const enough = S.plan([0x41, 0x42], [], { mode: 'all', limit: 2 });
  assert.equal(enough.full, false);
  assert.equal(enough.extra, 0);
  const noLimit = S.plan([0x41, 0x42], [], { mode: 'all' });
  assert.equal(noLimit.copy.length, 2);
  assert.equal(noLimit.full, false);
  const empty = S.plan([], [], { mode: 'all', limit: 5 });
  assert.deepEqual([empty.copy.length, empty.full, empty.extra], [0, false, 0]);
});

test('describe: counts, skipped, outside and full notes', function () {
  const p = S.plan([0x41, 0x42, 0x43, 0x3000, 0x4e00], [0x41], { mode: 'latin', limit: 1 });
  assert.deepEqual([p.copy.length, p.skipped, p.outside, p.full, p.extra], [1, 1, 2, true, 1]);
  assert.equal(S.describe(p), '1 character will be copied (1 already in this project; 2 outside the Latin set; 1 left in the source font because the project is full).');
  const ready = S.plan([0x41, 0x42, 0x43], [], { mode: 'all', limit: 10 });
  assert.equal(S.describe(ready), '3 characters will be copied.');
  const nothing = S.plan([0x41], [0x41], { mode: 'all' });
  assert.equal(S.describe(nothing), 'Nothing to copy (1 already in this project).');
  assert.equal(S.describe(S.plan([], [], { mode: 'all' })), 'Nothing to copy.');
});
