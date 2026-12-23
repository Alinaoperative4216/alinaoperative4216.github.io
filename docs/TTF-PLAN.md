# FontCraft — TrueType (`.ttf`) export plan (Build 3)

Last update: December 23, 2026.

This is the build plan for the first font file FontCraft writes: a TrueType
`.ttf`, written in the page, offline, with no library. The goal is a file that
loads with the browser's `FontFace` API, draws real words, and installs on a
desktop. Everything here is a plan for Build 3; none of it is built yet.

## 1. Input and output

- **Input:** the font project from `js/model.js` (`cleanFont` first): 1000
  units per em, integer node coordinates, closed contours of quadratic nodes
  `{ x, y, on }`, advance width per glyph.
- **Output:** `js/ttf.js` exports `buildTTF(font, options?)` → `Uint8Array`.
  No DOM, no storage; `options.now` is a `Date` or epoch ms for the timestamps
  (so tests are deterministic).
- **Download (UI):** the **TTF** button in the Export group saves
  `<family>-<style>.ttf` and the status line shows the byte size, table count
  and glyph count.

## 2. File shape (sfnt)

A TrueType file is a big-endian container:

1. **Offset table (12 bytes):** `sfntVersion` = `0x00010000` (TrueType
   outlines), `numTables`, `searchRange`, `entrySelector`, `rangeShift`.
   For 10 tables: `searchRange = 16 * 2^floor(log2(10)) = 128`,
   `entrySelector = 3`, `rangeShift = 160 - 128 = 32`.
2. **Table directory:** 16 bytes per table: 4-byte tag, `checkSum` (uint32),
   `offset` (uint32), `length` (uint32). **Tables are sorted by tag** in the
   directory (and written in that order), each padded to a 4-byte boundary
   with zeros.
3. **Table checksum:** sum all big-endian uint32 words of the table (pad the
   last word with zeros). `head.checkSumAdjustment` is computed last:
   `0xB1B0AFBA − (checksum of the whole file with checkSumAdjustment = 0)`.
   With this set, the checksum of the whole file equals `0xB1B0AFBA`.

Tables, in tag order: `OS/2`, `cmap`, `glyf`, `head`, `hhea`, `hmtx`, `loca`,
`maxp`, `name`, `post`.

## 3. Glyph order and index

- Glyph index 0 is `.notdef` (required).
- Then every glyph with a codepoint, in `glyphList(font)` order (codepoint
  ascending). `numGlyphs = 1 + codepoint glyphs`.
- Keep one `indexByCp` map for `cmap` and a `names` array for debugging.

## 4. Tables

### `head` — version 1.0, 54 bytes
`fontRevision` 1.0, `checkSumAdjustment` (see above), `magicNumber`
`0x5F0F3CF5`, `flags` `0x000B`, `unitsPerEm` (1000), `created` and `modified`
(seconds since 1904-01-01 UTC), `xMin`, `yMin`, `xMax`, `yMax` = the union of
all glyph bounds (clamped to int16), `macStyle` 0 (`1` if style is Bold, `2`
if Italic), `lowestRecPPEM` 8, `fontDirectionHint` 2, `indexToLocFormat` 1
(32-bit `loca` — simpler and always safe), `glyphDataFormat` 0.

### `hhea` — version 1.0, 36 bytes
`ascender` (font.ascender), `descender` (font.descender, negative),
`lineGap` 0, `advanceWidthMax` (largest advance), `minLeftSideBearing`,
`minRightSideBearing`, `xMaxExtent`, `caretSlopeRise` 1, `caretSlopeRun` 0,
`caretOffset` 0, 4 reserved zeros, `metricDataFormat` 0,
`numberOfHMetrics = numGlyphs` (one full metric per glyph — no trailing
compression in v1).

### `maxp` — version 1.0, 32 bytes
`numGlyphs`, `maxPoints` (largest point count of one glyph, all contours),
`maxContours` (largest contour count of one glyph), then zeros for the
composite and hinting fields, `maxZones` 2, everything else 0.

### `hmtx`
For each glyph in order: `advanceWidth` (uint16, clamped 0…65535; model limit
4000), `lsb` (int16): the glyph's `xMin` from `glyphBounds`, or 0 when the
glyph has no outline (e.g. space).

### `loca`
`numGlyphs + 1` uint32 offsets into `glyf` (because `indexToLocFormat` is 1).
`loca[i]` is the byte offset of glyph `i` in `glyf`; `loca[i+1] − loca[i]` is
its length. An empty glyph (no contours) has equal offsets (length 0).
Every glyph's data is padded with zeros to a 4-byte boundary.

### `glyf`
For each glyph:

- **Empty glyph** (no contours): zero bytes.
- **Simple glyph:**
  - header: `numberOfContours` (int16), `xMin`, `yMin`, `xMax`, `yMax`
    (int16, from `glyphBounds`);
  - `endPtsOfContours[numberOfContours]` (uint16): the index of the last
    point of each contour, cumulative (first contour: `n0 − 1`, second:
    `n0 + n1 − 1`, …);
  - `instructionLength` = 0 (uint16) — no hinting in v1;
  - `flags[]`: one byte per point, with repeat compression (`REPEAT_FLAG`
    0x08). Bits: `ON_CURVE_POINT` 0x01 when `node.on`; `X_SHORT_VECTOR`
    0x02; `Y_SHORT_VECTOR` 0x04; `X_IS_SAME_OR_POSITIVE_X_SHORT_VECTOR`
    0x10; `Y_IS_SAME_OR_POSITIVE_Y_SHORT_VECTOR` 0x20;
  - `xCoordinates[]`: deltas from the previous point (first point from 0),
    using int8 (with short flag; positive uses 0x10, negative does not) or
    int16 when the delta does not fit in −255…255;
  - `yCoordinates[]`: the same for y.
- Points are the nodes in contour order, rounded to ints (the model already
  stores ints) and clamped to −32767…32767. Skip contours with 0 nodes.
- Off-curve runs: consecutive off-curve points are legal in TrueType; no
  conversion is needed.
- **Winding:** TrueType fills with the non-zero rule. Outer contours run
  **clockwise**, holes run counter-clockwise. The shape tools already make
  clockwise contours. The pen keeps the user's direction. Build 3 adds a
  **Reverse outline** button in the Inspector for the picked contour so the
  user can make a hole; v1 also auto-reverses a glyph that has exactly one
  contour and runs counter-clockwise (a single outline should be an outer one).

### `cmap`
- Header: version 0, `numTables = 2` (or 1):
  - platform 0 (Unicode), encoding 3 (Unicode 2.0 BMP), format 4 subtable;
  - platform 3 (Windows), encoding 1 (Unicode BMP), the same format 4
    subtable (both records may point at the same subtable bytes).
- **Format 4** (segment mapping):
  - header: format 4, `length`, `language` 0, `segCountX2`, `searchRange`
    (`2 * 2^floor(log2(segCount))`), `entrySelector`, `rangeShift`;
  - `endCode[]`, reserved `0`, `startCode[]`, `idDelta[]` (int16),
    `idRangeOffset[]` (uint16, all 0);
  - one sentinel segment `start = end = 0xFFFF`, `idDelta = 1`;
  - for each run of consecutive codepoints that map to consecutive glyph
    indices: `idDelta = (glyphIndex − codepoint) mod 65536`;
  - only BMP codepoints (`< 0x10000`). Glyphs above the BMP are skipped with
    a note in the export status; format 12 is a later build.

### `name`
Format 0. Names: 1 family, 2 style, 3 unique ID (`<family> <style> FontCraft`),
4 full name (`<family> <style>`, or the family when the style is Regular),
5 version (`Version 1.0`), 6 PostScript name (ASCII letters and digits from
family + style, no spaces, max 63 chars). Records: platform 3 (Windows),
encoding 1 (Unicode BMP), language 0x0409, UTF-16BE strings; records sorted by
platform, encoding, language, name ID. One platform is enough to install on
Windows, macOS and Linux.

### `OS/2` — version 3
- `xAvgCharWidth` (mean advance of non-empty glyphs), `usWeightClass` 400
  (700 if Bold), `usWidthClass` 5, `fsType` 0;
- subscript, superscript, strikeout and family class fields: defaults (as in
  the OpenType spec);
- `panose` 10 zero bytes; `ulUnicodeRange1‑4`: Basic Latin bit (bit 0) when
  A–Z or a–z is present, plus the Latin-1 bit when any U+00A0–U+00FF glyph is
  present;
- `achVendID` = `FCFT`;
- `fsSelection`: `0x0040` (regular) for Regular, `0x0020` (bold) for Bold,
  `0x0001` (italic) for Italic;
- `usFirstCharIndex` / `usLastCharIndex` = smallest / largest mapped codepoint;
- `sTypoAscender` = ascender, `sTypoDescender` = descender, `sTypoLineGap` 0;
- `usWinAscent` = max(ascender, yMax), `usWinDescent` = −min(descender, yMin)
  (both clamped to uint16);
- `ulCodePageRange1`: bit 0 (Latin 1) when ASCII letters are present;
- `sxHeight` = xHeight, `sCapHeight` = capHeight; `usDefaultChar` 0,
  `usBreakChar` 32, `usMaxContext` 0.

### `post` — version 3.0
`italicAngle` 0, `underlinePosition` −100, `underlineThickness` 50,
`isFixedPitch` 0, the four memory fields 0. Version 3.0 stores no glyph names
(smaller file); version 2.0 names can come later if an editor needs them.

### Shared base check (ABDCraft = `storytold/fontcraft`)

The ArtCraft FontCraft font manager (`storytold/fontcraft`, Rust) reads the same
outline tables this plan writes: `head`, `hhea`, `maxp`, `OS/2`, `hmtx`,
`cmap`, `name`, `post`, `glyf`, `loca`. A FontCraft `.ttf` should therefore
also open in that app's library and Info tab. Two small additions follow from
its Info tab (designer, licence):

- Add optional `designer` and `licence` text fields to the font model and
  project file. When set, write `name` ID 9 (designer) and ID 13 (licence
description) as UTF-16BE records; when empty, write no record.
- Name the **Craft Fonts store** in the Export text as the place to put the
  file: macOS `~/Library/Application Support/Craft Fonts`, Windows
  `%LOCALAPPDATA%\Craft Fonts`, Linux and the BSDs `$XDG_DATA_HOME/craft-fonts`.

## 5. Code layout

    js/ttf.js            buildTTF(font, options) -> Uint8Array; table writers
    test/ttf.test.js     node --test: structure, checksums, round trip

Inside `js/ttf.js`:

- small writers: `bytes`, `u16`, `i16`, `u32`, `tag`, `pad4`, `tableChecksum`;
- table builders: `buildHead`, `buildHhea`, `buildMaxp`, `buildHmtx`,
  `buildLoca`, `buildGlyf`, `buildCmap`, `buildName`, `buildOS2`, `buildPost`;
- `buildTTF` assembles the tables sorted by tag, sets offsets, sets
  `checkSumAdjustment` last, returns the `Uint8Array`.

UMD-style like `js/model.js`: `window.FontCraftTTF` in the page,
`require('./js/ttf.js')` in Node.

## 6. Tests (node --test)

1. **Container:** sfnt version `0x00010000`; directory has 10 tables; tags
   sorted; every offset is 4-byte aligned and inside the file; every table
   checksum matches a fresh sum of its bytes.
2. **Whole-file checksum:** the sum of all uint32 words of the file equals
   `0xB1B0AFBA`.
3. **Reader round trip (a tiny reader in the test):**
   - `head.magicNumber` = `0x5F0F3CF5`, `unitsPerEm` 1000, `indexToLocFormat` 1;
   - `maxp.numGlyphs` = 1 + codepoint glyphs; glyph 0 is `.notdef`;
   - `hmtx` advances match the model (space 300, A 600, edited advances);
   - `cmap` format 4 maps `A` → its glyph index and maps an unmapped
     codepoint to 0;
   - `loca` is non-decreasing; a space has `loca[i] == loca[i + 1]`;
   - the `A` glyph header has the same bounds as `glyphBounds` and the point
     count of all its contours; rectangle corners and ellipse controls read
     back exactly.
4. **Timestamps:** pass `{ now: new Date(0) }`; output is identical twice.
5. **Limits:** very long family name is cut; glyph above U+FFFF is skipped
   and noted; empty font (no glyphs with outlines) still builds.
6. **No mutation:** `buildTTF` does not change the font object.

## 7. Browser check (acceptance for Build 3)

In the page, after export:

    const face = new FontFace('FontCraftCheck', bytes.buffer);
    await face.load();
    document.fonts.add(face);
    // draw a sample word on a canvas with 'FontCraftCheck' and check that
    // the canvas has ink where the fallback font would differ

The Export panel shows: "Font check: pass" (or the failure). A manual check:
draw letters A, B, O (one outer contour, with a counter), a curve from the
pen, export, install on a desktop, and open it in PressCraft.

## 8. Edge cases

- Control points outside the advance box: `lsb` can be negative (`xMin` is
  signed); `xMaxExtent` uses the real bounds.
- Contour with one point or two points: keep (TrueType allows it), but it
  fills nothing; the Erase tool can remove it.
- Glyph with an all-off-curve contour: legal in TrueType; the renderer and
  the exporter both handle it.
- Advance 0: allowed; `hmtx` writes 0.
- Negative or over-limit coordinates: already clamped by `js/model.js` to
  ±4000, inside int16.
- `glyf` length 0 for empty glyphs: no header bytes at all.

## 9. Not in Build 3

- **Kerning:** the `font.kerning` pairs are not written yet. TrueType kerning
  goes in a `kern` table or a `GPOS` feature; that is a Build 4 item, with
  the spacing tools.
- **Hinting instructions, composite glyphs, CFF/`.otf`, `.woff`/`.woff2`.**
- **Unicode above the BMP** (emoji, CJK extension B): skipped in v1; format 12
  `cmap` later.

## 10. Build 3 checklist

- [ ] `js/ttf.js` with the ten tables and `buildTTF`
- [ ] `test/ttf.test.js` (the checks in section 6) — all pass
- [ ] Export group: **TTF** button live; download + status line + Font check
- [ ] Inspector: **Reverse outline** button for the picked contour
- [ ] Docs: SPEC, HANDOFF, API-MAP, README, VERSION, build 3; `?v=` marks
- [ ] Live: export a test font, load it with `FontFace`, draw a sample word
