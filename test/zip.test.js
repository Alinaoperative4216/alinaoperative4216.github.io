const test = require('node:test');
const assert = require('node:assert/strict');
const zlib = require('node:zlib');
const Zip = require('../js/zip.js');

const u16 = (b, o) => b[o] | (b[o + 1] << 8);
const u32 = (b, o) => (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) >>> 0;
const enc = (s) => new TextEncoder().encode(s);
const dec = (b) => new TextDecoder().decode(b);
const NOW = new Date(2026, 11, 23, 10, 30, 42);

test('crc32 matches zlib for text, bytes and an empty input', () => {
  assert.equal(Zip.crc32(enc('123456789')), 0xCBF43926);
  assert.equal(Zip.crc32(new Uint8Array(0)), 0);
  const data = new Uint8Array(1000);
  for (let i = 0; i < data.length; i++) data[i] = (i * 37 + 11) & 255;
  assert.equal(Zip.crc32(data), zlib.crc32(Buffer.from(data)));
});

test('buildZip: local headers, stored data, central directory and end record', () => {
  const a = enc('hello');
  const b = new Uint8Array([0, 1, 2, 255]);
  const zip = Zip.buildZip([{ name: 'a.txt', data: 'hello' }, { name: 'dir/b.bin', data: b }], { now: NOW });
  // First local file header.
  assert.equal(u32(zip, 0), 0x04034B50, 'local header signature');
  assert.equal(u16(zip, 4), 20, 'version needed');
  assert.equal(u16(zip, 6), 0x0800, 'UTF-8 flag');
  assert.equal(u16(zip, 8), 0, 'stored (no compression)');
  const time = (NOW.getHours() << 11) | (NOW.getMinutes() << 5) | Math.floor(NOW.getSeconds() / 2);
  const day = ((NOW.getFullYear() - 1980) << 9) | ((NOW.getMonth() + 1) << 5) | NOW.getDate();
  assert.equal(u16(zip, 10), time, 'DOS time');
  assert.equal(u16(zip, 12), day, 'DOS date');
  assert.equal(u32(zip, 14), zlib.crc32(Buffer.from(a)), 'crc');
  assert.equal(u32(zip, 18), a.length, 'compressed size');
  assert.equal(u32(zip, 22), a.length, 'uncompressed size');
  assert.equal(u16(zip, 26), 5, 'name length');
  assert.equal(u16(zip, 28), 0, 'extra length');
  assert.equal(dec(zip.subarray(30, 35)), 'a.txt');
  assert.equal(dec(zip.subarray(35, 40)), 'hello');
  // Second local header follows at once.
  const second = 40;
  assert.equal(u32(zip, second), 0x04034B50);
  assert.equal(dec(zip.subarray(second + 30, second + 39)), 'dir/b.bin');
  assert.deepEqual(zip.subarray(second + 39, second + 43), b);
  // Central directory and end record.
  const eocd = zip.length - 22;
  assert.equal(u32(zip, eocd), 0x06054B50, 'EOCD signature');
  assert.equal(u16(zip, eocd + 8), 2, 'entries on this disk');
  assert.equal(u16(zip, eocd + 10), 2, 'entries in total');
  const centralSize = u32(zip, eocd + 12);
  const centralAt = u32(zip, eocd + 16);
  assert.equal(centralAt, second + 30 + 9 + 4, 'central directory starts after the last file');
  assert.equal(centralAt + centralSize + 22, zip.length, 'the archive ends with the EOCD record');
  assert.equal(u32(zip, centralAt), 0x02014B50, 'central record signature');
  assert.equal(u16(zip, centralAt + 10), 0, 'central method');
  assert.equal(u32(zip, centralAt + 42), 0, 'first central record points at offset 0');
  const secondRecord = centralAt + 46 + 5;
  assert.equal(u32(zip, secondRecord), 0x02014B50);
  assert.equal(dec(zip.subarray(secondRecord + 46, secondRecord + 55)), 'dir/b.bin');
  assert.equal(u32(zip, secondRecord + 42), second, 'second central record points at the second header');
});

test('buildZip: names are UTF-8 bytes and string data is written as UTF-8', () => {
  const zip = Zip.buildZip([{ name: 'fönt/font.css', data: 'Grüße' }], { now: NOW });
  const name = enc('fönt/font.css');
  assert.equal(u16(zip, 6) & 0x0800, 0x0800, 'UTF-8 flag');
  assert.equal(u16(zip, 26), name.length, 'name length counts bytes, not letters');
  assert.deepEqual(zip.subarray(30, 30 + name.length), name);
  assert.deepEqual(zip.subarray(30 + name.length, 30 + name.length + enc('Grüße').length), enc('Grüße'));
  assert.equal(u32(zip, 14), zlib.crc32(Buffer.from(enc('Grüße'))));
});

test('buildZip: an empty file list makes a valid empty archive', () => {
  const zip = Zip.buildZip([], { now: NOW });
  assert.equal(zip.length, 22);
  assert.equal(u32(zip, 0), 0x06054B50);
  assert.equal(u16(zip, 8), 0, 'no entries');
  assert.equal(u32(zip, 12), 0, 'central directory size');
  assert.equal(u32(zip, 16), 0, 'central directory offset');
});

test('buildZip: every entry reads back through the central directory', () => {
  const files = [
    { name: 'demo/demo.ttf', data: new Uint8Array(4096).map((_, i) => (i * 13) & 255) },
    { name: 'demo/demo.woff2', data: enc('wOF2 small') },
    { name: 'demo/fonts.css', data: '@font-face {}\n' }
  ];
  const zip = Zip.buildZip(files, { now: NOW });
  const eocd = zip.length - 22;
  const count = u16(zip, eocd + 10);
  assert.equal(count, 3);
  let at = u32(zip, eocd + 16);
  for (let i = 0; i < count; i++) {
    assert.equal(u32(zip, at), 0x02014B50);
    assert.equal(u16(zip, at + 10), 0, 'stored');
    const crc = u32(zip, at + 16);
    const size = u32(zip, at + 24);
    const nameLen = u16(zip, at + 28);
    const local = u32(zip, at + 42);
    const name = dec(zip.subarray(at + 46, at + 46 + nameLen));
    assert.equal(name, files[i].name, 'central name');
    assert.equal(u32(zip, local), 0x04034B50, 'local header');
    const dataAt = local + 30 + u16(zip, local + 26) + u16(zip, local + 28);
    const data = zip.subarray(dataAt, dataAt + size);
    const original = typeof files[i].data === 'string' ? enc(files[i].data) : files[i].data;
    assert.equal(size, original.length);
    assert.equal(crc, zlib.crc32(Buffer.from(original)), name + ' crc');
    assert.deepEqual(data, original, name + ' data');
    at += 46 + nameLen + u16(zip, at + 30) + u16(zip, at + 32);
  }
  assert.equal(at, eocd, 'central directory ends where the EOCD record starts');
});
