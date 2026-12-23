# FontCraft — API map

Last update: December 23, 2026 (Build 1).

FontCraft keeps the font project in one plain object. This page lists what
`js/model.js` exports, so the studio, the exporter, the tests and other tools
read the same shape.

## `js/model.js`

- Browser: `window.FontCraftModel`
- Node: `const Model = require('./js/model.js')`

### Constants

| Name | Value | Meaning |
| --- | --- | --- |
| `FORMAT` | `'fontcraft.font'` | Project file marker |
| `FORMAT_VERSION` | `1` | Shape of the project object |
| `UNITS_PER_EM` | `1000` | Design units in one em |
| `DEFAULT_METRICS` | `{ ascender: 800, capHeight: 700, xHeight: 500, descender: -200 }` | The metric lines |
| `DEFAULT_ADVANCE` | `600` | Advance width of a new glyph |
| `SPACE_ADVANCE` | `300` | Advance width of space |
| `LIMITS` | `family 64`, `style 32`, `glyphs 512`, `contours 64`, `nodesPerContour 512`, `advance 4000`, `coordinate 4000`, `kerningPairs 2048`, `kerningValue 2000`, `note 2000` | Hard caps on load and edit |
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
| `setAdvance(font, cp, advance)` | number or `null` | Set the advance width; rounds and clamps to 0…4000 |
| `glyphList(font)` | glyph[] | `.notdef` first, then by codepoint |
| `glyphBounds(glyph)` | `{ xMin, yMin, xMax, yMax }` or `null` | Box around all contour nodes; `null` when there is no outline |
| `cleanFont(raw)` | font or `null` | Check and clamp a project; `null` if it is not a FontCraft project |
| `serializeFont(font)` | string | Clean, then write pretty JSON for `.fontcraft.json` |
| `parseFont(text)` | font or `null` | Read `.fontcraft.json` text; `null` on bad JSON or wrong format |

### The project object

    {
      "format": "fontcraft.font",
      "version": 1,
      "family": "Untitled font",
      "style": "Regular",
      "unitsPerEm": 1000,
      "ascender": 800,
      "capHeight": 700,
      "xHeight": 500,
      "descender": -200,
      "glyphs": {
        "notdef": { "name": "notdef", "cp": null, "advance": 600, "contours": [] },
        "A": { "name": "A", "cp": 65, "advance": 600, "contours": [] }
      },
      "kerning": [{ "left": "A", "right": "V", "value": -40 }],
      "meta": { "note": "" }
    }

A glyph: `{ name, cp, advance, contours }`. A contour is a closed list of
nodes `{ x, y, on }` in font units. `on: true` is an on-curve point;
`on: false` is a quadratic off-curve control point.

## Planned modules (not built yet)

| Module | Build | Exports (planned) |
| --- | --- | --- |
| `js/tables.js` | 3 | `buildTTF(font)` → `Uint8Array`; `buildHead`, `buildGlyf`, `buildCmap`, `buildHmtx` |
| `js/woff.js` | 4 | `buildWOFF(font)`, `buildWOFF2(font)` |
| `js/store.js` | 2 | `loadProject()`, `saveProject(font)` (localStorage `fontcraft.project.v1`) |

## Bridge (planned, Build 2)

No bridge exists yet. Build 1 has no `window.__FONTCRAFT__`. When it comes it
will follow the Syncraft pattern: `window.__FONTCRAFT__.getState()` returns the
open project, and `dispatch(action)` makes the small changes the tests and
other tools need.
