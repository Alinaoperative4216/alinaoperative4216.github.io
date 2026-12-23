const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const TTF = require('../js/ttf.js');
const Sfnt = require('../js/sfnt.js');

const TAGS = ['OS/2', 'cmap', 'glyf', 'head', 'hhea', 'hmtx', 'loca', 'maxp', 'name', 'post'];

function readDirectory(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const num = view.getUint16(4, false);
  const tables = {};
  const order = [];
  for (let i = 0; i < num; i++) {
    const r = 12 + 16 * i;
    const tag = String.fromCharCode(bytes[r], bytes[r + 1], bytes[r + 2], bytes[r + 3]);
    order.push(tag);
    tables[tag] = {
      checksum: view.getUint32(r + 4, false),
      offset: view.getUint32(r + 8, false),
      length: view.getUint32(r + 12, false)
    };
  }
  return { num, tables, order };
}

function wordSum(bytes, skipAt) {
  let sum = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    const w = ((bytes[i] << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0)) >>> 0;
    sum = (sum + (i === skipAt ? 0 : w)) >>> 0;
  }
  return sum >>> 0;
}

function sampleFont() {
  const font = Model.createFont({ family: 'Craft Sample', style: 'Bold' });
  font.designer = 'A. Designer';
  font.licence = 'SIL Open Font License, Version 1.1';
  Model.setAdvance(font, 65, 720);
  const A = Model.glyphFor(font, 65);
  A.contours.push(Model.rectangleContour(60, 0, 540, 700));
  A.contours.push(Model.ellipseContour(300, 300, 80, 120));
  Model.glyphFor(font, 66).contours.push([
    { x: 50, y: 0, on: true }, { x: 300, y: 650, on: false }, { x: 500, y: 0, on: true }
  ]);
  return font;
}

test('TTF container: 10 sorted tables, aligned, checksums, whole-file checksum', () => {
  const bytes = TTF.buildTTF(sampleFont(), { now: new Date(0) });
  const dir = readDirectory(bytes);
  assert.equal(dir.num, 10);
  assert.deepEqual(dir.order.slice().sort(), TAGS);
  assert.deepEqual(dir.order, TAGS.slice().sort(), 'directory is sorted by tag');
  for (const tag of dir.order) {
    const t = dir.tables[tag];
    assert.equal(t.offset % 4, 0, tag + ' offset is 4-byte aligned');
    assert.ok(t.offset + t.length <= bytes.length, tag + ' fits in the file');
    const data = bytes.subarray(t.offset, t.offset + t.length);
    if (tag === 'head') {
      const zeroed = data.slice();
      zeroed[8] = zeroed[9] = zeroed[10] = zeroed[11] = 0;
      assert.equal(TTF.tableChecksum(zeroed), t.checksum, 'head checksum is with checkSumAdjustment = 0');
    } else {
      assert.equal(TTF.tableChecksum(data), t.checksum, tag + ' checksum');
    }
  }
  assert.equal(wordSum(bytes, -1), 0xB1B0AFBA);
});

test('TTF head, hhea, maxp and post read back with the model values', () => {
  const font = sampleFont();
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const parsed = Sfnt.parse(bytes);
  assert.equal(parsed.unitsPerEm, 1000);
  assert.equal(parsed.ascender, font.ascender);
  assert.equal(parsed.descender, font.descender);
  assert.equal(parsed.glyphCount, 1 + Object.values(font.glyphs).filter((g) => g.cp !== null).length);
  assert.equal(parsed.family, 'Craft Sample');
  assert.equal(parsed.style, 'Bold');
  assert.equal(parsed.designer, 'A. Designer');
  assert.ok(parsed.licence.startsWith('SIL Open Font License'));
  assert.equal(parsed.bold, true);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const head = readDirectory(bytes).tables.head;
  assert.equal(view.getUint32(head.offset + 12, false), 0x5F0F3CF5, 'magic number');
  assert.equal(view.getInt16(head.offset + 50, false), 1, 'long loca');
  assert.equal(view.getUint32(head.offset + 24, false), 2082844800, 'created = 1970-01-01 in 1904 seconds');
  assert.equal(view.getUint32(head.offset + 32, false), 2082844800, 'modified');
  const post = readDirectory(bytes).tables.post;
  assert.equal(view.getUint32(post.offset, false), 0x00030000, 'post 3.0');
  const maxp = readDirectory(bytes).tables.maxp;
  assert.equal(view.getUint32(maxp.offset, false), 0x00010000);
});

test('TTF round trip: advances, cmap, empty glyphs, contours and curves', () => {
  const font = sampleFont();
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const back = Sfnt.parse(bytes);
  assert.equal(back.gidForCp(32) > 0, true, 'space is mapped');
  assert.equal(back.advance(back.gidForCp(32)), 300);
  assert.equal(back.contours(back.gidForCp(32)).length, 0, 'space has no outline');
  assert.equal(back.gidForCp(0x4E00), 0, 'unmapped codepoint -> .notdef');
  const gidA = back.gidForCp(65);
  assert.equal(back.advance(gidA), 720);
  const A = Model.glyphFor(font, 65);
  assert.deepEqual(back.contours(gidA), A.contours);
  assert.deepEqual(back.glyphHeader(gidA).xMin, Model.glyphBounds(A).xMin);
  const gidB = back.gidForCp(66);
  assert.deepEqual(back.contours(gidB), [Model.glyphFor(font, 66).contours[0]]);
  // loca is non-decreasing
  const loca = readDirectory(bytes).tables.loca;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let prev = 0;
  for (let i = 0; i <= back.glyphCount; i++) {
    const v = view.getUint32(loca.offset + 4 * i, false);
    assert.ok(v >= prev);
    prev = v;
  }
});

test('TTF export is deterministic with a fixed time and does not change the font', () => {
  const font = sampleFont();
  const before = JSON.stringify(font);
  const a = TTF.buildTTF(font, { now: new Date(0) });
  const b = TTF.buildTTF(font, { now: new Date(0) });
  assert.deepEqual(Array.from(a), Array.from(b));
  assert.equal(JSON.stringify(font), before);
});

test('TTF export: single counter-clockwise contour is reversed, clockwise is kept', () => {
  const font = Model.createFont();
  const ccw = [{ x: 100, y: 100, on: true }, { x: 400, y: 100, on: true }, { x: 100, y: 500, on: true }];
  const B = Model.glyphFor(font, 66);
  B.contours.push(ccw);
  assert.ok(TTF.signedArea(B.contours[0]) > 0);
  const C = Model.glyphFor(font, 67);
  C.contours.push(Model.rectangleContour(0, 0, 100, 100));
  // Two contours: no automatic reversal (a hole must stay as drawn).
  const D = Model.glyphFor(font, 68);
  D.contours.push(ccw);
  D.contours.push(Model.rectangleContour(150, 150, 200, 200));
  const back = Sfnt.parse(TTF.buildTTF(font, { now: new Date(0) }));
  assert.ok(TTF.signedArea(back.contours(back.gidForCp(66))[0]) < 0, 'B is now clockwise');
  assert.ok(TTF.signedArea(back.contours(back.gidForCp(67))[0]) < 0, 'C stays clockwise');
  assert.ok(TTF.signedArea(back.contours(back.gidForCp(68))[0]) > 0, 'D keeps both directions');
});

test('TTF names: long family is cut, postscript name is ASCII, empty designer/licence are left out', () => {
  const font = Model.createFont({ family: 'A very long family name that goes past the sixty-four character limit of the name table for sure', style: 'Italic' });
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const back = Sfnt.parse(bytes);
  assert.ok(back.family.length >= 60 && back.family.length <= 64, 'long family cut to 64: ' + back.family.length);
  assert.match(back.postScriptName, /^[A-Za-z0-9]+$/);
  assert.ok(back.postScriptName.length <= 63);
  assert.equal(back.designer, '');
  assert.equal(back.licence, '');
  assert.equal(back.italic, true);
});

test('TTF cmap: format 4 for a small font, format 12 when a codepoint is above the BMP', () => {
  const small = Model.createFont();
  const smallBack = Sfnt.parse(TTF.buildTTF(small, { now: new Date(0) }));
  assert.equal(smallBack.cmap.format, 4);
  const font = Model.createFont();
  const emoji = Model.addGlyph(font, 0x1F600);
  emoji.contours.push(Model.rectangleContour(0, 0, 500, 500));
  const back = Sfnt.parse(TTF.buildTTF(font, { now: new Date(0) }));
  assert.equal(back.cmap.format, 12);
  assert.equal(back.gidForCp(0x1F600), back.glyphCount - 1);
  assert.deepEqual(back.contours(back.gidForCp(0x1F600))[0], Model.rectangleContour(0, 0, 500, 500));
  assert.ok(back.gidForCp(65) > 0, 'BMP glyphs still mapped');
});

test('TTF long format 4 is dropped, format 12 carries a big scattered map', () => {
  // 9000 scattered BMP codepoints -> more segments than format 4's 16-bit length can hold.
  const font = { format: 'fontcraft.font', family: 'Big Map', style: 'Regular', unitsPerEm: 1000, ascender: 800, descender: -200, capHeight: 700, xHeight: 500, glyphs: {} };
  for (let i = 0; i < 9000; i++) {
    const cp = 0x0100 + i * 2;
    font.glyphs['u' + cp] = { name: 'u' + cp, cp: cp, advance: 600, contours: [] };
  }
  const back = Sfnt.parse(TTF.buildTTF(font, { now: new Date(0) }));
  assert.equal(back.glyphCount, 9001, '.notdef plus the 9000 glyphs');
  assert.equal(back.cmap.format, 12, 'format 12 only');
  assert.equal(back.cmap.codepoints.length, 9000);
  assert.equal(back.gidForCp(0x0100 + 8999 * 2), 9000);
});

test('TTF: an empty font still builds', () => {
  const font = { format: 'fontcraft.font', family: 'Blank', style: 'Regular', unitsPerEm: 1000, ascender: 800, descender: -200, capHeight: 700, xHeight: 500, glyphs: { notdef: Model.createGlyph(null) } };
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const back = Sfnt.parse(bytes);
  assert.equal(back.glyphCount, 1);
  assert.equal(back.cmap.codepoints.length, 0);
});

test('TTF from a source font: keeps glyph order, replaces edited glyphs, adds new ones', () => {
  const font = sampleFont();
  const sourceBytes = TTF.buildTTF(font, { now: new Date(0) });
  const source = Sfnt.parse(sourceBytes);
  const overlay = Model.cleanFont({
    format: 'fontcraft.font',
    family: 'Craft Sample',
    style: 'Bold',
    designer: 'A. Designer',
    licence: 'OFL',
    unitsPerEm: 1000,
    ascender: font.ascender,
    descender: font.descender,
    capHeight: font.capHeight,
    xHeight: font.xHeight,
    glyphs: {},
    source: { key: source.key, file: 'CraftSample.ttf', format: 'truetype', glyphs: source.glyphCount }
  });
  const gidA = source.gidForCp(65);
  const A = Object.assign(Model.createGlyph(65, source.advance(gidA)), { contours: source.contours(gidA) });
  A.contours[0][0].x += 40;
  A.advance = 700;
  overlay.glyphs[A.name] = A;
  const snow = Model.createGlyph(0x2603, 800);
  snow.contours.push(Model.rectangleContour(10, 0, 400, 400));
  overlay.glyphs[snow.name] = snow;
  const bytes = TTF.buildTTF(overlay, { source, now: new Date(0) });
  const back = Sfnt.parse(bytes);
  assert.equal(back.glyphCount, source.glyphCount + 1);
  assert.equal(back.gidForCp(65), gidA, 'edited glyph keeps its glyph index');
  assert.equal(back.advance(gidA), 700);
  assert.deepEqual(back.contours(gidA), A.contours);
  assert.deepEqual(back.contours(back.gidForCp(66)), source.contours(source.gidForCp(66)), 'other glyphs are unchanged');
  assert.equal(back.gidForCp(0x2603), source.glyphCount, 'new glyph is appended');
  assert.deepEqual(back.contours(back.gidForCp(0x2603))[0], snow.contours[0]);
  assert.equal(back.unitsPerEm, 1000);
  assert.equal(back.licence, 'OFL');
});

test('TTF kern table: version 0, format 0, pairs in glyph-id order', () => {
  const font = sampleFont();
  font.kerning = [
    { left: 'V', right: 'A', value: 40 },
    { left: 'A', right: 'V', value: -60 },
    { left: 'T', right: 'o', value: -30 },
    { left: 'A', right: 'X', value: 0 }
  ];
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const dir = readDirectory(bytes);
  assert.equal(dir.num, 12, 'ten tables plus kern and GPOS');
  assert.ok(dir.tables.kern);
  const parse = Sfnt.parse(bytes);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const k = dir.tables.kern;
  assert.equal(view.getUint16(k.offset, false), 0, 'kern version');
  assert.equal(view.getUint16(k.offset + 2, false), 1, 'one subtable');
  assert.equal(view.getUint16(k.offset + 6, false), 14 + 3 * 6, 'subtable length');
  assert.equal(view.getUint16(k.offset + 8, false), 0x0001, 'coverage: format 0, horizontal');
  assert.equal(view.getUint16(k.offset + 10, false), 3, 'three pairs (the 0 pair is dropped)');
  const gids = {
    AV: [parse.gidForCp(65), parse.gidForCp(86)],
    VA: [parse.gidForCp(86), parse.gidForCp(65)],
    To: [parse.gidForCp(84), parse.gidForCp(111)]
  };
  const expected = Object.values(gids).map(([l, r]) => ({ key: l * 65536 + r, l, r })).sort((a, b) => a.key - b.key);
  const values = { AV: -60, VA: 40, To: -30 };
  for (let i = 0; i < 3; i++) {
    const o = k.offset + 18 + i * 6;
    assert.equal(view.getUint16(o, false), expected[i].l, 'left glyph id, sorted');
    assert.equal(view.getUint16(o + 2, false), expected[i].r, 'right glyph id, sorted');
    const name = Object.keys(gids).find((key) => gids[key][0] === expected[i].l && gids[key][1] === expected[i].r);
    assert.equal(view.getInt16(o + 4, false), values[name], name + ' value');
  }
});

test('TTF kern table: a pair on an unknown glyph is skipped and an empty list writes no table', () => {
  const font = sampleFont();
  font.kerning = [{ left: 'A', right: 'nope', value: -50 }];
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const dir = readDirectory(bytes);
  assert.equal(dir.num, 10, 'no usable pair: no kern table and no GPOS table');
  assert.equal(dir.tables.kern, undefined);
  assert.equal(dir.tables.GPOS, undefined);
  const plain = Model.createFont({ family: 'No Kern' });
  assert.equal(readDirectory(TTF.buildTTF(plain, { now: new Date(0) })).num, 10);
});

/* Minimal GPOS reader for the tests: scripts, features, lookup 0 subtable 0
 * (PairPos format 1 or 2) and the kerning value for a pair of glyph ids. */
function readGPOS(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const dir = readDirectory(bytes);
  const base = dir.tables.GPOS.offset;
  const u16 = (o) => view.getUint16(base + o, false);
  const i16 = (o) => view.getInt16(base + o, false);
  const tagAt = (o) => String.fromCharCode(bytes[base + o], bytes[base + o + 1], bytes[base + o + 2], bytes[base + o + 3]);
  const out = { version: view.getUint32(base, false), scripts: [], features: [], lookupType: 0, lookupFlag: 0, subCount: 0 };
  const scriptOff = u16(4);
  const featureOff = u16(6);
  const lookupOff = u16(8);
  const scriptCount = u16(scriptOff);
  for (let i = 0; i < scriptCount; i++) {
    const o = scriptOff + 2 + 6 * i;
    out.scripts.push({ tag: tagAt(o), off: scriptOff + u16(o + 4) });
  }
  // Default LangSys of the first script.
  const st = out.scripts[0].off;
  const ls = st + u16(st);
  out.langSys = { lookupOrder: u16(ls), required: u16(ls + 2), features: [] };
  for (let i = 0, n = u16(ls + 4); i < n; i++) out.langSys.features.push(u16(ls + 6 + 2 * i));
  for (let i = 0, n = u16(featureOff); i < n; i++) {
    const o = featureOff + 2 + 6 * i;
    const f = featureOff + u16(o + 4);
    const lookups = [];
    for (let k = 0, m = u16(f + 2); k < m; k++) lookups.push(u16(f + 4 + 2 * k));
    out.features.push({ tag: tagAt(o), params: u16(f), lookups: lookups });
  }
  const lk = lookupOff + u16(lookupOff + 2);
  out.lookupType = u16(lk);
  out.lookupFlag = u16(lk + 2);
  out.subCount = u16(lk + 4);
  const sub = lk + u16(lk + 6);
  out.format = u16(sub);
  out.valueFormat1 = u16(sub + 4);
  out.valueFormat2 = u16(sub + 6);
  const coverage = function (rel) {
    const b = sub + rel;
    const fmt = u16(b);
    const list = [];
    if (fmt === 1) {
      for (let i = 0, n = u16(b + 2); i < n; i++) list.push(u16(b + 4 + 2 * i));
    } else {
      for (let i = 0, n = u16(b + 2); i < n; i++) {
        const o = b + 4 + 6 * i;
        for (let g = u16(o); g <= u16(o + 2); g++) list.push(g);
      }
    }
    return list;
  };
  const classDef = function (rel) {
    const b = sub + rel;
    const map = new Map();
    const fmt = u16(b);
    if (fmt === 1) {
      const start = u16(b + 2);
      for (let i = 0, n = u16(b + 4); i < n; i++) map.set(start + i, u16(b + 6 + 2 * i));
    } else {
      for (let i = 0, n = u16(b + 2); i < n; i++) {
        const o = b + 4 + 6 * i;
        for (let g = u16(o); g <= u16(o + 2); g++) map.set(g, u16(o + 4));
      }
    }
    return map;
  };
  out.coverage = coverage(u16(sub + 2));
  if (out.format === 1) {
    out.pairSets = [];
    for (let i = 0, n = u16(sub + 8); i < n; i++) out.pairSets.push(sub + u16(sub + 10 + 2 * i));
  } else {
    out.classDef1 = classDef(u16(sub + 8));
    out.classDef2 = classDef(u16(sub + 10));
    out.class1Count = u16(sub + 12);
    out.class2Count = u16(sub + 14);
    out.matrixAt = sub + 16;
  }
  out.at = sub;
  out.kern = function (left, right) {
    if (!out.coverage.includes(left)) return 0;
    if (out.format === 1) {
      const set = out.pairSets[out.coverage.indexOf(left)];
      for (let i = 0, n = u16(set); i < n; i++) {
        if (u16(set + 2 + 4 * i) === right) return i16(set + 4 + 4 * i);
      }
      return 0;
    }
    const c1 = out.classDef1.get(left) || 0;
    const c2 = out.classDef2.get(right) || 0;
    return view.getInt16(base + out.matrixAt + (c1 * out.class2Count + c2) * 2, false);
  };
  return out;
}

test('GPOS: a kern feature is written next to the legacy kern table', () => {
  const font = sampleFont();
  font.kerning = [
    { left: 'V', right: 'A', value: 40 },
    { left: 'A', right: 'V', value: -60 },
    { left: 'A', right: 'X', value: 0 },
    { left: 'A', right: 'nope', value: -70 }
  ];
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const dir = readDirectory(bytes);
  assert.equal(dir.num, 12, 'ten tables plus kern and GPOS');
  assert.ok(dir.tables.kern && dir.tables.GPOS);
  const parse = Sfnt.parse(bytes);
  const g = readGPOS(bytes);
  assert.equal(g.version, 0x00010000, 'GPOS 1.0');
  assert.deepEqual(g.scripts.map((s) => s.tag), ['DFLT', 'latn']);
  assert.equal(g.langSys.required, 0xFFFF, 'no required feature');
  assert.deepEqual(g.langSys.features, [0]);
  assert.deepEqual(g.features.map((f) => f.tag), ['kern']);
  assert.deepEqual(g.features[0].lookups, [0]);
  assert.equal(g.lookupType, 2, 'PairPos');
  assert.equal(g.lookupFlag, 0);
  assert.equal(g.subCount, 1);
  assert.equal(g.valueFormat1, 0x0004, 'XAdvance only');
  assert.equal(g.valueFormat2, 0);
  assert.equal(g.format, 1, 'two pairs: pair-by-pair format');
  const a = parse.gidForCp(65), v = parse.gidForCp(86), x = parse.gidForCp(88);
  assert.deepEqual(g.coverage, [a, v].sort((m, n) => m - n));
  assert.equal(g.kern(a, v), -60);
  assert.equal(g.kern(v, a), 40);
  assert.equal(g.kern(a, x), 0, 'a 0 pair is not written');
  assert.equal(g.kern(v, v), 0, 'a pair that is not there is 0');
});

test('GPOS: shared rows and columns become pair classes (format 2)', () => {
  const font = sampleFont();
  font.kerning = [];
  for (const l of 'ABCDE') for (const r of 'VWXYZ') font.kerning.push({ left: l, right: r, value: -40 });
  font.kerning.push({ left: 'A', right: 'a', value: -10 });
  const bytes = TTF.buildTTF(font, { now: new Date(0) });
  const parse = Sfnt.parse(bytes);
  const g = readGPOS(bytes);
  assert.equal(g.format, 2, 'class-based subtable is smaller here');
  assert.equal(g.class1Count, 3, 'class 0 plus A and the B..E class');
  assert.equal(g.class2Count, 3, 'class 0 plus V..Z and a');
  const a = parse.gidForCp(65), b = parse.gidForCp(66), v = parse.gidForCp(86), z = parse.gidForCp(90), lowerA = parse.gidForCp(97);
  assert.equal(g.classDef1.get(a), 1);
  assert.equal(g.classDef1.get(b), 2);
  assert.equal(g.classDef1.get(parse.gidForCp(69)), 2, 'E shares the B class');
  assert.equal(g.classDef2.get(v), 1);
  assert.equal(g.classDef2.get(z), 1, 'Z shares the V class');
  assert.equal(g.classDef2.get(lowerA), 2);
  for (const l of 'ABCDE') {
    for (const r of 'VWXYZ') assert.equal(g.kern(parse.gidForCp(l.codePointAt(0)), parse.gidForCp(r.codePointAt(0))), -40, l + r);
  }
  assert.equal(g.kern(a, lowerA), -10);
  assert.equal(g.kern(b, lowerA), 0, 'B pairs with no a');
  assert.equal(g.kern(lowerA, v), 0, 'a is not a left glyph in any pair');
  // Every pair in the legacy kern table agrees with GPOS.
  const k = readDirectory(bytes).tables.kern;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = view.getUint16(k.offset + 10, false);
  assert.equal(n, 26);
  for (let i = 0; i < n; i++) {
    const o = k.offset + 18 + 6 * i;
    assert.equal(g.kern(view.getUint16(o, false), view.getUint16(o + 2, false)), view.getInt16(o + 4, false), 'pair ' + i + ' matches kern');
  }
});
