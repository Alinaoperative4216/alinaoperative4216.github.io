# FontCraft — TrueType (`.ttf`) export and font import — as built in Build 3

Last update: December 23, 2026 (Build 3).

This page was the Build 3 plan. It now records what the build does, so the code
and the notes stay in step. All of it is built and tested.

## 1. What Build 3 adds

- **Write a `.ttf`** in the page, offline, with no library: `js/ttf.js`
  exports `buildTTF(font, { now?, source? })` → `Uint8Array`.
- **Read fonts** in the page, offline, with no library: `js/sfnt.js` exports
  `parse(bytes)` → a `SfntFont` that gives glyph contours, advances, metrics
  and names. TrueType (`glyf`) and OpenType CFF (`.otf`) are read.
- **Edit in vector mode:** imported fonts open on the same canvas and tools as
  drawn glyphs. TrueType nodes stay exact. CFF cubic curves become quadratic
  nodes within 0.25 font unit (`CURVE_TOLERANCE`), by adaptive halving
  (`cubicToQuadratics`, `cubicError`). Nothing is rasterized.
- **Source-backed projects:** the font bytes stay in the browser (IndexedDB
  `fontcraft` → `sources`, keyed by a hash of the bytes). The project holds
  only the glyphs you edit or add, plus a `source` link
  `{ key, file, format, glyphs }`. TTF export merges the two.
- **Vector tools:** `js/vector.js` (`Remove overlap`) uses the plugin polygon
  clipper `js/vendor/craft-polyclip.js` (PluginsCraft
  `include/craft-polyclip.js`, polygon-clipping 0.15.7, MIT). Curves are
  flattened only for the clipping sum at 0.15 unit (`DEFAULT_TOLERANCE`); the
  result is written back as on-curve vector nodes, outer shapes clockwise and
  holes counter-clockwise.
- **The Craft Fonts catalog:** `js/craft-fonts.js` lists the 7 files (6
  families) of `xoxide101/craft-fonts` at commit
  `3d9ab3a132ed0eff457e424226a435a901da30d3`. The left **Craft Fonts** tab
  imports a file from the pinned raw URL (`raw.githubusercontent.com`) or from
  a local file ("Pick a font file…").

## 2. File shape (sfnt)

Big-endian container:

1. **Offset table (12 bytes):** `sfntVersion` = `0x00010000` (TrueType
   outlines; `OTTO` is only read, never written), `numTables`,
   `searchRange`, `entrySelector`, `rangeShift`. For 10 tables:
   `searchRange = 128`, `entrySelector = 3`, `rangeShift = 32`.
2. **Table directory:** 16 bytes per table (4-byte tag, `checkSum`, `offset`,
   `length`), sorted by tag, each table padded to 4 bytes with zeros.
3. **Checksum:** sum of big-endian uint32 words (last word zero-padded).
   `head.checkSumAdjustment = 0xB1B0AFBA − (whole-file checksum with the
   field zeroed)`; the whole file then sums to `0xB1B0AFBA`.

Tables, in tag order: `OS/2`, `cmap`, `glyf`, `head`, `hhea`, `hmtx`, `loca`,
`maxp`, `name`, `post` — the same ten the ABDCraft font manager reads.

## 3. Glyph order and merge

- Glyph 0 is `.notdef`. Then every glyph with a codepoint, by codepoint
  ascending.
- **Plain project (no source):** all glyphs come from the model. A single
  contour that runs counter-clockwise is reversed so it fills (two or more
  contours keep the drawn direction; use **Reverse outline** to change it).
- **Source-backed project:**
  - unchanged source glyphs are copied raw from the source `glyf` table
    (byte for byte) or, for CFF sources, converted from their charstrings;
  - edited glyphs (an overlay glyph with the same codepoint) replace the
    source glyph;
  - added glyphs (codepoints the source lacks) are appended; `cmap`, `hmtx`,
    `maxp`, `loca` and `head` bounds are rebuilt for the whole set.
  - Composite source glyphs that are copied raw stay composite; CFF sources
    have no composites (charset glyphs are already flat), and a composite
    glyph opened for editing is flattened to its final contour nodes.
- The model limits: 1024 overlay glyphs, 128 contours, 2048 nodes per
  contour, advance and coordinate 16384, units per em 16–16384.

## 4. Tables

### `head` — version 1.0, 54 bytes
`fontRevision` 1.0, `checkSumAdjustment`, `magicNumber` `0x5F0F3CF5`,
`flags` `0x000B`, `unitsPerEm` (the font's own), `created` and `modified` as
seconds since 1904-01-01 UTC (int64), `xMin/yMin/xMax/yMax` the union of glyph
bounds (int16), `macStyle` 0 (`1` Bold, `2` Italic), `lowestRecPPEM` 8,
`fontDirectionHint` 2, `indexToLocFormat` 1 (32-bit `loca`), `glyphDataFormat` 0.

### `hhea` — version 1.0, 36 bytes
`ascender`, `descender`, `lineGap` 0, `advanceWidthMax` (largest advance among
the written glyphs), `minLeftSideBearing`, `minRightSideBearing`, `xMaxExtent`,
`caretSlopeRise` 1, `caretSlopeRun` 0, `caretOffset` 0, reserved zeros,
`metricDataFormat` 0, `numberOfHMetrics = numGlyphs`.

### `maxp` — version 1.0, 32 bytes
`numGlyphs`, `maxPoints` (largest point count of one written glyph),
`maxContours` (largest contour count), zeros for composite/hinting fields,
`maxZones` 2. `maxPoints`/`maxContours` come from the written glyphs; raw
copied composite glyphs report their flattened component totals.

### `hmtx`
Per glyph: `advanceWidth` (uint16, clamped 0…16384), `lsb` (int16): `xMin`
from `glyphBounds`, 0 for an empty glyph.

### `loca`
`numGlyphs + 1` uint32 offsets into `glyf`; empty glyphs have equal offsets.
Every glyph is padded to 4 bytes.

### `glyf`
- Empty glyph: zero bytes.
- Simple glyph: `numberOfContours`, bounds, `endPtsOfContours`,
  `instructionLength` 0, flags with repeat compression, x and y deltas.
  Points are integer model nodes clamped to ±16384.
- Raw copy (source TrueType glyph not edited): the source bytes, as they are.

### `cmap`
- **Format 4** for BMP-only, compact maps: platform 0/encoding 3 and platform
  3/encoding 1 pointing at the same subtable; segments for runs of
  consecutive codepoints with `idRangeOffset` 0 plus the `0xFFFF` sentinel.
- **Format 12** whenever a codepoint is above the BMP, or when format 4 would
  be too long (its 16-bit `length` covers about 8180 segments; the CFF CJK
  font needs more): platform 0/encoding 4 and platform 3/encoding 10, groups
  of consecutive codepoints. When format 12 is used, format 4 is left out.

### `name`
Format 0, one platform: Windows (3), encoding 1, language `0x0409`, UTF-16BE.
Name IDs: 1 family, 2 style, 3 unique ID (`<family> <style> FontCraft`),
4 full name, 5 version (`Version 1.0`), 6 PostScript name (ASCII, max 63),
9 designer (when set), 13 licence description (when set). Records sorted.
Family and style are cut to 64 and 32 characters.

### `OS/2` — version 3
`xAvgCharWidth`, `usWeightClass` (400, 700 for Bold), `usWidthClass` 5,
`fsType` 0, default subscript/superscript/strikeout/family class fields,
zero PANOSE, Unicode range bits from the codepoints present, `achVendID`
`FCFT`, `fsSelection` (regular `0x0040`, bold `0x0020`, italic `0x0001`),
first/last char index, typical metrics from the font, `usWinAscent` /
`usWinDescent` = max(ascender, yMax) / −min(descender, yMin) clamped to
uint16, code page range bit 0, `sxHeight`, `sCapHeight`, `usDefaultChar` 0,
`usBreakChar` 32, `usMaxContext` 0.

### `post` — version 3.0
`italicAngle` 0, `underlinePosition` −100, `underlineThickness` 50,
`isFixedPitch` 0, memory fields 0. No glyph names (smaller file).

## 5. Reading fonts (`js/sfnt.js`)

- **Input:** `Uint8Array` (or any typed-array view). `parse(bytes)` throws a
  clear Error for too-short data, non-fonts, `.ttc` collections and
  `.woff`/`.woff2` files.
- **sfnt tables read:** `head`, `hhea`, `maxp`, `hmtx`, `cmap` (formats 12, 4,
  6, 0; format 12 wins when present), `name` (IDs 1, 2, 4, 5, 6, 9, 13, 16,
  17), `OS/2`, `loca`/`glyf` or `CFF `.
- **TrueType outlines:** simple glyphs (flags, deltas, repeat) and composite
  glyphs (ARG_1_AND_2_ARE_WORDS, ARGS_ARE_XY_VALUES, point matching, scale,
  x/y scale, 2×2 matrix, offset, nested components) are flattened to final
  quadratic contour nodes.
- **CFF outlines:** CFF 1.0 header, Name, Top DICT, String, Global Subr and
  CharStrings INDEXes, Private DICT local subrs, FDArray/FDSelect (CID fonts),
  Type 2 charstrings: rmoveto/hmoveto/vmoveto, rlineto/hlineto/vlineto,
  rrcurveto/hhcurveto/hvcurveto/vhcurveto/vvcurveto, rcurveline/rlinecurve,
  flex and the arithmetic operators, width parsing. Cubics become quadratics
  with `cubicToQuadratics` (0.25-unit tolerance).
- **API:** `family`, `style`, `fullName`, `postScriptName`, `designer`,
  `licence`, `version`, `outline` (`'truetype'` or `'cff'`), `unitsPerEm`,
  `glyphCount`, `ascender`, `descender`, `lineGap`, `capHeight` (OS/2 or
  0.7 em), `xHeight` (OS/2 or 0.5 em), `key` (content hash), `size`,
  `tables`, `cmap { format, codepoints }`, `codepoints()`, `hasCp(cp)`,
  `gidForCp(cp)`, `cpForGid(gid)`, `advance(gid)`, `lsb(gid)`,
  `metrics(gid)`, `hasOutline(gid)`, `contours(gid)` (cached, only for gids
  with an outline), `rawGlyph(gid)`, `glyphHeader(gid)`, `glyphName(gid)`.
- **Helpers:** `keyFor(bytes)`, `cubicToQuadratics(...)`, `cubicError(...)`,
  `CURVE_TOLERANCE`.

## 6. UI

- **Import font…** and **Open…** accept `.ttf`/`.otf` (magic sniffed) and
  `.fontcraft.json`. **Craft Fonts → Import** fetches the pinned raw URL; on
  failure it says so and points to **Pick a font file…**.
- Opening a font stores its bytes in IndexedDB, makes the project with the
  font's family, style, designer, licence, units per em and metrics, and picks
  the first character that exists. The status line reports the glyph count,
  units per em and how curves are treated.
- Glyph cells come from the named rows plus **More in this font**; the search
  box matches a single character, a code point (`U+3042`, `3042`, `0x3042`)
  or a glyph name.
- Glyphs load on demand: only a glyph you edit or add enters the project. TTF
  export sends `state.font` (the overlay) and `state.source` (the parsed
  source font) to `buildTTF`.
- **Export TTF** shows "Writing TTF…" (a note about the time for big CFF
  fonts), writes `<family>.ttf`, loads the bytes with `new FontFace(
  'FontCraftCheck', bytes)` and reports **Font check: pass** (or the failure)
  with the byte size, table count and glyph counts.
- **Reverse outline** reverses the picked contour, or the only contour.
- **Remove overlap** calls `Vector.removeOverlap(glyph.contours)` and replaces
  the glyph contours; it needs two or more contours.

## 7. Tests (44 with `node --test`)

- `test/model.test.js` (22): project shape, glyph lookup, shape helpers,
  cleaning, limits, native units per em, designer/licence/source round trip.
- `test/sfnt.test.js` (6): round trip through `buildTTF`; bad-input messages;
  composite glyph flattening (offset + scale); synthetic CFF `.otf` read
  (curves become quadratic nodes); `cubicToQuadratics` accuracy; catalog
  sanity (7 fonts, pinned commit, fields).
- `test/ttf.test.js` (10): container and checksums, top-level fields, round
  trip, determinism and no mutation, winding fix, names, format 4 vs 12, big
  scattered map (format 12 only), empty font, source merge.
- `test/vector.test.js` (6): vendored clipper loads, flatten accuracy, union
  of overlapping shapes, hole kept, self-overlapping glyph, rounding.

## 8. Checks done against real fonts

- All 6 families of `xoxide101/craft-fonts` parse with the right family,
  style, designer, licence, units per em and glyph count.
- Exported files checked with fontTools 4.69.1: 0 bounds mismatches on 240
  sampled glyphs per font; untouched glyphs identical after round trip.
- Browser (Cloud browser, local server): BIZ UDPGothic Regular (13,932
  glyphs, 2048 upm) import → drag a curve node → Export TTF 4,508,564 bytes,
  Font check pass; 300 random glyphs identical, `A` keeps the moved node,
  0 bounds mismatches. Noto Sans CJK SC `.otf` (65,535 CFF glyphs) → advance
  of 永 changed to 1012 → Export TTF 25,772,464 bytes, Font check pass,
  400 sampled glyphs identical, 0 bounds mismatches. Noto Sans Thai imported
  from the Craft Fonts tab over the network. Reload reconnects the source font
  from IndexedDB.

## 9. Not in Build 3

- `.woff` / `.woff2` export (Build 4).
- Kerning (`kern`/`GPOS`), spacing tools (Build 4).
- Writing CFF/`.otf`; reading `.ttc`, `.woff`, `.woff2`.
- Hinting instructions; glyph names in `post` (version 3.0 is written).
- Sending a finished font to `craft-fonts` (Build 5).
