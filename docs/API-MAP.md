# FontCraft — API map

Last update: December 23, 2026 (Build 4).

FontCraft keeps the font project in one plain object and loads its scripts as
classic UMD-style files: in the browser each sets a `window.FontCraft*`
global; in Node `require('./js/…')` returns the same API.

| File | Browser global | Node |
| --- | --- | --- |
| `js/model.js` | `window.FontCraftModel` | `require('./js/model.js')` |
| `js/sfnt.js` | `window.FontCraftSfnt` | `require('./js/sfnt.js')` |
| `js/ttf.js` | `window.FontCraftTTF` | `require('./js/ttf.js')` |
| `js/vector.js` | `window.FontCraftVector` | `require('./js/vector.js')` |
| `js/vendor/craft-polyclip.js` | `window.polygonClipping` | `require('./js/vendor/craft-polyclip.js')` |
| `js/craft-fonts.js` | `window.FontCraftCatalog` | `require('./js/craft-fonts.js')` |
| `js/view.js` | `window.FontCraftView` | `require('./js/view.js')` |
| `js/app.js` | the studio (no global) | — |

Script order in `index.html`: model, sfnt, ttf, vendor/craft-polyclip, vector,
craft-fonts, view, app.

## `js/model.js`

### Constants

| Name | Value | Meaning |
| --- | --- | --- |
| `FORMAT` | `'fontcraft.font'` | Project file marker |
| `FORMAT_VERSION` | `1` | Shape of the project object |
| `UNITS_PER_EM` | `1000` | Default design units in one em |
| `DEFAULT_METRICS` | `{ ascender: 800, capHeight: 700, xHeight: 500, descender: -200 }` | Default metric lines (at 1000 upm) |
| `DEFAULT_ADVANCE` | `600` | Advance width of a new glyph |
| `SPACE_ADVANCE` | `300` | Advance width of space |
| `LIMITS` | `family 64`, `style 32`, `designer 80`, `licence 240`, `glyphs 1024`, `contours 128`, `nodesPerContour 2048`, `advance 16384`, `coordinate 16384`, `unitsPerEm { min: 16, max: 16384 }`, `kerningPairs 2048`, `kerningValue 2000`, `note 2000` | Hard caps on load and edit |
| `CHAR_GROUPS` | `[{ id, label, chars }]` | Rows of the Characters panel (A–Z, a–z, 0–9, punctuation) |

### Functions

| Function | Returns | What it does |
| --- | --- | --- |
| `glyphName(cp)` | string | Standard glyph name: `A`, `z`, `zero`…`nine`, `space`, `period`, `uni20AC`; `notdef` for a bad codepoint |
| `defaultAdvance(cp)` | number | 300 for space, 600 for everything else |
| `createGlyph(cp, advance?)` | glyph | Empty glyph `{ name, cp, advance, contours: [] }` |
| `createFont({ family?, style? }?)` | font | New project with `.notdef` and the default characters |
| `glyphFor(font, cp)` | glyph or `null` | Glyph for a codepoint |
| `addGlyph(font, cp)` | glyph or `null` | Add a glyph once; returns the existing glyph if the font has it |
| `setAdvance(font, cp, advance)` | number or `null` | Set the advance width; rounds and clamps to 0…16384 |
| `glyphList(font)` | glyph[] | `.notdef` first, then by codepoint |
| `rectangleContour(x0, y0, x1, y1)` | node[] | Closed rectangle, 4 on-curve nodes, clockwise (y up), clamped |
| `ellipseContour(cx, cy, rx, ry)` | node[] | Closed ellipse: 4 on-curve points + 4 off-curve controls, clockwise |
| `glyphBounds(glyph)` | `{ xMin, yMin, xMax, yMax }` or `null` | Box around all contour nodes |
| `cleanFont(raw)` | font or `null` | Check and clamp a project; keeps a native `unitsPerEm`, clamps metrics to `min(32767, upm × 2)`, validates `designer`, `licence`, `source` |
| `serializeFont(font)` | string | Clean, then write pretty JSON |
| `parseFont(text)` | font or `null` | Read `.fontcraft.json` text |

### The project object

    {
      "format": "fontcraft.font",
      "version": 1,
      "family": "BIZ UDPGothic",
      "style": "Regular",
      "designer": "TypeBank Co., Ltd.",
      "licence": "This Font Software is licensed under the SIL Open Font License…",
      "unitsPerEm": 2048,
      "ascender": 1802,
      "capHeight": 1567,
      "xHeight": 1108,
      "descender": -246,
      "glyphs": {
        "notdef": { "name": "notdef", "cp": null, "advance": 600, "contours": [] },
        "A": { "name": "A", "cp": 65, "advance": 1556, "contours": [] }
      },
      "kerning": [],
      "meta": { "note": "" },
      "source": { "key": "ffe0a15a50ca22fd-4740f8", "file": "BIZUDPGothic-Regular.ttf", "format": "truetype", "glyphs": 13932 }
    }

`source` is `null` for a drawn font. For an imported font, `glyphs` holds the
overlay only: the glyphs the user edited or added. A contour is a closed list
of nodes `{ x, y, on }`: `on: true` on-curve, `on: false` quadratic off-curve
control. Outer contours run clockwise, holes counter-clockwise.

## `js/sfnt.js`

- `parse(bytes)` → `SfntFont`; throws `Error` with a clear message for bad
  input (too short, not a font, `.ttc`, `.woff`/`.woff2`).
- `keyFor(bytes)` → short content hash string (used as the store key and the
  `source.key`).
- `cubicToQuadratics(p0x, p0y, c1x, c1y, c2x, c2y, p3x, p3y, tolerance, out?)`
  → `[{ cx, cy, x, y }, …]` quadratic pieces within the tolerance.
- `cubicError(p0x, p0y, c1x, c1y, c2x, c2y, p3x, p3y)` → error bound of the
  one-quadratic approximation.
- `CURVE_TOLERANCE` = `0.25` font units.

A `SfntFont` has: `key`, `size`, `sfntVersion`, `outline` (`'truetype'` or
`'cff'`), `tables`, `unitsPerEm`, `glyphCount`, `family`, `style`, `fullName`,
`postScriptName`, `designer`, `licence`, `version`, `bold`, `italic`,
`ascender`, `descender`, `lineGap`, `capHeight`, `xHeight`, bounds, `cmap`
(`{ format, codepoints }`), and the functions `codepoints()`, `gidForCp(cp)`,
`cpForGid(gid)`, `hasCp(cp)`, `glyphName(gid)`, `advance(gid)`, `lsb(gid)`,
`metrics(gid)`, `hasOutline(gid)`, `contours(gid)` (cached; `[]` when empty),
`rawGlyph(gid)`, `glyphHeader(gid)`.

The module keeps no large state; each `SfntFont` closes over its own bytes.
Parsed glyph contours are cached on the instance (a browser session holds only
the glyphs that were looked at).

## `js/ttf.js`

- `buildTTF(font, { now?, source? })` → `Uint8Array`. `now` is a `Date` or
  epoch ms (default: now) for `head.created`/`modified`. `source` is a parsed
  `SfntFont` from the same font as `font.source`; its glyphs are merged with
  the overlay (`font.glyphs`).
- `tableChecksum(bytes)`, `signedArea(nodes)`, `cleanContours(contours,
  reverseSingle)`.

## `js/vector.js`

- `removeOverlap(contours, { tolerance? })` → contour nodes. Clockwise
  contours are outer shapes, counter-clockwise contours are holes; outer
  shapes are united and holes subtracted with the plugin polygon clipper.
  Returns `[]` when nothing is left.
- `flattenContour(nodes, tolerance?)` → ring `[[x, y], …]`.
- `signedArea(ring)`, `ringToNodes(ring, clockwise)`, `DEFAULT_TOLERANCE`
  (`0.15` font units).

## `js/vendor/craft-polyclip.js`

Copy of PluginsCraft `include/craft-polyclip.js` (polygon-clipping 0.15.7,
MIT). Browser global `window.polygonClipping`; in Node it is required by
`js/vector.js`. Do not edit it here; update it from the plugin when the plugin
updates.

## `js/craft-fonts.js`

The catalog of fonts used by the other Craft apps, from `xoxide101/craft-fonts`
at a pinned commit:

- `repo` = `'xoxide101/craft-fonts'`, `commit` = full 40-character hash,
  `rawBase` = pinned `raw.githubusercontent.com` URL ending in `/`.
- `fonts`: 7 entries `{ family, style, file, bytes, scripts, licence,
  licenceFile, sha256, source, used }`.
- `urlFor(entry)`, `licenceUrlFor(entry)`, `labelFor(entry)`.

To move the catalog to a newer commit of `craft-fonts`, edit `commit`, the
`file` and content fields together (the tests check the shape, the seven
entries and that the URL base is pinned).

## `js/view.js`

The canvas view math used by the studio: the glyph box is laid out on the
cartesian canvas, zoom 1 is "fit" (the whole box in the frame), pan is in font
units (0, 0 = centred).

- Constants: `MIN_ZOOM` = 0.25, `MAX_ZOOM` = 8, `ZOOM_STEP` = 0.25 (one button
  or key step), `WHEEL_STEP` = 1.25 (one wheel notch).
- `clampZoom(value)` → zoom in range, rounded to 3 decimals (`1` for a
  non-number).
- `zoomStep(zoom, direction)` → one 25% step in (`direction >= 0`) or out.
- `zoomWheel(zoom, zoomIn)` → one wheel step ×1.25 or ÷1.25.
- `percent(zoom)` → `'125%'` text for the bottom bar.
- `layout(box, cssW, cssH, zoom, pan, pad)` → `{ scale, originX,
  baselineY, left, top, width, height }`: the draw scale, the screen position
  of font unit (0, 0), and the paper rectangle in CSS pixels.
- `panForZoom(pan, px, py, cssW, cssH, scale, nextScale)` → pan that keeps
  the font unit under the pointer `(px, py)` in place (Ctrl+wheel).
- `panBy(pan, dxPx, dyPx, scale)` → pan for a drag or wheel move in screen
  pixels (drag right moves the paper right; wheel down moves the paper up).

## `js/app.js` and browser storage

The studio keeps its state inside its own closure (no public bridge yet).
Keys and stores:

| Where | What |
| --- | --- |
| localStorage `fontcraft.project.v1` | The open project (`serializeFont` text; overlay only for imported fonts) |
| localStorage `fontcraft.ui.v1` | `{ picked, tool, shape, tab, zoom }` |
| IndexedDB `fontcraft` → object store `sources` | `key → Uint8Array` of each imported source font |

Every storage call is wrapped in try/catch. On start the app loads the saved
project and reconnects `font.source` from IndexedDB by key; if the bytes are
missing (another browser, cleared data) the overlay still opens and the
Source font block explains how to reconnect.

## Planned modules (not built yet)

| Module | Build | Exports (planned) |
| --- | --- | --- |
| `js/woff.js` | 5 | `buildWOFF(font)`, `buildWOFF2(font)` |
