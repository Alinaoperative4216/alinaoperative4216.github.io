/* FontCraft — write a TrueType font (js/ttf.js).
 *
 * buildTTF(font, options) -> Uint8Array, ten tables, no library, offline:
 * OS/2, cmap, glyf, head, hhea, hmtx, loca, maxp, name, post; plus a `kern`
 * table (format 0) when the project has kerning pairs.
 *
 * - A drawn font (font.glyphs) writes .notdef and every glyph with a
 *   codepoint, in codepoint order. A single contour drawn counter-clockwise
 *   is reversed so it fills as an outer shape.
 * - An imported font (options.source = a parsed js/sfnt.js font) keeps the
 *   source glyph order and every glyph. Glyphs opened or changed in the
 *   project replace their source glyph; every other TrueType glyph is copied
 *   byte for byte from the source (hinting, composites and all). A CFF
 *   source is converted glyph by glyph into quadratic outlines.
 *
 * The plan is docs/TTF-PLAN.md. Browser: window.FontCraftTTF.
 * Node: require('./js/ttf.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftTTF = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const MASK = 0xFFFFFFFF;

  // ---- little writer over a growing byte buffer ----

  function Writer(cap) {
    this.buf = new Uint8Array(cap || 256);
    this.len = 0;
  }
  Writer.prototype.need = function (n) {
    if (this.len + n <= this.buf.length) return;
    let size = this.buf.length * 2;
    while (size < this.len + n) size *= 2;
    const next = new Uint8Array(size);
    next.set(this.buf.subarray(0, this.len));
    this.buf = next;
  };
  Writer.prototype.u8 = function (v) { this.need(1); this.buf[this.len++] = v & 0xFF; };
  Writer.prototype.u16 = function (v) { this.need(2); this.buf[this.len++] = (v >>> 8) & 0xFF; this.buf[this.len++] = v & 0xFF; };
  Writer.prototype.i16 = function (v) { this.u16(v < 0 ? v + 0x10000 : v); };
  Writer.prototype.u32 = function (v) { this.need(4); this.buf[this.len++] = (v >>> 24) & 0xFF; this.buf[this.len++] = (v >>> 16) & 0xFF; this.buf[this.len++] = (v >>> 8) & 0xFF; this.buf[this.len++] = v & 0xFF; };
  Writer.prototype.bytes = function (arr) { this.need(arr.length); this.buf.set(arr, this.len); this.len += arr.length; };
  Writer.prototype.tag = function (s) { for (let i = 0; i < 4; i++) this.u8(i < s.length ? s.charCodeAt(i) : 0x20); };
  Writer.prototype.pad4 = function () { while (this.len & 3) this.u8(0); };
  Writer.prototype.out = function () { return this.buf.slice(0, this.len); };

  function align4(n) { return (n + 3) & ~3; }

  function tableChecksum(bytes) {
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

  function clampInt(v, lo, hi, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(lo, Math.min(hi, Math.round(n)));
  }

  /* Shoelace area of a closed contour. Negative in y-up units = clockwise
   * (TrueType outer contours). */
  function signedArea(nodes) {
    let sum = 0;
    const n = nodes.length;
    for (let i = 0; i < n; i++) {
      const a = nodes[i];
      const b = nodes[(i + 1) % n];
      sum += a.x * b.y - b.x * a.y;
    }
    return sum / 2;
  }

  function contourBounds(nodes) {
    let xMin = Infinity, yMin = Infinity, xMax = -Infinity, yMax = -Infinity;
    for (const p of nodes) {
      if (p.x < xMin) xMin = p.x;
      if (p.x > xMax) xMax = p.x;
      if (p.y < yMin) yMin = p.y;
      if (p.y > yMax) yMax = p.y;
    }
    return { xMin: xMin, yMin: yMin, xMax: xMax, yMax: yMax };
  }

  function boundsOf(contours) {
    let box = null;
    for (const nodes of contours) {
      if (!nodes.length) continue;
      const b = contourBounds(nodes);
      if (!box) box = b;
      else {
        box.xMin = Math.min(box.xMin, b.xMin);
        box.yMin = Math.min(box.yMin, b.yMin);
        box.xMax = Math.max(box.xMax, b.xMax);
        box.yMax = Math.max(box.yMax, b.yMax);
      }
    }
    return box;
  }

  /* Clean contour list for writing: whole ints, inside int16, empty
   * contours dropped, one-node contours dropped. */
  function cleanContours(contours, reverseSingleCCW) {
    const out = [];
    if (!Array.isArray(contours)) return out;
    for (const nodes of contours) {
      if (!Array.isArray(nodes)) continue;
      const list = [];
      for (const n of nodes) {
        if (!n || !Number.isFinite(n.x) || !Number.isFinite(n.y)) continue;
        list.push({
          x: clampInt(n.x, -32767, 32767, 0),
          y: clampInt(n.y, -32767, 32767, 0),
          on: n.on !== false
        });
      }
      if (list.length > 1) out.push(list);
    }
    if (reverseSingleCCW && out.length === 1 && signedArea(out[0]) > 0) out[0] = out[0].slice().reverse();
    return out;
  }

  // ---- glyph entries ----

  function entryFromGlyph(glyph, gid, reverseSingleCCW) {
    const contours = cleanContours(glyph && glyph.contours, reverseSingleCCW);
    const box = boundsOf(contours);
    return {
      gid: gid,
      cp: glyph && glyph.cp !== null && glyph.cp !== undefined ? glyph.cp : null,
      advance: clampInt(glyph ? glyph.advance : 0, 0, 65535, 0),
      contours: contours,
      raw: null,
      header: box,
      headerLsb: box ? box.xMin : 0
    };
  }

  function buildEntries(font, source) {
    const modelGlyphs = font && font.glyphs ? font.glyphs : {};
    const entries = [];
    if (!source) {
      entries.push(entryFromGlyph(modelGlyphs.notdef, 0, false));
      const withCp = Object.values(modelGlyphs)
        .filter(function (g) { return g && g.cp !== null && g.cp !== undefined; })
        .sort(function (a, b) { return a.cp - b.cp; });
      for (const glyph of withCp) entries.push(entryFromGlyph(glyph, entries.length, true));
      return { entries: entries, overrides: 0, rawCopies: 0, converted: 0 };
    }

    // Source-backed: keep the source glyph order and all of its glyphs.
    const overlayByGid = new Map();
    const additions = [];
    for (const glyph of Object.values(modelGlyphs)) {
      if (!glyph) continue;
      if (glyph.cp === null || glyph.cp === undefined) {
        if (glyph.contours && glyph.contours.length) overlayByGid.set(0, glyph);
        continue;
      }
      const gid = source.hasCp(glyph.cp) ? source.gidForCp(glyph.cp) : 0;
      if (gid) overlayByGid.set(gid, glyph);
      else additions.push(glyph);
    }
    additions.sort(function (a, b) { return a.cp - b.cp; });

    let overrides = 0;
    let rawCopies = 0;
    let converted = 0;
    for (let gid = 0; gid < source.glyphCount; gid++) {
      const overlay = overlayByGid.get(gid);
      if (overlay) {
        entries.push(entryFromGlyph(overlay, gid, false));
        overrides++;
        continue;
      }
      const m = source.metrics(gid);
      const header = source.glyphHeader ? source.glyphHeader(gid) : null;
      const raw = source.rawGlyph ? source.rawGlyph(gid) : null;
      if (raw && header && header.numberOfContours !== 0) {
        entries.push({
          gid: gid,
          cp: source.cpForGid(gid),
          advance: m.advance,
          contours: null,
          raw: raw,
          header: { xMin: header.xMin, yMin: header.yMin, xMax: header.xMax, yMax: header.yMax },
          headerLsb: m.lsb
        });
        rawCopies++;
        continue;
      }
      const contours = cleanContours(source.contours(gid), false);
      converted++;
      entries.push({
        gid: gid,
        cp: source.cpForGid(gid),
        advance: m.advance,
        contours: contours,
        raw: null,
        header: boundsOf(contours),
        headerLsb: m.lsb
      });
    }
    for (const glyph of additions) {
      entries.push(entryFromGlyph(glyph, entries.length, false));
      overrides++;
    }
    return { entries: entries, overrides: overrides, rawCopies: rawCopies, converted: converted };
  }

  // ---- glyf and loca ----

  function writeSimpleGlyph(entry) {
    const w = new Writer(64);
    const contours = entry.contours || [];
    if (!contours.length) return new Uint8Array(0);
    const box = entry.header || boundsOf(contours);
    const pts = [];
    const ends = [];
    for (const nodes of contours) {
      for (const n of nodes) pts.push(n);
      ends.push(pts.length - 1);
    }
    w.i16(contours.length);
    w.i16(clampInt(box.xMin, -32767, 32767, 0));
    w.i16(clampInt(box.yMin, -32767, 32767, 0));
    w.i16(clampInt(box.xMax, -32767, 32767, 0));
    w.i16(clampInt(box.yMax, -32767, 32767, 0));
    for (const e of ends) w.u16(e);
    w.u16(0); // no instructions
    const flags = new Uint8Array(pts.length);
    const xs = new Writer(pts.length * 2);
    const ys = new Writer(pts.length * 2);
    let px = 0;
    let py = 0;
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i];
      const dx = p.x - px;
      const dy = p.y - py;
      px = p.x;
      py = p.y;
      let f = p.on ? 0x01 : 0x00;
      if (dx === 0) f |= 0x10;
      else if (dx >= -255 && dx <= 255) { f |= 0x02; if (dx > 0) f |= 0x10; xs.u8(Math.abs(dx)); }
      else { xs.i16(dx); }
      if (dy === 0) f |= 0x20;
      else if (dy >= -255 && dy <= 255) { f |= 0x04; if (dy > 0) f |= 0x20; ys.u8(Math.abs(dy)); }
      else { ys.i16(dy); }
      flags[i] = f;
    }
    w.bytes(flags);
    w.bytes(xs.out());
    w.bytes(ys.out());
    return w.out();
  }

  // ---- cmap ----

  function buildCmapFormat4(pairs) {
    const bmp = pairs.filter(function (p) { return p.cp >= 0 && p.cp <= 0xFFFE; })
      .sort(function (a, b) { return a.cp - b.cp; });
    const segments = [];
    let cur = null;
    for (const p of bmp) {
      if (cur && p.cp === cur.end + 1 && ((p.gid - cur.gid0) & 0xFFFF) === (p.cp - cur.start) && (p.cp - cur.start) < 0x7FFF) {
        cur.end = p.cp;
        cur.gidLast = p.gid;
      } else {
        cur = { start: p.cp, end: p.cp, gid0: p.gid, gidLast: p.gid };
        segments.push(cur);
      }
    }
    const segCount = segments.length + 1;
    if (16 + segCount * 8 > 65535) return null; // format 4 has a 16-bit length
    const ends = segments.map(function (s) { return s.end; }).concat([0xFFFF]);
    const starts = segments.map(function (s) { return s.start; }).concat([0xFFFF]);
    const deltas = segments.map(function (s) { return ((s.gid0 - s.start) & 0xFFFF); }).concat([1]);
    let entrySelector = 0;
    let pow = 1;
    while (pow * 2 <= segCount) { pow *= 2; entrySelector++; }
    const searchRange = pow * 2;
    const rangeShift = segCount * 2 - searchRange;
    const length = 16 + segCount * 8;
    const w = new Writer(length);
    w.u16(4);
    w.u16(length);
    w.u16(0);
    w.u16(segCount * 2);
    w.u16(searchRange);
    w.u16(entrySelector);
    w.u16(rangeShift);
    for (const e of ends) w.u16(e);
    w.u16(0);
    for (const s of starts) w.u16(s);
    for (const d of deltas) w.i16(d);
    for (let i = 0; i < segCount; i++) w.u16(0);
    return w.out();
  }

  function buildCmapFormat12(pairs) {
    const sorted = pairs.slice().sort(function (a, b) { return a.cp - b.cp; });
    const groups = [];
    let cur = null;
    for (const p of sorted) {
      if (cur && p.cp === cur.end + 1 && p.gid === cur.gid + (p.cp - cur.start)) cur.end = p.cp;
      else { cur = { start: p.cp, end: p.cp, gid: p.gid }; groups.push(cur); }
    }
    const w = new Writer(16 + groups.length * 12);
    w.u16(12);
    w.u16(0);
    w.u32(16 + groups.length * 12);
    w.u32(0);
    w.u32(groups.length);
    for (const g of groups) { w.u32(g.start); w.u32(g.end); w.u32(g.gid); }
    return w.out();
  }

  function buildCmap(pairs) {
    const fmt4 = buildCmapFormat4(pairs);
    const needs12 = pairs.some(function (p) { return p.cp > 0xFFFF || p.cp === 0xFFFF; });
    const w = new Writer(64);
    if (fmt4 && !needs12) {
      w.u16(0);
      w.u16(2);
      w.u16(0); w.u16(3); w.u32(20);
      w.u16(3); w.u16(1); w.u32(20);
      w.bytes(fmt4);
      return w.out();
    }
    // Format 12 only (it covers the whole BMP too): used when any codepoint
    // is above the BMP, or when the BMP map is too split for format 4's
    // 16-bit length (a large CJK font).
    const fmt12 = buildCmapFormat12(pairs);
    const records = fmt4 ? 4 : 2;
    const off12 = 4 + records * 8 + (fmt4 ? fmt4.length : 0);
    w.u16(0);
    w.u16(records);
    if (fmt4) {
      w.u16(0); w.u16(3); w.u32(4 + records * 8);
      w.u16(3); w.u16(1); w.u32(4 + records * 8);
    }
    w.u16(0); w.u16(4); w.u32(off12);
    w.u16(3); w.u16(10); w.u32(off12);
    if (fmt4) w.bytes(fmt4);
    w.bytes(fmt12);
    return w.out();
  }

  // ---- name ----

  function utf16be(text) {
    const out = new Uint8Array(text.length * 2);
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      out[i * 2] = (c >>> 8) & 0xFF;
      out[i * 2 + 1] = c & 0xFF;
    }
    return out;
  }

  function postScriptNameFor(family, style) {
    let s = (String(family || '') + ' ' + String(style || '')).replace(/[^A-Za-z0-9]+/g, '');
    if (!s) s = 'FontCraft';
    return s.slice(0, 63);
  }

  function buildName(font) {
    const family = String(font.family || 'Untitled font').slice(0, 64);
    const style = String(font.style || 'Regular').slice(0, 32);
    const full = style.toLowerCase() === 'regular' ? family : family + ' ' + style;
    const ids = [
      [1, family],
      [2, style],
      [3, family + ' ' + style + ' FontCraft'],
      [4, full],
      [5, 'Version 1.0'],
      [6, postScriptNameFor(family, style)]
    ];
    if (font.designer) ids.push([9, String(font.designer).slice(0, 80)]);
    if (font.licence) ids.push([13, String(font.licence).slice(0, 240)]);
    ids.sort(function (a, b) { return a[0] - b[0]; });
    const strings = ids.map(function (r) { return utf16be(r[1]); });
    const recordsLen = 6 + ids.length * 12;
    let storageLen = 0;
    for (const s of strings) storageLen += s.length;
    const w = new Writer(recordsLen + storageLen);
    w.u16(0);
    w.u16(ids.length);
    w.u16(recordsLen);
    let off = 0;
    for (let i = 0; i < ids.length; i++) {
      w.u16(3); w.u16(1); w.u16(0x0409); w.u16(ids[i][0]); w.u16(strings[i].length); w.u16(off);
      off += strings[i].length;
    }
    for (const s of strings) w.bytes(s);
    return w.out();
  }

  // ---- head, hhea, maxp, hmtx, loca, OS/2, post ----

  function buildHead(font, entries, created, modified) {
    const w = new Writer(54);
    let xMin = 32767, yMin = 32767, xMax = -32768, yMax = -32768;
    let any = false;
    for (const e of entries) {
      if (!e.header) continue;
      any = true;
      xMin = Math.min(xMin, e.header.xMin);
      yMin = Math.min(yMin, e.header.yMin);
      xMax = Math.max(xMax, e.header.xMax);
      yMax = Math.max(yMax, e.header.yMax);
    }
    if (!any) { xMin = yMin = xMax = yMax = 0; }
    const macStyle = (/bold/i.test(font.style || '') ? 1 : 0) | (/italic|oblique/i.test(font.style || '') ? 2 : 0);
    w.u32(0x00010000);
    w.u32(0x00010000);
    w.u32(0); // checkSumAdjustment, set last
    w.u32(0x5F0F3CF5);
    w.u16(0x000B);
    w.u16(clampInt(font.unitsPerEm, 16, 16384, 1000));
    w.bytes(new Uint8Array(16)); // created, modified: filled by caller
    w.i16(clampInt(xMin, -32768, 32767, 0));
    w.i16(clampInt(yMin, -32768, 32767, 0));
    w.i16(clampInt(xMax, -32768, 32767, 0));
    w.i16(clampInt(yMax, -32768, 32767, 0));
    w.u16(macStyle);
    w.u16(8);
    w.i16(2);
    w.i16(1); // indexToLocFormat: long
    w.i16(0);
    const out = w.out();
    const dv = new DataView(out.buffer, out.byteOffset, out.byteLength);
    // created and modified are LONGDATETIME (int64): high word 0, low word the seconds.
    dv.setUint32(20, 0, false);
    dv.setUint32(24, created, false);
    dv.setUint32(28, 0, false);
    dv.setUint32(32, modified, false);
    return out;
  }

  function buildHhea(font, entries) {
    let advMax = 0;
    let minLsb = 32767;
    let minRsb = 32767;
    let xMaxExtent = -32768;
    for (const e of entries) {
      advMax = Math.max(advMax, e.advance);
      if (!e.header) continue;
      const width = e.header.xMax - e.header.xMin;
      const lsb = e.headerLsb !== undefined ? e.headerLsb : e.header.xMin;
      const rsb = e.advance - (lsb + width);
      minLsb = Math.min(minLsb, lsb);
      minRsb = Math.min(minRsb, rsb);
      xMaxExtent = Math.max(xMaxExtent, lsb + width);
    }
    if (minLsb === 32767) { minLsb = 0; minRsb = 0; xMaxExtent = 0; }
    const w = new Writer(36);
    w.u32(0x00010000);
    w.i16(clampInt(font.ascender, -32768, 32767, 800));
    w.i16(clampInt(font.descender, -32768, 32767, -200));
    w.i16(0);
    w.u16(clampInt(advMax, 0, 65535, 0));
    w.i16(clampInt(minLsb, -32768, 32767, 0));
    w.i16(clampInt(minRsb, -32768, 32767, 0));
    w.i16(clampInt(xMaxExtent, -32768, 32767, 0));
    w.i16(1); w.i16(0); w.i16(0);
    w.i16(0); w.i16(0); w.i16(0); w.i16(0);
    w.i16(0);
    w.u16(entries.length);
    return w.out();
  }

  function buildMaxp(entries) {
    let maxPoints = 0;
    let maxContours = 0;
    for (const e of entries) {
      if (!e.contours) continue;
      let pts = 0;
      for (const c of e.contours) pts += c.length;
      maxPoints = Math.max(maxPoints, pts);
      maxContours = Math.max(maxContours, e.contours.length);
    }
    const w = new Writer(32);
    w.u32(0x00010000);
    w.u16(entries.length);
    w.u16(maxPoints);
    w.u16(maxContours);
    w.u16(0); w.u16(0);
    w.u16(2);
    for (let i = 0; i < 8; i++) w.u16(0); // twilight, storage, functions, instructions, stack, instruction size, component elements, component depth
    return w.out();
  }

  function buildHmtx(entries) {
    const w = new Writer(entries.length * 4);
    for (const e of entries) {
      w.u16(clampInt(e.advance, 0, 65535, 0));
      const lsb = e.header ? (e.headerLsb !== undefined ? e.headerLsb : e.header.xMin) : 0;
      w.i16(clampInt(lsb, -32768, 32767, 0));
    }
    return w.out();
  }

  function buildLoca(offsets) {
    const w = new Writer(offsets.length * 4);
    for (const o of offsets) w.u32(o);
    return w.out();
  }

  function buildOS2(font, entries, pairs) {
    const upm = clampInt(font.unitsPerEm, 16, 16384, 1000);
    const bold = /bold/i.test(font.style || '');
    const italic = /italic|oblique/i.test(font.style || '');
    const hasAscii = pairs.some(function (p) { return (p.cp >= 65 && p.cp <= 90) || (p.cp >= 97 && p.cp <= 122); });
    const hasLatin1 = pairs.some(function (p) { return p.cp >= 0xA0 && p.cp <= 0xFF; });
    let first = 0xFFFF;
    let last = 0xFFFF;
    if (pairs.length) {
      const bmp = pairs.map(function (p) { return p.cp; }).filter(function (cp) { return cp >= 0 && cp <= 0xFFFF; }).sort(function (a, b) { return a - b; });
      first = bmp.length ? bmp[0] : 0xFFFF;
      last = bmp.length ? bmp[bmp.length - 1] : 0xFFFF;
    }
    if (first === 0xFFFF && last === 0xFFFF) { first = 0; last = 0; }
    let yMax = 0;
    let yMin = 0;
    for (const e of entries) {
      if (!e.header) continue;
      yMax = Math.max(yMax, e.header.yMax);
      yMin = Math.min(yMin, e.header.yMin);
    }
    const w = new Writer(96);
    w.u16(3); // version
    w.i16(Math.round(entries.reduce(function (s, e) { return s + e.advance; }, 0) / Math.max(1, entries.length)));
    w.u16(bold ? 700 : 400);
    w.u16(5);
    w.u16(0); // fsType: installable
    w.i16(650); w.i16(600); w.i16(0); w.i16(75);
    w.i16(650); w.i16(600); w.i16(0); w.i16(350);
    w.i16(50); w.i16(250);
    w.i16(0);
    w.bytes(new Uint8Array(10)); // panose
    w.u32(hasAscii ? 1 : 0);
    w.u32(hasLatin1 ? 2 : 0);
    w.u32(0);
    w.u32(0);
    for (let i = 0; i < 4; i++) w.u8('FCFT'.charCodeAt(i));
    const fsSelection = italic ? 0x0001 : (bold ? 0x0020 : 0x0040);
    w.u16(fsSelection);
    w.u16(clampInt(first, 0, 0xFFFF, 0));
    w.u16(clampInt(last, 0, 0xFFFF, 0));
    w.i16(clampInt(font.ascender, -32768, 32767, 800));
    w.i16(clampInt(font.descender, -32768, 32767, -200));
    w.i16(0);
    w.u16(clampInt(Math.max(font.ascender, yMax, 0), 0, 65535, 0));
    w.u16(clampInt(Math.max(-Math.min(font.descender, yMin, 0), 0), 0, 65535, 0));
    w.u32(hasAscii ? 1 : 0);
    w.u32(0);
    w.i16(clampInt(font.xHeight, -32768, 32767, Math.round(upm / 2)));
    w.i16(clampInt(font.capHeight, -32768, 32767, Math.round(upm * 0.7)));
    w.u16(0);
    w.u16(32);
    w.u16(0);
    return w.out();
  }

  function buildPost() {
    const w = new Writer(32);
    w.u32(0x00030000);
    w.u32(0);
    w.i16(-100);
    w.i16(50);
    w.u32(0);
    for (let i = 0; i < 5; i++) w.u32(0);
    return w.out();
  }

  // ---- assembly ----

  /* kern table (version 0, one horizontal format 0 subtable) from the
   * project's kerning pairs. Pairs are matched by the codepoint of each
   * glyph name, so pairs on source glyphs work too. Returns null when there
   * are no usable pairs. */
  function buildKern(font, entries) {
    const pairs = Array.isArray(font.kerning) ? font.kerning : [];
    if (!pairs.length) return null;
    const gidByCp = new Map();
    for (const e of entries) {
      if (e.cp !== null && e.cp !== undefined) gidByCp.set(e.cp, e.gid);
    }
    const glyphs = font.glyphs || {};
    const seen = new Set();
    const list = [];
    for (const p of pairs) {
      if (!p) continue;
      const left = glyphs[p.left];
      const right = glyphs[p.right];
      if (!left || !right || left.cp === null || left.cp === undefined || right.cp === null || right.cp === undefined) continue;
      const lg = gidByCp.get(left.cp);
      const rg = gidByCp.get(right.cp);
      if (lg === undefined || rg === undefined) continue;
      const value = clampInt(p.value, -32768, 32767, 0);
      if (value === 0) continue;
      const key = lg * 65536 + rg;
      if (seen.has(key)) continue;
      seen.add(key);
      list.push({ key: key, left: lg, right: rg, value: value });
    }
    if (!list.length) return null;
    list.sort(function (a, b) { return a.key - b.key; });
    const n = list.length;
    let pow = 1;
    let sel = 0;
    while (pow * 2 <= n) { pow *= 2; sel++; }
    const w = new Writer(14 + 6 * n);
    w.u16(0); // version
    w.u16(1); // nTables
    w.u16(0); // subtable version
    w.u16(14 + 6 * n); // subtable length
    w.u16(0x0001); // coverage: format 0 (high byte), horizontal (bit 0)
    w.u16(n);
    w.u16(pow * 6); // searchRange
    w.u16(sel); // entrySelector
    w.u16(n * 6 - pow * 6); // rangeShift
    for (const p of list) {
      w.u16(p.left);
      w.u16(p.right);
      w.i16(p.value);
    }
    return w.out();
  }

  function entrySelectorFor(n) {
    let e = 0;
    let p = 1;
    while (p * 2 <= n) { p *= 2; e++; }
    return { searchRange: p * 16, entrySelector: e, rangeShift: n * 16 - p * 16 };
  }

  /* tables: [{ tag, data }] in any order -> complete sfnt bytes. */
  function assemble(tables) {
    const sorted = tables.slice().sort(function (a, b) { return a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0; });
    const n = sorted.length;
    const sel = entrySelectorFor(n);
    const w = new Writer(12 + 16 * n + sorted.reduce(function (s, t) { return s + align4(t.data.length); }, 0));
    w.u32(0x00010000);
    w.u16(n);
    w.u16(sel.searchRange);
    w.u16(sel.entrySelector);
    w.u16(sel.rangeShift);
    let offset = 12 + 16 * n;
    const directory = [];
    for (const t of sorted) {
      directory.push({ tag: t.tag, checksum: tableChecksum(t.data), offset: offset, length: t.data.length, data: t.data });
      offset += align4(t.data.length);
    }
    for (const d of directory) {
      w.tag(d.tag);
      w.u32(d.checksum);
      w.u32(d.offset);
      w.u32(d.length);
    }
    for (const d of directory) {
      w.bytes(d.data);
      w.pad4();
    }
    const file = w.out();
    // head.checkSumAdjustment = 0xB1B0AFBA - checksum(whole file, field = 0)
    const headDir = directory.find(function (d) { return d.tag === 'head'; });
    if (headDir) {
      const total = tableChecksum(file);
      const adjustment = (0xB1B0AFBA - total) >>> 0;
      new DataView(file.buffer, file.byteOffset, file.byteLength).setUint32(headDir.offset + 8, adjustment, false);
    }
    return file;
  }

  /* buildTTF(font, { now?, source? }) -> Uint8Array */
  function buildTTF(font, options) {
    const opt = options && typeof options === 'object' ? options : {};
    const source = opt.source || null;
    const built = buildEntries(font || {}, source);
    const entries = built.entries;

    // glyf + loca
    const glyfWriter = new Writer(1024);
    const offsets = [];
    for (const e of entries) {
      offsets.push(glyfWriter.len);
      if (e.raw && e.raw.length) glyfWriter.bytes(e.raw);
      else if (e.contours && e.contours.length) glyfWriter.bytes(writeSimpleGlyph(e));
      while (glyfWriter.len & 3) glyfWriter.u8(0);
    }
    offsets.push(glyfWriter.len);
    let glyf = glyfWriter.out();
    // A font with no outlines at all gets a 4-byte glyf table: OpenType
    // sanitizers (the browser's FontFace check) refuse a zero-length glyf.
    if (!glyf.length) glyf = new Uint8Array(4);

    // cmap pairs: source mapping (if any) plus every project glyph with a codepoint
    const pairMap = new Map();
    if (source) {
      for (const [cp, gid] of source.cmap.cpToGid) pairMap.set(cp, gid);
    }
    for (const e of entries) {
      if (e.cp === null || e.cp === undefined) continue;
      if (e.contours || (!source && e.gid >= 0)) pairMap.set(e.cp, e.gid);
      else if (source && pairMap.has(e.cp)) { /* keep source mapping */ }
      else pairMap.set(e.cp, e.gid);
    }
    const pairs = [];
    for (const [cp, gid] of pairMap) pairs.push({ cp: cp, gid: gid });

    const nowMs = opt.now !== undefined ? (opt.now instanceof Date ? opt.now.getTime() : Number(opt.now)) : Date.now();
    const created = clampInt(Math.floor(nowMs / 1000) + 2082844800, 0, 0xFFFFFFFF, 2082844800);
    const modified = created;

    const tables = [
      { tag: 'OS/2', data: buildOS2(font || {}, entries, pairs) },
      { tag: 'cmap', data: buildCmap(pairs) },
      { tag: 'glyf', data: glyf },
      { tag: 'head', data: buildHead(font || {}, entries, created, modified) },
      { tag: 'hhea', data: buildHhea(font || {}, entries) },
      { tag: 'hmtx', data: buildHmtx(entries) },
      { tag: 'loca', data: buildLoca(offsets) },
      { tag: 'maxp', data: buildMaxp(entries) },
      { tag: 'name', data: buildName(font || {}) },
      { tag: 'post', data: buildPost() }
    ];
    const kern = buildKern(font || {}, entries);
    if (kern) tables.push({ tag: 'kern', data: kern });
    return assemble(tables);
  }

  return {
    buildTTF: buildTTF,
    tableChecksum: tableChecksum,
    signedArea: signedArea,
    cleanContours: cleanContours
  };
});
