const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const TTF = require('../js/ttf.js');
const Sfnt = require('../js/sfnt.js');
const Catalog = require('../js/craft-fonts.js');

// ---- tiny sfnt builder for fixture fonts (CFF and composite glyf) ----

function bytesOf(arr) { return Uint8Array.from(arr); }
function U16(v) { return [(v >> 8) & 255, v & 255]; }
function U32(v) { return [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255]; }
function concat(parts) {
  let len = 0;
  for (const p of parts) len += p.length;
  const out = new Uint8Array(len);
  let at = 0;
  for (const p of parts) { out.set(p, at); at += p.length; }
  return out;
}
function pad4(bytes) {
  const extra = (4 - (bytes.length % 4)) % 4;
  return extra ? concat([bytes, new Uint8Array(extra)]) : bytes;
}
function sum32(bytes) {
  let s = 0;
  for (let i = 0; i < bytes.length; i += 4) {
    s = (s + (((bytes[i] << 24) | ((bytes[i + 1] || 0) << 16) | ((bytes[i + 2] || 0) << 8) | (bytes[i + 3] || 0)) >>> 0)) >>> 0;
  }
  return s >>> 0;
}
function makeSfnt(version, tables) {
  const list = tables.slice().sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
  const n = list.length;
  let pow = 1, sel = 0;
  while (pow * 2 <= n) { pow *= 2; sel++; }
  const dir = [];
  let off = 12 + 16 * n;
  const dataParts = [];
  for (const [tag, data] of list) {
    const padded = pad4(data);
    dir.push(concat([bytesOf(Array.from(tag, (c) => c.charCodeAt(0))), U32(sum32(data)), U32(off), U32(data.length)]));
    dataParts.push(padded);
    off += padded.length;
  }
  const head = concat([U32(version), U16(n), U16(pow * 16), U16(sel), U16(n * 16 - pow * 16)]);
  return concat([head, ...dir, ...dataParts]);
}
function headTable(upm, locaLong) {
  const b = new Uint8Array(54);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, 0x00010000);
  dv.setUint32(12, 0x5F0F3CF5);
  dv.setUint16(18, upm);
  dv.setInt16(50, locaLong ? 1 : 0);
  return b;
}
function hheaTable(asc, desc, nHM) {
  const b = new Uint8Array(36);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, 0x00010000);
  dv.setInt16(4, asc);
  dv.setInt16(6, desc);
  dv.setUint16(34, nHM);
  return b;
}
function maxpTable(numGlyphs, cff) {
  const b = new Uint8Array(32);
  const dv = new DataView(b.buffer);
  dv.setUint32(0, cff ? 0x00005000 : 0x00010000);
  dv.setUint16(4, numGlyphs);
  return b;
}
function hmtxTable(metrics) {
  const parts = [];
  for (const [adv, lsb] of metrics) parts.push(U16(adv), U16(lsb & 0xFFFF));
  return concat(parts);
}
function cmap4Table(map) {
  const cps = Object.keys(map).map(Number).sort((a, b) => a - b);
  const segs = cps.map((cp) => ({ start: cp, end: cp, delta: (map[cp] - cp) & 0xFFFF }));
  segs.push({ start: 0xFFFF, end: 0xFFFF, delta: 1 });
  const n = segs.length;
  const ends = segs.flatMap((s) => U16(s.end));
  const starts = segs.flatMap((s) => U16(s.start));
  const deltas = segs.flatMap((s) => U16(s.delta));
  const ranges = segs.flatMap(() => U16(0));
  const len = 16 + 8 * n;
  const sub = concat([[0, 4], U16(len), U16(0), U16(n * 2), U16(2), U16(0), U16(0), ends, U16(0), starts, deltas, ranges]);
  return concat([U16(0), U16(2), U16(0), U16(3), U32(20), U16(3), U16(1), U32(20), sub]);
}
function encodeNum(v) {
  if (v >= -107 && v <= 107) return [v + 139];
  if (v >= 108 && v <= 1131) { const x = v - 108; return [247 + (x >> 8), x & 255]; }
  if (v >= -1131 && v <= -108) { const x = -v - 108; return [251 + (x >> 8), x & 255]; }
  throw new Error('encodeNum range');
}
function cffIndex(items) {
  if (!items.length) return U16(0);
  const parts = [U16(items.length), [1]];
  let off = 1;
  parts.push([off]);
  for (const it of items) { off += it.length; parts.push([off]); }
  for (const it of items) parts.push(it);
  return concat(parts);
}
/* A minimal CFF OTF: .notdef (empty) and A (a curved stem: rmoveto, rrcurveto). */
function makeCffFont() {
  const cs0 = [14];
  const cs1 = [].concat(
    encodeNum(100), encodeNum(0), [21],
    encodeNum(50), encodeNum(100), encodeNum(50), encodeNum(-100), encodeNum(150), encodeNum(0), [8],
    encodeNum(0), encodeNum(400), [5],
    [14]
  );
  const charStrings = cffIndex([cs0, cs1]);
  // Top DICT: CharStrings offset (longint) + operator 17
  const dictLen = 6;
  const headerLen = 4;
  const nameIndex = cffIndex([bytesOf(Array.from('Test', (c) => c.charCodeAt(0)))]);
  const topIndexLen = 2 + 1 + 2 + dictLen;
  const stringIndex = cffIndex([]);
  const gsubrIndex = cffIndex([]);
  const csOffset = headerLen + nameIndex.length + topIndexLen + stringIndex.length + gsubrIndex.length;
  const topDict = concat([[29], U32(csOffset), [17]]);
  const topIndex = concat([U16(1), [1, 1, 1 + dictLen], topDict]);
  const cff = concat([[1, 0, 4, 1], nameIndex, topIndex, stringIndex, gsubrIndex, charStrings]);
  return makeSfnt(0x4F54544F, [
    ['CFF ', cff],
    ['cmap', cmap4Table({ 65: 1 })],
    ['head', headTable(1000, true)],
    ['hhea', hheaTable(800, -200, 2)],
    ['hmtx', hmtxTable([[500, 0], [600, 10]])],
    ['maxp', maxpTable(2, true)]
  ]);
}
/* A TrueType font with a composite glyph: A is a square, B = A at (100, 200) scaled by 0.5. */
function makeCompositeFont() {
  const square = [0, 0, 300, 0, 300, 300, 0, 300];
  const pts = [[0, 0], [0, 300], [300, 300], [300, 0]];
  // simple glyph A: 1 contour, 4 on-curve points
  const simple = concat([
    U16(1), U16(0), U16(0), U16(300), U16(300),
    U16(3), U16(0),
    [0x01 | 0x02 | 0x04 | 0x10 | 0x20, 0x01 | 0x02 | 0x04 | 0x10, 0x01 | 0x02 | 0x04 | 0x10 | 0x20, 0x01 | 0x02 | 0x04 | 0x20],
    [300, 0, 300], // x deltas: p1 +300, p2 same, p3 same... p0 (0,0) is same/same; see flags below
    [0, 300, 0, 0]
  ]);
  // Build glyph A from the model writer instead, to avoid flag arithmetic mistakes.
  const viaModel = TTF.cleanContours([Model.rectangleContour(0, 0, 300, 300)], false);
  const simpleBytes = (function () {
    const g = { cp: 65, advance: 600, contours: viaModel };
    const tmp = TTF.buildTTF({ format: 'fontcraft.font', family: 'X', style: 'Regular', unitsPerEm: 1000, ascender: 800, descender: -200, capHeight: 700, xHeight: 500, glyphs: { A: { name: 'A', cp: 65, advance: 600, contours: viaModel }, notdef: Model.createGlyph(null) } }, { now: new Date(0) });
    const src = Sfnt.parse(tmp);
    return src.rawGlyph(src.gidForCp(65));
  })();
  // composite glyph B: one component = A, args XY words (100, 200), scale 0.5 (0x2000)
  const comp = concat([
    U16(0xFFFF), U16(0x0064), U16(0x00C8), U16(0x012C), U16(0x012C), // -1 contours, bounds dummy
    U16(0x000B), U16(1), // ARG_1_AND_2_ARE_WORDS | ARGS_ARE_XY_VALUES | WE_HAVE_A_SCALE, glyph 1
    U16(100), U16(200),
    U16(0x2000) // scale = 0.5
  ]);
  const glyphs = [new Uint8Array(0), simpleBytes, comp];
  const glyfParts = [];
  const loca = [];
  let off = 0;
  for (const g of glyphs) {
    loca.push(off);
    const padded = pad4(g);
    glyfParts.push(padded);
    off += padded.length;
  }
  loca.push(off);
  const locaBytes = concat(loca.map(U32));
  return makeSfnt(0x00010000, [
    ['cmap', cmap4Table({ 65: 1, 66: 2 })],
    ['glyf', concat(glyfParts)],
    ['head', headTable(1000, true)],
    ['hhea', hheaTable(800, -200, 3)],
    ['hmtx', hmtxTable([[500, 0], [600, 0], [700, 0]])],
    ['loca', locaBytes],
    ['maxp', maxpTable(3, false)]
  ]);
}

// ---- tests ----

test('Sfnt reads a TrueType font made by buildTTF (names, metrics, contours)', () => {
  const font = Model.createFont({ family: 'Read Me', style: 'Bold' });
  font.designer = 'Tester';
  font.licence = 'OFL';
  Model.setAdvance(font, 65, 650);
  Model.glyphFor(font, 65).contours.push(Model.rectangleContour(10, 20, 300, 500));
  Model.glyphFor(font, 65).contours.push(Model.ellipseContour(200, 250, 50, 80));
  const bytes = TTF.buildTTF(font, { now: new Date(1000) });
  const parsed = Sfnt.parse(bytes);
  assert.equal(parsed.outline, 'truetype');
  assert.equal(parsed.family, 'Read Me');
  assert.equal(parsed.style, 'Bold');
  assert.equal(parsed.designer, 'Tester');
  assert.equal(parsed.licence, 'OFL');
  assert.equal(parsed.unitsPerEm, 1000);
  assert.equal(parsed.glyphCount, 96);
  assert.equal(parsed.cmap.codepoints.length, 95);
  assert.equal(parsed.key, Sfnt.keyFor(bytes));
  assert.equal(parsed.size, bytes.length);
  const gid = parsed.gidForCp(65);
  assert.equal(parsed.advance(gid), 650);
  assert.equal(parsed.hasCp(65), true);
  assert.equal(parsed.hasCp(0x4E00), false);
  assert.deepEqual(parsed.contours(gid), Model.glyphFor(font, 65).contours);
  assert.equal(parsed.contours(gid), parsed.contours(gid), 'contours are cached');
  assert.equal(parsed.hasOutline(gid), true);
  assert.equal(parsed.hasOutline(parsed.gidForCp(32)), false);
});

test('Sfnt rejects bad input with clear messages', () => {
  assert.throws(() => Sfnt.parse(new Uint8Array(4)), /too short/);
  assert.throws(() => Sfnt.parse(new TextEncoder().encode('{"format":"fontcraft.font"}')), /not a TrueType or OpenType font/);
  assert.throws(() => Sfnt.parse(concat([bytesOf([0x74, 0x74, 0x63, 0x66]), new Uint8Array(20)])), /collections/);
  assert.throws(() => Sfnt.parse(concat([bytesOf([0x77, 0x4F, 0x46, 0x46]), new Uint8Array(20)])), /WOFF/);
  assert.throws(() => Sfnt.parse('not bytes'), /not bytes/);
});

test('Sfnt flattens a composite glyph with offset and scale', () => {
  const parsed = Sfnt.parse(makeCompositeFont());
  assert.equal(parsed.outline, 'truetype');
  assert.equal(parsed.glyphCount, 3);
  const A = parsed.contours(parsed.gidForCp(65));
  assert.deepEqual(A, [Model.rectangleContour(0, 0, 300, 300)]);
  const B = parsed.contours(parsed.gidForCp(66));
  // 0.5 scale + (100, 200): the square (0,0)-(300,300) becomes (100,200)-(250,350),
  // still clockwise with 4 on-curve nodes.
  assert.equal(B.length, 1);
  assert.deepEqual(B[0], [
    { x: 100, y: 200, on: true },
    { x: 100, y: 350, on: true },
    { x: 250, y: 350, on: true },
    { x: 250, y: 200, on: true }
  ]);
  assert.equal(parsed.advance(parsed.gidForCp(66)), 700);
});

test('Sfnt reads a CFF (.otf) font: charstrings become quadratic vector nodes', () => {
  const parsed = Sfnt.parse(makeCffFont());
  assert.equal(parsed.outline, 'cff');
  assert.equal(parsed.glyphCount, 2);
  assert.equal(parsed.gidForCp(65), 1);
  assert.equal(parsed.advance(1), 600);
  assert.equal(parsed.ascender, 800);
  assert.equal(parsed.descender, -200);
  assert.equal(parsed.capHeight, 700, 'fallback cap height 0.7 em when OS/2 is absent');
  assert.equal(parsed.xHeight, 500);
  const contours = parsed.contours(1);
  assert.equal(contours.length, 1);
  const nodes = contours[0];
  assert.equal(nodes[0].x, 100);
  assert.equal(nodes[0].y, 0);
  assert.equal(nodes[0].on, true);
  const last = nodes[nodes.length - 1];
  assert.deepEqual({ x: last.x, y: last.y, on: last.on }, { x: 350, y: 400, on: true }, 'curve ends at 350,0 then the line rises to 400');
  assert.ok(nodes.some((n) => n.on === false), 'the cubic stays a curve (off-curve controls)');
  // the curve rises inside its control box (cubic max near y = 44) and becomes a curve, not a straight line
  const offs = nodes.filter((n) => n.on === false);
  assert.ok(offs.length >= 1);
  const curveEnd = nodes.findIndex((n) => n.on && n.x === 350 && n.y === 0);
  assert.ok(curveEnd > 1, 'the curve ends on the baseline at x=350');
  const curve = nodes.slice(0, curveEnd + 1);
  const yMax = Math.max(...curve.map((n) => n.y));
  assert.ok(yMax > 25 && yMax <= 101, 'curve rises inside its control box: ' + yMax);
  assert.ok(curve.some((n) => n.on && n.x > 100 && n.x < 350 && n.y > 10), 'a curve midpoint is on the curve');
});

test('cubicToQuadratics keeps every cubic within the tolerance', () => {
  function evalCubic(p0, c1, c2, p3, t) {
    const u = 1 - t;
    return {
      x: u * u * u * p0[0] + 3 * u * u * t * c1[0] + 3 * u * t * t * c2[0] + t * t * t * p3[0],
      y: u * u * u * p0[1] + 3 * u * u * t * c1[1] + 3 * u * t * t * c2[1] + t * t * t * p3[1]
    };
  }
  const cubics = [
    [[0, 0], [0, 300], [400, 300], [400, 0]],
    [[10, 20], [500, 900], [-300, 700], [420, -100]],
    [[0, 0], [100, 0], [200, 0], [300, 0]]
  ];
  for (const [p0, c1, c2, p3] of cubics) {
    const quads = Sfnt.cubicToQuadratics(p0[0], p0[1], c1[0], c1[1], c2[0], c2[1], p3[0], p3[1], 0.25, []);
    assert.ok(quads.length >= 1);
    assert.deepEqual({ x: quads[quads.length - 1].x, y: quads[quads.length - 1].y }, { x: p3[0], y: p3[1] }, 'ends at p3');
    // Sample the quadratic chain densely and measure the nearest distance to the cubic.
    const chain = [];
    let start = { x: p0[0], y: p0[1] };
    for (const q of quads) {
      for (let s = 0; s <= 200; s++) {
        const u = s / 200;
        chain.push({
          x: (1 - u) * (1 - u) * start.x + 2 * (1 - u) * u * q.cx + u * u * q.x,
          y: (1 - u) * (1 - u) * start.y + 2 * (1 - u) * u * q.cy + u * u * q.y
        });
      }
      start = { x: q.x, y: q.y };
    }
    let maxErr = 0;
    for (let s = 0; s <= 200; s++) {
      const c = evalCubic(p0, c1, c2, p3, s / 200);
      let best = Infinity;
      for (const pt of chain) best = Math.min(best, Math.hypot(c.x - pt.x, c.y - pt.y));
      maxErr = Math.max(maxErr, best);
    }
    assert.ok(maxErr < 0.6, 'curve stays within the tolerance: ' + maxErr.toFixed(3));
  }
  assert.ok(Sfnt.cubicError(0, 0, 0, 300, 400, 300, 400, 0) > 0);
});

test('Craft Fonts catalog lists the 7 fonts of xoxide101/craft-fonts at a pinned commit', () => {
  assert.equal(Catalog.repo, 'xoxide101/craft-fonts');
  assert.match(Catalog.commit, /^[0-9a-f]{40}$/);
  assert.match(Catalog.rawBase, /^https:\/\/raw\.githubusercontent\.com\/xoxide101\/craft-fonts\/[0-9a-f]{40}\/$/);
  assert.equal(Catalog.fonts.length, 7);
  const families = new Set(Catalog.fonts.map((f) => f.family));
  for (const name of ['Shippori Mincho', 'BIZ UDMincho', 'BIZ UDPGothic', 'Noto Sans CJK SC', 'Noto Sans Arabic', 'Noto Sans Thai']) {
    assert.ok(families.has(name), name);
  }
  const files = new Set();
  for (const f of Catalog.fonts) {
    assert.match(f.file, /^fonts\/[a-z0-9-]+\/[A-Za-z0-9-]+\.(ttf|otf)$/);
    assert.ok(!files.has(f.file));
    files.add(f.file);
    assert.match(f.sha256, /^[0-9a-f]{64}$/);
    assert.match(f.licenceFile, /OFL\.txt$/);
    assert.equal(f.licence, 'OFL-1.1');
    assert.ok(f.bytes > 100000 && f.bytes < 20000000);
    assert.ok(f.used.length > 5);
    assert.equal(Catalog.urlFor(f), Catalog.rawBase + f.file);
    assert.equal(Catalog.labelFor(f), f.family + ' ' + f.style);
  }
  assert.equal(Catalog.fonts.filter((f) => f.family === 'BIZ UDPGothic').length, 2, 'Regular + Bold');
  assert.equal(Catalog.fonts.filter((f) => f.file.endsWith('.otf')).length, 1, 'Noto Sans CJK SC is the CFF .otf');
});

// ---- Build 16: extra name records and the OS/2 facts ----

function utf16be(s) {
  const b = [];
  for (const ch of s) b.push(...U16(ch.charCodeAt(0)));
  return b;
}
function makeNameTable(records) {
  const list = records.slice().sort((a, b) => a[0] - b[0]);
  const strings = list.map((r) => utf16be(r[1]));
  const recordsLen = 6 + list.length * 12;
  const parts = [U16(0), U16(list.length), U16(recordsLen)];
  let off = 0;
  for (let i = 0; i < list.length; i++) {
    parts.push(U16(3), U16(1), U16(0x0409), U16(list[i][0]), U16(strings[i].length), U16(off));
    off += strings[i].length;
  }
  for (const s of strings) parts.push(s);
  return bytesOf(parts.flat());
}
function tableOf(bytes, tag) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint16(4);
  for (let i = 0; i < n; i++) {
    const r = 12 + 16 * i;
    const t = String.fromCharCode(bytes[r], bytes[r + 1], bytes[r + 2], bytes[r + 3]);
    if (t !== tag) continue;
    const off = dv.getUint32(r + 8);
    const len = dv.getUint32(r + 12);
    return bytes.subarray(off, off + len);
  }
  return null;
}
function rebuildTables(bytes, changes) {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = dv.getUint16(4);
  const version = dv.getUint32(0);
  const list = [];
  for (let i = 0; i < n; i++) {
    const r = 12 + 16 * i;
    const tag = String.fromCharCode(bytes[r], bytes[r + 1], bytes[r + 2], bytes[r + 3]);
    const off = dv.getUint32(r + 8);
    const len = dv.getUint32(r + 12);
    list.push([tag, changes[tag] || bytes.subarray(off, off + len)]);
  }
  return makeSfnt(version, list);
}

test('Sfnt reads the extra name records and OS/2 facts of a font (Build 16)', () => {
  const base = TTF.buildTTF(Model.createFont({ family: 'Facts', style: 'Regular' }), { now: new Date(1000) });
  const plain = Sfnt.parse(base);
  assert.equal(plain.copyright, '');
  assert.equal(plain.description, '');
  assert.equal(plain.vendor, '');
  assert.equal(plain.vendorUrl, '');
  assert.equal(plain.designerUrl, '');
  assert.equal(plain.licenceUrl, '');
  assert.equal(plain.fsType, 0);
  assert.deepEqual(plain.panose, [0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(plain.vendorId, 'FCFT');

  const os2 = Uint8Array.from(tableOf(base, 'OS/2'));
  const ov = new DataView(os2.buffer);
  ov.setUint16(8, 8); // fsType: editable embedding
  os2[32] = 2; // PANOSE family kind: Text and Display
  'TSTX'.split('').forEach((ch, i) => { os2[58 + i] = ch.charCodeAt(0); });
  const name = makeNameTable([
    [0, 'Copyright 2026, Ada Lovelace.'],
    [1, 'Facts'], [2, 'Regular'], [4, 'Facts'], [6, 'Facts-Regular'],
    [8, 'Lovelace Type Foundry'],
    [10, 'A test face for the extra records.'],
    [11, 'https://foundry.example/'],
    [12, 'https://ada.example/'],
    [14, 'https://openfontlicense.org/']
  ]);
  const parsed = Sfnt.parse(rebuildTables(base, { 'OS/2': os2, name: name }));
  assert.equal(parsed.family, 'Facts');
  assert.equal(parsed.copyright, 'Copyright 2026, Ada Lovelace.');
  assert.equal(parsed.description, 'A test face for the extra records.');
  assert.equal(parsed.vendor, 'Lovelace Type Foundry');
  assert.equal(parsed.vendorUrl, 'https://foundry.example/');
  assert.equal(parsed.designerUrl, 'https://ada.example/');
  assert.equal(parsed.licenceUrl, 'https://openfontlicense.org/');
  assert.equal(parsed.fsType, 8);
  assert.deepEqual(parsed.panose, [2, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  assert.equal(parsed.vendorId, 'TSTX');
});
