const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const Model = require('../js/model.js');
const TTF = require('../js/ttf.js');
const WOFF = require('../js/woff.js');

const NOW = { now: new Date(0) };

function sampleFont() {
  const font = Model.createFont({ family: 'Web Sample', style: 'Regular' });
  const A = Model.glyphFor(font, 65);
  A.contours.push(Model.rectangleContour(60, 0, 540, 700));
  const V = Model.glyphFor(font, 86);
  V.contours.push(Model.rectangleContour(60, 0, 480, 700));
  font.kerning.push({ left: 'A', right: 'V', value: -60 });
  return font;
}

function u32(bytes, at) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(at, false);
}
function u16(bytes, at) {
  return new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(at, false);
}
function tag(bytes, at) {
  return String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
}

function readTtfTables(sfnt) {
  const view = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
  const n = view.getUint16(4, false);
  const out = {};
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16;
    const t = tag(sfnt, o);
    out[t] = {
      checksum: view.getUint32(o + 4, false),
      data: sfnt.subarray(view.getUint32(o + 8, false), view.getUint32(o + 8, false) + view.getUint32(o + 12, false))
    };
  }
  return out;
}

test('WOFF 1.0: header, sorted directory, zlib tables, checksums, 4-byte alignment', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  const woff = await WOFF.buildWOFF(font, { sfnt });
  assert.equal(tag(woff, 0), 'wOFF');
  assert.equal(u32(woff, 4), 0x00010000, 'flavor');
  assert.equal(u32(woff, 8), woff.length, 'length');
  assert.equal(u16(woff, 12), 11, 'numTables (ten + kern)');
  assert.equal(u16(woff, 14), 0, 'reserved');
  assert.equal(u32(woff, 16), sfnt.length, 'totalSfntSize equals the TTF size');
  assert.equal(u16(woff, 20), 1);
  assert.equal(u16(woff, 22), 0);
  for (let i = 24; i < 44; i++) assert.equal(woff[i], 0, 'meta and private blocks are empty');
  const tables = readTtfTables(sfnt);
  const tags = [];
  let prev = '';
  for (let i = 0; i < 11; i++) {
    const o = 44 + i * 20;
    const t = tag(woff, o);
    tags.push(t);
    assert.ok(prev < t, 'directory sorted by tag');
    prev = t;
    const offset = u32(woff, o + 4);
    const compLength = u32(woff, o + 8);
    const origLength = u32(woff, o + 12);
    const checksum = u32(woff, o + 16);
    const src = tables[t];
    assert.equal(origLength, src.data.length, t + ' origLength');
    assert.equal(checksum, src.checksum, t + ' checksum');
    assert.equal(offset % 4, 0, t + ' is 4-byte aligned');
    assert.ok(offset + compLength <= woff.length, t + ' fits');
    const block = woff.subarray(offset, offset + compLength);
    if (compLength < origLength) {
      assert.deepEqual(new Uint8Array(zlib.inflateSync(block)), src.data, t + ' inflates to the TTF table');
    } else {
      assert.equal(compLength, origLength);
      assert.deepEqual(block, src.data, t + ' stored as it is');
    }
  }
  assert.deepEqual(tags.slice().sort(), Object.keys(tables).sort());
  assert.deepEqual(tags, Object.keys(tables).sort(), 'blocks follow the directory order');
  assert.ok(woff.length < sfnt.length, 'the compressed file is smaller');
});

test('WOFF 1.0: a table that does not shrink is stored uncompressed', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  const deflate = async (bytes) => new Uint8Array(bytes.length + 4); // "compressed" larger than input
  const woff = await WOFF.buildWOFF(font, { sfnt, deflate });
  const tables = readTtfTables(sfnt);
  for (let i = 0; i < u16(woff, 12); i++) {
    const o = 44 + i * 20;
    const t = tag(woff, o);
    assert.equal(u32(woff, o + 8), tables[t].data.length, t + ' compLength = origLength');
    const offset = u32(woff, o + 4);
    assert.deepEqual(woff.subarray(offset, offset + tables[t].data.length), tables[t].data);
  }
});

function readBase128(bytes, at) {
  let value = 0;
  for (let i = 0; i < 5; i++) {
    const b = bytes[at.i++];
    value = value * 128 + (b & 0x7F);
    if (!(b & 0x80)) return value;
  }
  throw new Error('bad UIntBase128');
}

test('WOFF2: header, known tags, null transforms, one Brotli stream of all tables', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  const brotli = (bytes) => new Uint8Array(zlib.brotliCompressSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
  const woff2 = await WOFF.buildWOFF2(font, { sfnt, brotli });
  assert.equal(tag(woff2, 0), 'wOF2');
  assert.equal(u32(woff2, 4), 0x00010000, 'flavor');
  assert.equal(u32(woff2, 8), woff2.length, 'length');
  assert.equal(u16(woff2, 12), 11, 'numTables');
  assert.equal(u16(woff2, 14), 0, 'reserved');
  assert.equal(u32(woff2, 16), sfnt.length, 'totalSfntSize');
  assert.equal(u16(woff2, 24), 1);
  assert.equal(u16(woff2, 26), 0);
  for (let i = 28; i < 48; i++) assert.equal(woff2[i], 0, 'meta and private blocks are empty');

  const tables = readTtfTables(sfnt);
  const expected = Object.keys(tables).sort();
  const at = { i: 48 };
  const entries = [];
  for (let k = 0; k < 11; k++) {
    const flags = woff2[at.i++];
    const index = flags & 63;
    const version = flags >> 6;
    let t;
    if (index === 63) {
      t = tag(woff2, at.i);
      at.i += 4;
    } else {
      t = WOFF.KNOWN_TAGS[index];
    }
    const origLength = readBase128(woff2, at);
    entries.push({ tag: t, version, origLength });
  }
  assert.deepEqual(entries.map((e) => e.tag), expected, 'directory order = TTF table order');
  for (const e of entries) {
    assert.equal(e.origLength, tables[e.tag].data.length, e.tag + ' origLength');
    if (e.tag === 'glyf' || e.tag === 'loca') assert.equal(e.version, 3, e.tag + ' uses the null transform (version 3)');
    else assert.equal(e.version, 0, e.tag + ' uses the null transform (version 0)');
  }
  const compressedLength = u32(woff2, 20);
  assert.equal(woff2.length, (at.i + compressedLength + 3) & ~3, 'the file is padded to 4 bytes after the stream');
  for (let p = at.i + compressedLength; p < woff2.length; p++) assert.equal(woff2[p], 0, 'padding bytes are zero');
  const stream = zlib.brotliDecompressSync(woff2.subarray(at.i, at.i + compressedLength));
  let pos = 0;
  for (const e of entries) {
    assert.deepEqual(new Uint8Array(stream.subarray(pos, pos + e.origLength)), tables[e.tag].data, e.tag + ' comes back from the stream');
    pos += e.origLength;
  }
  assert.equal(pos, stream.length, 'the stream holds every table and nothing else');
  assert.ok(woff2.length < sfnt.length, 'the compressed file is smaller');
  assert.ok(woff2.length < 48 + 12 * 20 + compressedLength, 'the directory is compact');
});

test('WOFF2: without the Brotli encoder the build says so', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  await assert.rejects(() => WOFF.buildWOFF2(font, { sfnt, brotli: null }), /Brotli encoder/);
});

test('WOFF: a kern table with pairs rides along and is not there without pairs', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  const woff = await WOFF.buildWOFF(font, { sfnt });
  const tables = readTtfTables(sfnt);
  assert.ok(tables.kern, 'TTF has kern');
  assert.ok(WOFF.readSfnt(sfnt).tables.some((t) => t.tag === 'kern'));
  assert.equal(u16(woff, 12), 11);

  const plain = Model.createFont({ family: 'No Kern' });
  const plainSfnt = TTF.buildTTF(plain, NOW);
  const plainWoff = await WOFF.buildWOFF(plain, { sfnt: plainSfnt });
  assert.equal(u16(plainWoff, 12), 10, 'no kern table when there are no pairs');
});
