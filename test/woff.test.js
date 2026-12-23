const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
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
  assert.equal(u16(woff, 12), 12, 'numTables (ten + kern + GPOS)');
  assert.equal(u16(woff, 14), 0, 'reserved');
  assert.equal(u32(woff, 16), sfnt.length, 'totalSfntSize equals the TTF size');
  assert.equal(u16(woff, 20), 1);
  assert.equal(u16(woff, 22), 0);
  for (let i = 24; i < 44; i++) assert.equal(woff[i], 0, 'meta and private blocks are empty');
  const tables = readTtfTables(sfnt);
  const tags = [];
  let prev = '';
  for (let i = 0; i < 12; i++) {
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
  assert.equal(u16(woff2, 12), 12, 'numTables');
  assert.equal(u16(woff2, 14), 0, 'reserved');
  assert.equal(u32(woff2, 16), sfnt.length, 'totalSfntSize');
  assert.equal(u16(woff2, 24), 1);
  assert.equal(u16(woff2, 26), 0);
  for (let i = 28; i < 48; i++) assert.equal(woff2[i], 0, 'meta and private blocks are empty');

  const tables = readTtfTables(sfnt);
  const expected = Object.keys(tables).sort();
  const at = { i: 48 };
  const entries = [];
  for (let k = 0; k < 12; k++) {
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

test('WOFF: kern and GPOS tables with pairs ride along and are not there without pairs', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  const woff = await WOFF.buildWOFF(font, { sfnt });
  const tables = readTtfTables(sfnt);
  assert.ok(tables.kern, 'TTF has kern');
  assert.ok(tables.GPOS, 'TTF has GPOS');
  assert.ok(WOFF.readSfnt(sfnt).tables.some((t) => t.tag === 'kern'));
  assert.equal(u16(woff, 12), 12);

  const plain = Model.createFont({ family: 'No Kern' });
  const plainSfnt = TTF.buildTTF(plain, NOW);
  const plainWoff = await WOFF.buildWOFF(plain, { sfnt: plainSfnt });
  assert.equal(u16(plainWoff, 12), 10, 'no kern table when there are no pairs');
});

// ---- reading .woff and .woff2 back to sfnt (Build 8) ----

function nodeInflate(bytes) {
  return new Uint8Array(zlib.inflateSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
}
function nodeBrotli(bytes) {
  return new Uint8Array(zlib.brotliCompressSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
}
function nodeBrotliDecode(bytes) {
  return new Uint8Array(zlib.brotliDecompressSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
}

test('toSfnt: a WOFF file unpacks to the same sfnt bytes', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  const woff = await WOFF.buildWOFF(font, { sfnt });
  const back = await WOFF.toSfnt(woff, { inflate: async (b) => nodeInflate(b) });
  assert.equal(back.format, 'woff');
  assert.deepEqual(Array.from(back.sfnt), Array.from(sfnt), 'compressed tables come back byte for byte');
  // A table stored without compression (deflate made it bigger) also comes back.
  const raw = await WOFF.buildWOFF(font, { sfnt, deflate: async (b) => new Uint8Array(b.length + 4) });
  const backRaw = await WOFF.toSfnt(raw);
  assert.equal(backRaw.format, 'woff');
  assert.deepEqual(Array.from(backRaw.sfnt), Array.from(sfnt));
});

test('toSfnt: a WOFF2 file unpacks with the vendored decoder to the same sfnt bytes', async () => {
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  // The bundle from Build 6 now also sets FontCraftBrotliDecode (the decoder
  // it already held). Encoder and decoder both come from the vendor script.
  vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', 'js', 'vendor', 'brotli-encode.js'), 'utf8'), { filename: 'brotli-encode.js' });
  assert.equal(typeof globalThis.FontCraftBrotli, 'function');
  assert.equal(typeof globalThis.FontCraftBrotliDecode, 'function');
  const woff2 = await WOFF.buildWOFF2(font, { sfnt, brotli: globalThis.FontCraftBrotli });
  const back = await WOFF.toSfnt(woff2);
  assert.equal(back.format, 'woff2');
  assert.deepEqual(Array.from(back.sfnt), Array.from(sfnt), 'tables come back byte for byte');
  // An injected decoder (zlib) gives the same result.
  const back2 = await WOFF.toSfnt(woff2, { brotliDecompress: nodeBrotliDecode });
  assert.deepEqual(Array.from(back2.sfnt), Array.from(sfnt));
  // Without any decoder the error says what is missing.
  const saved = globalThis.FontCraftBrotliDecode;
  globalThis.FontCraftBrotliDecode = undefined;
  try {
    await assert.rejects(() => WOFF.toSfnt(woff2), /Brotli decoder/);
  } finally {
    globalThis.FontCraftBrotliDecode = saved;
  }
});

test('toSfnt: a WOFF2 with a transformed table (glyf, loca, hmtx) is refused with a clear message', async () => {
  const make = (tagIndex, version) => {
    const b = new Uint8Array(56);
    const dv = new DataView(b.buffer);
    dv.setUint32(0, 0x774F4632, false); // 'wOF2'
    dv.setUint32(4, 0x00010000, false);
    dv.setUint32(8, b.length, false);
    dv.setUint16(12, 1, false); // one table
    dv.setUint32(16, 100, false);
    dv.setUint32(20, 0, false); // no compressed data needed: the error comes first
    b[48] = (version << 6) | tagIndex;
    b[49] = 8; // origLength
    b[50] = 4; // transformedLength
    return b;
  };
  await assert.rejects(() => WOFF.toSfnt(make(10, 0)), /transformed glyf table\. FontCraft can import WOFF2 files with plain tables only/);
  await assert.rejects(() => WOFF.toSfnt(make(11, 0)), /transformed loca/);
  await assert.rejects(() => WOFF.toSfnt(make(3, 1)), /transformed hmtx/);
});

test('toSfnt: damaged web fonts and other data are refused', async () => {
  await assert.rejects(() => WOFF.toSfnt(new Uint8Array(2)), /too short/);
  await assert.rejects(() => WOFF.toSfnt(new TextEncoder().encode('not a font at all')), /not a WOFF or WOFF2/);
  const font = sampleFont();
  const sfnt = TTF.buildTTF(font, NOW);
  const woff = await WOFF.buildWOFF(font, { sfnt });
  let bad = -1;
  for (let i = 0; i < u16(woff, 12); i++) {
    const o = 44 + 20 * i;
    if (u32(woff, o + 8) < u32(woff, o + 12)) { bad = i; break; }
  }
  assert.ok(bad >= 0, 'there is a compressed table');
  const o = 44 + 20 * bad;
  const cut = woff.slice();
  cut[u32(woff, o + 4)] = 0;
  cut[u32(woff, o + 4) + 1] = 0;
  await assert.rejects(() => WOFF.toSfnt(cut), /could not be unpacked|wrong size/);
  await assert.rejects(() => WOFF.toSfnt(woff, { inflate: async () => new Uint8Array(3) }), /wrong size/);
  await assert.rejects(() => WOFF.toSfnt(woff.subarray(0, 50)), /cut short/);
  const woff2 = await WOFF.buildWOFF2(font, { sfnt, brotli: nodeBrotli });
  await assert.rejects(() => WOFF.toSfnt(woff2.subarray(0, woff2.length - 40), { brotliDecompress: nodeBrotliDecode }), /cut short|Brotli data/);
  const zeros = woff2.slice();
  for (let k = 0; k < 12; k++) zeros[48 + k] = 0xFF; // damage the directory
  await assert.rejects(() => WOFF.toSfnt(zeros, { brotliDecompress: nodeBrotliDecode }), /directory|cut short|Bad number|transformed/);
});
