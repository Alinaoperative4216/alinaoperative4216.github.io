/* FontCraft — write WOFF and WOFF2 web fonts (js/woff.js).
 *
 * buildWOFF(font, options)  -> Promise<Uint8Array>   (WOFF 1.0, zlib per table)
 * buildWOFF2(font, options) -> Promise<Uint8Array>   (WOFF2, Brotli stream)
 *
 * Both wrap the TrueType font written by js/ttf.js (same ten tables plus
 * `kern` when the project has kerning pairs):
 *
 * - WOFF 1.0: 44-byte header, 20-byte table directory sorted by tag, table
 *   blocks compressed with zlib (CompressionStream('deflate'); a table that
 *   does not get smaller is stored as it is). Each block is padded to 4 bytes.
 * - WOFF2: 48-byte header, table directory with the 63 known tags
 *   (UIntBase128 lengths), and one Brotli stream holding every table in
 *   directory order with no padding. `glyf` and `loca` use the null
 *   transformation (transform version 3); every other table uses the null
 *   transformation of version 0. The file is padded to 4 bytes after the
 *   stream (OTS, the browser's font sanitizer, checks Round4(offset +
 *   length)). The Brotli encoder is js/vendor/brotli-encode.js
 *   (window.FontCraftBrotli); Node tests pass `options.brotli` instead.
 *
 * options: { source?, now?, sfnt?, deflate?, brotli? }. `sfnt` lets a caller
 * pass bytes already built with TTF.buildTTF (so the export is built once).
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

  return {
    buildWOFF: buildWOFF,
    buildWOFF2: buildWOFF2,
    readSfnt: readSfnt,
    KNOWN_TAGS: KNOWN_TAGS
  };
});
