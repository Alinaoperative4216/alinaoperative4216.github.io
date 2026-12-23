/* FontCraft — write and read WOFF and WOFF2 web fonts (js/woff.js).
 *
 * buildWOFF(font, options)  -> Promise<Uint8Array>   (WOFF 1.0, zlib per table)
 * buildWOFF2(font, options) -> Promise<Uint8Array>   (WOFF2, Brotli stream)
 * readSfnt(bytes) -> { flavor, tables: [{ tag, data, checksum }] }
 * toSfnt(bytes, options) -> Promise<{ sfnt: Uint8Array, format: 'woff' | 'woff2' }>
 *     Unpacks a .woff or .woff2 file back to plain sfnt bytes for
 *     js/sfnt.js (Build 8: importing web fonts).
 * KNOWN_TAGS -> the 63 tag names of the WOFF2 table directory, in spec order
 *
 * ---- reading web fonts (Build 8) ----
 *
 * toSfnt(bytes, { inflate?, brotliDecompress? }) reads the container and
 * returns the sfnt bytes (flavor from the header, tables sorted by tag,
 * 4-byte aligned, checksums computed). The page then parses the sfnt with
 * js/sfnt.js as usual; saved sources are kept as sfnt bytes.
 *
 * - WOFF 1.0: each table block with compLength < origLength is inflated
 *   with zlib (DecompressionStream('deflate') in the page, zlib.inflateSync
 *   in Node); a block with compLength = origLength is stored as it is.
 *   The result must have origLength bytes.
 * - WOFF2: the table directory is read (flags, tag, UIntBase128 lengths) and
 *   the single Brotli stream is decoded with window.FontCraftBrotliDecode
 *   (the decoder in js/vendor/brotli-encode.js), then cut into tables in
 *   directory order. FontCraft writes no transforms and reads only plain
 *   tables: a WOFF2 whose glyf, loca, hmtx or other table uses a WOFF2
 *   transform (most WOFF2 files from other tools transform glyf/loca) is
 *   refused with a clear message that names the transformed table.
 * - options: inflate = async (bytes) => Uint8Array (zlib inflate, WOFF 1.0);
 *   brotliDecompress = (bytes) => Uint8Array (Brotli decode, WOFF2). Tests
 *   pass zlib functions; Node has no window.FontCraftBrotliDecode.
 *
 * Both writers wrap the TrueType font written by js/ttf.js (the ten outline
 * tables plus `kern` when the project has kerning pairs; 11 tables with
 * kerning). The TTF bytes are read back with readSfnt() so that WOFF and
 * WOFF2 hold exactly the same tables, in the same order, with the same
 * checksums as the .ttf that FontCraft exports. To build both files from
 * one TTF, pass the bytes as options.sfnt.
 *
 * ---- WOFF 1.0 (https://www.w3.org/TR/WOFF/, W3C Recommendation) ----
 *
 * The file is one header, one directory and the table blocks:
 *
 * - Header, 44 bytes, big-endian:
 *     signature 0x774F4646 ('wOFF'), flavor (the sfnt version, 0x00010000
 *     for TrueType), length (the whole file), numTables, reserved (0),
 *     totalSfntSize (the size of the unpacked .ttf), majorVersion 1,
 *     minorVersion 0, then metaOffset, metaLength, metaOrigLength,
 *     privOffset, privLength — all 0: FontCraft writes no metadata block
 *     and no private block.
 * - Table directory, 20 bytes per table: tag (4 letters), offset, compLength,
 *   origLength and the checksum of the ORIGINAL (uncompressed) table, as in
 *   the TTF directory. Tables stay in TTF directory order (sorted by tag).
 * - Table blocks, starting at 44 + 20 × numTables: each table is compressed
 *   on its own with zlib (RFC 1950) through CompressionStream('deflate').
 *   A table whose compressed form is not smaller than the original is stored
 *   as it is (compLength = origLength); a reader tells the two apart by the
 *   two lengths. Every block starts on a 4-byte boundary; the last block is
 *   followed by zero padding up to the 4-byte boundary and the header
 *   length includes that padding.
 *   The browser's built-in font sanitizer (OTS) and fontTools both unpack
 *   this file; the page also loads it with FontFace to prove it.
 *
 * ---- WOFF2 (https://www.w3.org/TR/WOFF2/, W3C Recommendation) ----
 *
 * The file is one 48-byte header, a compact table directory and ONE Brotli
 * stream that holds every table back to back:
 *
 * - Header, 48 bytes, big-endian: signature 0x774F4632 ('wOF2'), flavor,
 *   length (the whole file, padding included), numTables, reserved (0),
 *   totalSfntSize (the .ttf size), totalCompressedSize (byte length of the
 *   Brotli stream), majorVersion 1, minorVersion 0, then metaOffset,
 *   metaLength, metaOrigLength, privOffset, privLength — all 0.
 * - Table directory: one flags byte per table = (transform version << 6) |
 *   tag index. The tag index points into the 63 known tags of the spec
 *   (KNOWN_TAGS: 'cmap' 0, 'head' 1, 'hhea' 2, 'hmtx' 3, ... ); index 63
 *   means the 4 tag letters follow the flags byte. UIntBase128 origLength
 *   follows (7 bits per byte, high bit = more bytes follow, at most 5
 *   bytes, no leading zero byte).
 * - Transforms: FontCraft writes NO transformed tables. glyf and loca use
 *   the null transformation, which the spec numbers version 3 for these two
 *   tables; every other table uses the null transformation of version 0.
 *   A WOFF2 reader therefore finds the raw TTF table bytes, and the
 *   directory length is the real table length. (Transformed glyf/loca
 *   would make the file smaller; it is a later improvement.)
 * - Compressed stream: the table data of all tables in directory order,
 *   concatenated with no padding, compressed in one Brotli call. The stream
 *   starts right after the directory; the total compressed size excludes the
 *   zero padding that follows it. The file is padded with zeros to a 4-byte
 *   boundary after the stream: OTS (the browser's font sanitizer, also used
 *   by Chromium's FontFace) checks that Round4(offset + length) is within
 *   the file, and fails with "offset fail; src_offset ... length ..."
 *   without that padding. The header length includes the padding.
 *
 * Brotli encoder: the browser has no built-in Brotli compressor, so the page
 * loads js/vendor/brotli-encode.js (npm package brotli 1.3.3, MIT, one
 * classic script). It sets window.FontCraftBrotli(bytes, { quality }) and
 * returns a Uint8Array. Node has no such global: tests pass options.brotli.
 * Without an encoder buildWOFF2 throws 'WOFF2 needs the Brotli encoder
 * (js/vendor/brotli-encode.js).' and the app keeps WOFF and TTF working.
 * Quality 9 is used: small and fast enough for a font of a few thousand
 * glyphs; quality 11 is slower and a little smaller.
 *
 * ---- options ----
 *
 * { source?, now?, sfnt?, deflate?, brotli? }
 *   source   parsed SfntFont for a project that has a source font (passed on
 *            to TTF.buildTTF; the overlay glyphs merge with the source).
 *   now      Date or epoch ms for the TTF head table (default: now).
 *   sfnt     Uint8Array already built with TTF.buildTTF: skips the TTF build
 *            (the app builds the TTF once and hands it to both writers, and
 *            to the Send to Craft Fonts package).
 *   deflate  async (bytes) => Uint8Array, default CompressionStream('deflate')
 *            (zlib wrapper around the raw deflate stream, which is what
 *            WOFF 1.0 asks for).
 *   brotli   (bytes, { quality }) => Uint8Array, default
 *            window.FontCraftBrotli. Ignored by buildWOFF.
 *
 * Both functions return a Uint8Array of the whole file. Neither touches the
 * font object. The page downloads the bytes, checks them with FontFace.load()
 * and reports 'Font check: pass' or the error in the status line.
 *
 * Browser: window.FontCraftWOFF. Node: require('./js/woff.js').
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftWOFF = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const WOFF_SIGNATURE = 0x774F4646;  // 'wOFF'
  const WOFF2_SIGNATURE = 0x774F4632; // 'wOF2'

  /* The 63 "known tags" of the WOFF2 table directory, in spec order (index
   * = value of bits 0..5 of the flags byte). */
  const KNOWN_TAGS = [
    'cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post',
    'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT',
    'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea',
    'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH',
    'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar',
    'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar',
    'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop',
    'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'
  ];

  function align4(n) { return (n + 3) & ~3; }

  function ttfApi() {
    if (root && root.FontCraftTTF) return root.FontCraftTTF;
    if (typeof require === 'function') return require('./ttf.js');
    throw new Error('FontCraftTTF is not loaded.');
  }

  function tagAt(bytes, o) {
    return String.fromCharCode(bytes[o], bytes[o + 1], bytes[o + 2], bytes[o + 3]);
  }

  /* Read an sfnt (the bytes TTF.buildTTF returns) into a flavor and a
   * tag-sorted table list with each table's checksum and data. */
  function readSfnt(sfnt) {
    if (!sfnt || sfnt.length < 12) throw new Error('The font data is too short.');
    const dv = new DataView(sfnt.buffer, sfnt.byteOffset, sfnt.byteLength);
    const flavor = dv.getUint32(0, false);
    const n = dv.getUint16(4, false);
    const tables = [];
    for (let i = 0; i < n; i++) {
      const o = 12 + i * 16;
      if (o + 16 > sfnt.length) throw new Error('The font table directory is cut short.');
      const tag = tagAt(sfnt, o);
      const checksum = dv.getUint32(o + 4, false);
      const offset = dv.getUint32(o + 8, false);
      const length = dv.getUint32(o + 12, false);
      if (offset + length > sfnt.length) throw new Error('The font table ' + tag + ' is cut short.');
      tables.push({ tag: tag, checksum: checksum, data: sfnt.subarray(offset, offset + length) });
    }
    tables.sort(function (a, b) { return a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0; });
    return { flavor: flavor, tables: tables };
  }

  function totalSfntSize(tables) {
    let size = 12 + 16 * tables.length;
    for (const t of tables) size += align4(t.data.length);
    return size;
  }

  function concat(list) {
    let size = 0;
    for (const part of list) size += part.length;
    const out = new Uint8Array(size);
    let at = 0;
    for (const part of list) { out.set(part, at); at += part.length; }
    return out;
  }

  /* zlib-wrapped deflate (RFC 1950), what WOFF 1.0 stores per table. */
  async function deflateDefault(bytes) {
    if (typeof CompressionStream === 'function') {
      const stream = new CompressionStream('deflate');
      const writer = stream.writable.getWriter();
      writer.write(bytes);
      writer.close();
      const buf = await new Response(stream.readable).arrayBuffer();
      return new Uint8Array(buf);
    }
    if (typeof require === 'function') {
      const zlib = require('zlib');
      return new Uint8Array(zlib.deflateSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
    }
    throw new Error('This browser cannot compress data (no CompressionStream).');
  }

  /* UIntBase128 as WOFF2 defines it: 7 bits per byte, high bit = more bytes
   * follow, no leading zero byte. */
  function base128(value) {
    const bytes = [];
    let v = Math.max(0, Math.floor(value));
    bytes.unshift(v & 0x7F);
    v = Math.floor(v / 128);
    while (v > 0) {
      bytes.unshift((v & 0x7F) | 0x80);
      v = Math.floor(v / 128);
    }
    return bytes;
  }

  async function buildWOFF(font, options) {
    const opt = options || {};
    const sfnt = opt.sfnt || ttfApi().buildTTF(font, opt);
    const parsed = readSfnt(sfnt);
    const tables = parsed.tables;
    const deflate = opt.deflate || deflateDefault;
    const n = tables.length;
    const blocks = [];
    const dir = [];
    let offset = 44 + 20 * n;
    for (const t of tables) {
      let data = new Uint8Array(await deflate(t.data));
      // A table that does not compress is stored as it is (compLength = origLength).
      if (data.length >= t.data.length) data = t.data;
      dir.push({ tag: t.tag, offset: offset, compLength: data.length, origLength: t.data.length, checksum: t.checksum });
      blocks.push(data);
      offset += align4(data.length);
    }
    const out = new Uint8Array(offset);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, WOFF_SIGNATURE, false);
    dv.setUint32(4, parsed.flavor, false);
    dv.setUint32(8, out.length, false);
    dv.setUint16(12, n, false);
    dv.setUint16(14, 0, false);
    dv.setUint32(16, totalSfntSize(tables), false);
    dv.setUint16(20, 1, false); // majorVersion
    dv.setUint16(22, 0, false); // minorVersion
    // metaOffset, metaLength, metaOrigLength, privOffset, privLength: all 0.
    for (let i = 0; i < n; i++) {
      const d = dir[i];
      const o = 44 + i * 20;
      for (let k = 0; k < 4; k++) out[o + k] = d.tag.charCodeAt(k) & 0xFF;
      dv.setUint32(o + 4, d.offset, false);
      dv.setUint32(o + 8, d.compLength, false);
      dv.setUint32(o + 12, d.origLength, false);
      dv.setUint32(o + 16, d.checksum >>> 0, false);
    }
    for (let i = 0; i < n; i++) out.set(blocks[i], dir[i].offset);
    return out;
  }

  async function buildWOFF2(font, options) {
    const opt = options || {};
    const sfnt = opt.sfnt || ttfApi().buildTTF(font, opt);
    const parsed = readSfnt(sfnt);
    const tables = parsed.tables;
    const brotli = opt.brotli || (root && typeof root.FontCraftBrotli === 'function' ? root.FontCraftBrotli : null);
    if (!brotli) throw new Error('WOFF2 needs the Brotli encoder (js/vendor/brotli-encode.js).');
    const n = tables.length;

    // One Brotli stream: every table in directory order, no padding.
    const stream = concat(tables.map(function (t) { return t.data; }));
    const compressed = brotli(stream, { quality: 9 });
    if (!compressed || !compressed.length) throw new Error('Brotli compression failed.');

    const dir = [];
    for (const t of tables) {
      const index = KNOWN_TAGS.indexOf(t.tag);
      // glyf and loca: null transform is version 3; other tables: version 0.
      const version = (t.tag === 'glyf' || t.tag === 'loca') ? 3 : 0;
      dir.push((version << 6) | (index < 0 ? 63 : index));
      if (index < 0) for (let k = 0; k < 4; k++) dir.push(t.tag.charCodeAt(k) & 0xFF);
      for (const b of base128(t.data.length)) dir.push(b);
    }
    // The file is padded to a 4-byte boundary after the compressed block
    // (sanitizers, e.g. OTS in Chromium, check Round4(offset + length)).
    const out = new Uint8Array(align4(48 + dir.length + compressed.length));
    const dv = new DataView(out.buffer);
    dv.setUint32(0, WOFF2_SIGNATURE, false);
    dv.setUint32(4, parsed.flavor, false);
    dv.setUint32(8, out.length, false);
    dv.setUint16(12, n, false);
    dv.setUint16(14, 0, false);
    dv.setUint32(16, totalSfntSize(tables), false);
    dv.setUint32(20, compressed.length, false);
    dv.setUint16(24, 1, false); // majorVersion
    dv.setUint16(26, 0, false); // minorVersion
    // metaOffset, metaLength, metaOrigLength, privOffset, privLength: all 0.
    out.set(dir, 48);
    out.set(compressed, 48 + dir.length);
    return out;
  }

  // ---- reading .woff and .woff2 back to sfnt (Build 8) ----

  function byTag(a, b) { return a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0; }

  function checksumOf(bytes) {
    let sum = 0;
    const n = bytes.length;
    for (let i = 0; i < n; i += 4) {
      const b0 = bytes[i];
      const b1 = i + 1 < n ? bytes[i + 1] : 0;
      const b2 = i + 2 < n ? bytes[i + 2] : 0;
      const b3 = i + 3 < n ? bytes[i + 3] : 0;
      sum = (sum + (((b0 << 24) | (b1 << 16) | (b2 << 8) | b3) >>> 0)) >>> 0;
    }
    return sum >>> 0;
  }

  /* Plain sfnt from a table list: directory sorted by tag, 4-byte aligned,
   * fresh checksums. */
  function assembleSfnt(flavor, tables) {
    const sorted = tables.slice().sort(byTag);
    const n = sorted.length;
    let pow = 1;
    let sel = 0;
    while (pow * 2 <= n) { pow *= 2; sel++; }
    const searchRange = pow * 16;
    let size = 12 + 16 * n;
    const offsets = [];
    for (const t of sorted) { offsets.push(size); size += align4(t.data.length); }
    const out = new Uint8Array(size);
    const dv = new DataView(out.buffer);
    dv.setUint32(0, flavor, false);
    dv.setUint16(4, n, false);
    dv.setUint16(6, searchRange, false);
    dv.setUint16(8, sel, false);
    dv.setUint16(10, n * 16 - searchRange, false);
    let headOffset = -1;
    for (let i = 0; i < n; i++) {
      const o = 12 + 16 * i;
      const t = sorted[i];
      let sum;
      if (t.tag === 'head') {
        // head checksum is taken with checkSumAdjustment = 0.
        const zeroed = t.data.slice();
        zeroed[8] = zeroed[9] = zeroed[10] = zeroed[11] = 0;
        sum = checksumOf(zeroed);
        headOffset = offsets[i];
      } else {
        sum = checksumOf(t.data);
      }
      for (let k = 0; k < 4; k++) out[o + k] = t.tag.charCodeAt(k) & 0xFF;
      dv.setUint32(o + 4, sum, false);
      dv.setUint32(o + 8, offsets[i], false);
      dv.setUint32(o + 12, t.data.length, false);
    }
    for (let i = 0; i < n; i++) out.set(sorted[i].data, offsets[i]);
    if (headOffset >= 0) {
      dv.setUint32(headOffset + 8, 0, false);
      const adjustment = (0xB1B0AFBA - checksumOf(out)) >>> 0;
      dv.setUint32(headOffset + 8, adjustment, false);
    }
    return out;
  }

  /* zlib inflate (RFC 1950), the WOFF 1.0 table compression. Node uses
   * zlib.inflateSync first: Node also has DecompressionStream, but a damaged
   * stream there reports its error outside the promise. */
  async function inflateDefault(bytes) {
    if (typeof require === 'function') {
      const zlib = require('zlib');
      return new Uint8Array(zlib.inflateSync(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)));
    }
    if (typeof DecompressionStream === 'function') {
      const stream = new DecompressionStream('deflate');
      const writer = stream.writable.getWriter();
      writer.write(bytes);
      writer.close();
      return new Uint8Array(await new Response(stream.readable).arrayBuffer());
    }
    throw new Error('This browser cannot decompress data (no DecompressionStream).');
  }

  /* UIntBase128 read as WOFF2 defines it: at most 5 bytes, no leading 0x80. */
  function readBase128(bytes, at) {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      if (at.i >= bytes.length) throw new Error('The font directory is cut short.');
      const b = bytes[at.i++];
      if (i === 0 && b === 0x80) throw new Error('Bad number in the font directory.');
      if (value & 0xFE000000) throw new Error('Bad number in the font directory.');
      value = value * 128 + (b & 0x7F);
      if (!(b & 0x80)) return value;
    }
    throw new Error('Bad number in the font directory.');
  }

  async function unpackWOFF(bytes, options) {
    const opt = options || {};
    if (bytes.length < 44) throw new Error('This WOFF file is too short.');
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint32(0, false) !== WOFF_SIGNATURE) throw new Error('This file is not a WOFF font.');
    const flavor = dv.getUint32(4, false);
    const n = dv.getUint16(12, false);
    if (n < 1 || n > 256) throw new Error('This WOFF file has no readable table list.');
    if (44 + 20 * n > bytes.length) throw new Error('This WOFF file is cut short.');
    const inflate = opt.inflate || inflateDefault;
    const tables = [];
    for (let i = 0; i < n; i++) {
      const o = 44 + 20 * i;
      const tag = tagAt(bytes, o);
      const offset = dv.getUint32(o + 4, false);
      const compLength = dv.getUint32(o + 8, false);
      const origLength = dv.getUint32(o + 12, false);
      if (offset + compLength > bytes.length || (compLength < origLength && offset < 44 + 20 * n)) {
        throw new Error('The WOFF table ' + tag.trim() + ' runs outside the file.');
      }
      const block = bytes.subarray(offset, offset + compLength);
      let data;
      if (compLength < origLength) {
        try { data = new Uint8Array(await inflate(block)); }
        catch (err) { throw new Error('The WOFF table ' + tag.trim() + ' could not be unpacked.'); }
        if (data.length !== origLength) throw new Error('The WOFF table ' + tag.trim() + ' has the wrong size.');
      } else {
        data = block.slice();
      }
      tables.push({ tag: tag, data: data });
    }
    return assembleSfnt(flavor, tables);
  }

  async function unpackWOFF2(bytes, options) {
    const opt = options || {};
    if (bytes.length < 48) throw new Error('This WOFF2 file is too short.');
    const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (dv.getUint32(0, false) !== WOFF2_SIGNATURE) throw new Error('This file is not a WOFF2 font.');
    const flavor = dv.getUint32(4, false);
    const n = dv.getUint16(12, false);
    if (n < 1 || n > 256) throw new Error('This WOFF2 file has no readable table list.');
    const totalCompressed = dv.getUint32(20, false);
    const at = { i: 48 };
    const entries = [];
    for (let k = 0; k < n; k++) {
      if (at.i >= bytes.length) throw new Error('The WOFF2 table directory is cut short.');
      const flags = bytes[at.i++];
      const index = flags & 63;
      const version = flags >> 6;
      let tag;
      if (index === 63) {
        if (at.i + 4 > bytes.length) throw new Error('The WOFF2 table directory is cut short.');
        tag = tagAt(bytes, at.i);
        at.i += 4;
      } else {
        tag = KNOWN_TAGS[index];
      }
      const origLength = readBase128(bytes, at);
      const glyfLoca = tag === 'glyf' || tag === 'loca';
      const transformed = glyfLoca ? version !== 3 : version !== 0;
      if (transformed) {
        throw new Error('This WOFF2 file uses the transformed ' + tag.trim() + ' table. FontCraft can import WOFF2 files with plain tables only (a WOFF2 written by FontCraft, or convert the font to .ttf and import that)');
      }
      entries.push({ tag: tag, origLength: origLength });
    }
    if (at.i + totalCompressed > bytes.length) throw new Error('The WOFF2 compressed data is cut short.');
    const decode = opt.brotliDecompress || (root && typeof root.FontCraftBrotliDecode === 'function' ? root.FontCraftBrotliDecode : null);
    if (!decode) throw new Error('WOFF2 import needs the Brotli decoder (js/vendor/brotli-encode.js).');
    let stream;
    try {
      stream = new Uint8Array(decode(bytes.subarray(at.i, at.i + totalCompressed)));
    } catch (err) {
      throw new Error('The WOFF2 Brotli data could not be unpacked.');
    }
    const tables = [];
    let pos = 0;
    for (const e of entries) {
      if (pos + e.origLength > stream.length) throw new Error('The WOFF2 table ' + e.tag.trim() + ' is cut short.');
      tables.push({ tag: e.tag, data: stream.subarray(pos, pos + e.origLength) });
      pos += e.origLength;
    }
    return assembleSfnt(flavor, tables);
  }

  async function toSfnt(input, options) {
    const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
    if (bytes.length < 4) throw new Error('The font file is too short.');
    const sig = tagAt(bytes, 0);
    if (sig === 'wOFF') return { sfnt: await unpackWOFF(bytes, options), format: 'woff' };
    if (sig === 'wOF2') return { sfnt: await unpackWOFF2(bytes, options), format: 'woff2' };
    throw new Error('This file is not a WOFF or WOFF2 font.');
  }

  return {
    buildWOFF: buildWOFF,
    buildWOFF2: buildWOFF2,
    readSfnt: readSfnt,
    toSfnt: toSfnt,
    unpackWOFF: unpackWOFF,
    unpackWOFF2: unpackWOFF2,
    KNOWN_TAGS: KNOWN_TAGS
  };
});
