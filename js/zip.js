/* FontCraft — a small ZIP writer for the Craft Fonts package (js/zip.js).
 *
 * buildZip(files, options) -> Uint8Array
 *   files: [{ name, data }]. `name` is a relative path with '/' separators
 *   (folders are allowed, e.g. "my-font/README.txt"). `data` is a string
 *   (written as UTF-8) or bytes (Uint8Array, ArrayBuffer or any view).
 *   options.now (Date or epoch ms) sets the DOS date and time stamp; the
 *   default is the current time (tests pass a fixed one).
 * crc32(bytes) -> unsigned 32-bit CRC-32 (IEEE 802.3, reflected polynomial
 *   0xEDB88320) of a byte array.
 *
 * The archive uses the "stored" method (compression method 0): nothing is
 * compressed. A font file is already small as WOFF2, and fonts.css and
 * README.txt are a few hundred bytes, so the package needs no deflate code
 * and every unzip tool (Windows Explorer, macOS Archive Utility, Info-ZIP,
 * Python zipfile) can open it.
 *
 * Layout, all numbers little-endian:
 *   for each file:  local file header (30 bytes + name), then the data
 *   central directory: one 46-byte record (+ name) per file
 *   end of central directory record: 22 bytes (+ comment: none)
 * The sizes and the CRC are written in the local header (no data
 * descriptor). Names are UTF-8: general purpose flag bit 11 (0x0800) is set.
 * Version needed and version made by are 2.0 (20). No extra fields, no
 * file attributes, no disk numbers and no Zip64: every file is far below
 * 4 GB and there are fewer than 65,535 files.
 *
 * Browser: window.FontCraftZip. Node: require('./js/zip.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftZip = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const CRC_TABLE = (function () {
    const table = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
      table[i] = c >>> 0;
    }
    return table;
  })();

  function crc32(bytes) {
    let crc = 0xFFFFFFFF;
    for (let i = 0; i < bytes.length; i++) {
      crc = CRC_TABLE[(crc ^ bytes[i]) & 0xFF] ^ (crc >>> 8);
    }
    return (crc ^ 0xFFFFFFFF) >>> 0;
  }

  function toBytes(data) {
    if (typeof data === 'string') return new TextEncoder().encode(data);
    if (data instanceof Uint8Array) return data;
    if (data instanceof ArrayBuffer) return new Uint8Array(data);
    if (ArrayBuffer.isView(data)) return new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    return new Uint8Array(0);
  }

  /* DOS time and date: two 16-bit words (MS-DOS epoch starts in 1980). */
  function dosStamp(when) {
    const d = when instanceof Date ? when : new Date(when === undefined ? Date.now() : when);
    const year = Math.min(2107, Math.max(1980, d.getFullYear()));
    const time = (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
    const day = ((year - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    return { time: time & 0xFFFF, day: day & 0xFFFF };
  }

  function buildZip(files, options) {
    const stamp = dosStamp(options && options.now);
    const encoder = new TextEncoder();
    const entries = (files || []).map(function (file) {
      const data = toBytes(file && file.data);
      return {
        name: encoder.encode(String(file && file.name !== undefined ? file.name : '').replace(/^\/+/, '')),
        data: data,
        crc: crc32(data)
      };
    });

    let localSize = 0;
    let centralSize = 0;
    for (const e of entries) {
      localSize += 30 + e.name.length + e.data.length;
      centralSize += 46 + e.name.length;
    }
    const out = new Uint8Array(localSize + centralSize + 22);
    const dv = new DataView(out.buffer);
    let at = 0;
    const offsets = [];

    // Local file headers and file data.
    for (const e of entries) {
      offsets.push(at);
      dv.setUint32(at, 0x04034B50, true);      // local file header signature
      dv.setUint16(at + 4, 20, true);          // version needed: 2.0
      dv.setUint16(at + 6, 0x0800, true);      // flag: UTF-8 file name
      dv.setUint16(at + 8, 0, true);           // method: stored
      dv.setUint16(at + 10, stamp.time, true);
      dv.setUint16(at + 12, stamp.day, true);
      dv.setUint32(at + 14, e.crc, true);
      dv.setUint32(at + 18, e.data.length, true);  // compressed size
      dv.setUint32(at + 22, e.data.length, true);  // uncompressed size
      dv.setUint16(at + 26, e.name.length, true);
      dv.setUint16(at + 28, 0, true);          // extra field length
      out.set(e.name, at + 30);
      out.set(e.data, at + 30 + e.name.length);
      at += 30 + e.name.length + e.data.length;
    }

    // Central directory.
    const centralAt = at;
    entries.forEach(function (e, i) {
      dv.setUint32(at, 0x02014B50, true);      // central directory signature
      dv.setUint16(at + 4, 20, true);          // version made by
      dv.setUint16(at + 6, 20, true);          // version needed
      dv.setUint16(at + 8, 0x0800, true);      // flag: UTF-8 file name
      dv.setUint16(at + 10, 0, true);          // method: stored
      dv.setUint16(at + 12, stamp.time, true);
      dv.setUint16(at + 14, stamp.day, true);
      dv.setUint32(at + 16, e.crc, true);
      dv.setUint32(at + 20, e.data.length, true);
      dv.setUint32(at + 24, e.data.length, true);
      dv.setUint16(at + 28, e.name.length, true);
      dv.setUint16(at + 30, 0, true);          // extra field length
      dv.setUint16(at + 32, 0, true);          // comment length
      dv.setUint16(at + 34, 0, true);          // disk number start
      dv.setUint16(at + 36, 0, true);          // internal attributes
      dv.setUint32(at + 38, 0, true);          // external attributes
      dv.setUint32(at + 42, offsets[i], true); // offset of the local header
      out.set(e.name, at + 46);
      at += 46 + e.name.length;
    });

    // End of central directory record.
    dv.setUint32(at, 0x06054B50, true);
    dv.setUint16(at + 4, 0, true);             // this disk
    dv.setUint16(at + 6, 0, true);             // disk with the central directory
    dv.setUint16(at + 8, entries.length, true);
    dv.setUint16(at + 10, entries.length, true);
    dv.setUint32(at + 12, centralSize, true);
    dv.setUint32(at + 16, centralAt, true);
    dv.setUint16(at + 20, 0, true);            // comment length
    return out;
  }

  return { crc32: crc32, buildZip: buildZip };
});
