# FontCraft — font studio

FontCraft is an offline font studio and creation tool in the browser. Draw letters, set their spacing, import real `.ttf` and `.otf` fonts to edit in vector mode, and export installable `.ttf` fonts for the Craft apps.

**Status: Build 4 — desktop chrome: menu bar, ribbon with undo/redo arrows, status line under the ribbon, bottom bar with glyph readout and scale (zoom, Fit), canvas zoom and pan, shortcuts and About dialogs.** The shell follows the PressCraft studio base: top bar, menu bar, ribbon, status line, character grid, canvas desk, inspector and bottom status bar.

Open `index.html` in Chrome or Edge. Double-click works: the page needs no server and no internet. (The first download of a Craft Fonts entry needs a network link.)

## What works now

- **Desktop chrome (Build 4):**
  - **Menu bar:** File (New font, Open…, Save, Import font…, Craft Fonts, Export TTF, Export WOFF2), Edit (Undo, Redo, Add character…, Delete picked point, Reverse outline, Remove overlap), View (Zoom in, Zoom out, Fit glyph, Characters tab, Craft Fonts tab, Find a character), Tools (Select, Pen, Rectangle, Ellipse, Erase) and Help (Keyboard shortcuts, About FontCraft). Hover over another menu while one is open to switch; `Esc` or a click outside closes it. Items that need history or a picked point stay off until they can run.
  - **Ribbon:** starts with a History group with undo and redo arrow buttons, then Characters, Font, Draw and Export.
  - **Status line under the ribbon:** the tool hint and short messages (imports, export result, errors).
  - **Bottom bar:** the picked glyph (character, code point, name, advance, shapes, points), the font summary (family, style, units per em), the scale controls and the build label.
  - **Scale and Fit:** `−` / `+` step the zoom by 25% (25%–800%); the percent readout or **Fit** (`F`, `Ctrl+0`) fits the glyph box on screen again. `Ctrl+=` / `Ctrl+−` zoom from the keyboard, `Ctrl+wheel` zooms at the pointer, the wheel and `Shift+wheel` move the view, and `Space`+drag or middle drag pans so any part of the glyph can be reached.
  - **Help › Keyboard shortcuts** (`?`) lists every key; **Help › About FontCraft** shows the version and build.
- **Draw (ribbon):** **Select** (click a point and drag to move it, Delete removes it), **Pen** (click to add a point; drag to pull a curve handle; click the first point or press Enter to close the shape; Esc drops the shape), **Shape** (drag to draw a rectangle or an ellipse), **Erase** (click a point to remove it, or click inside a shape to remove the whole shape). Keys: `V`, `P`, `U`, `E`.
- **Characters** (left panel, first tab): A–Z, a–z, 0–9 and common punctuation, then **More in this font (N)** with **Show more** for large fonts. The search box finds a character, a code point (`U+3042`) or a glyph name; Enter picks the first match. A dot marks a character that has an outline. **+ Character** adds another character.
- **Craft Fonts** (left panel, second tab, or the ribbon button of the same name): the 7 font files (6 families) used in the other Craft apps, from [xoxide101/craft-fonts](https://github.com/xoxide101/craft-fonts) at a pinned commit: Shippori Mincho Regular, BIZ UDPGothic Regular and Bold, BIZ UDMincho Regular, Noto Sans CJK SC Regular (`.otf`), Noto Sans Arabic Regular, Noto Sans Thai Regular. **Import** downloads that file and opens it for editing. No download? **Pick a font file…** opens a `.ttf`/`.otf` from the computer instead.
- **Import font…** (ribbon): open any `.ttf` or `.otf` font for editing in vector mode.
  - TrueType glyphs keep their exact nodes (lines, quadratic curves, contours). Composite glyphs open out to their final outlines.
  - OpenType CFF (`.otf`) cubic curves become quadratic vector nodes; every curve stays within 0.25 font units of the original. Nothing is rasterized and nothing is flattened to polygons.
  - The font keeps its own units per em, metrics, family, style, designer and licence. The canvas box follows those metrics (2048-unit fonts fit too).
  - The source font bytes stay in this browser (IndexedDB). The project holds only the glyphs you edit or add, so a 65,535-glyph font is a small project. **TTF** merges your glyphs back into the source font.
- **Export TTF** (ribbon): writes `<family>.ttf` with ten tables (`OS/2 cmap glyf head hhea hmtx loca maxp name post`), checksums, `cmap` format 4 and/or format 12 (above the BMP, or for large scattered maps), designer (`name` ID 9) and licence (ID 13) records. The browser then loads the bytes with `FontFace`; the status line shows the file name, byte size, table count, glyph counts and **Font check: pass** (or the error).
- **Inspector** (right): character, codepoint, glyph name, advance width, outline count, side bearings; **Reverse outline** (the picked outline, or the only outline) and **Remove overlap**; family, style, designer, licence and metrics; a **Source font** block.
- **Remove overlap** uses the polygon clipper from the Craft plugins: `js/vendor/craft-polyclip.js` is PluginsCraft's `include/craft-polyclip.js` (polygon-clipping 0.15.7, MIT). Curves are flattened only for the clipping sum, at 0.15 font units; the result is written back as on-curve vector nodes, outer shapes clockwise and holes counter-clockwise.
- **Undo / redo:** buttons and `Ctrl+Z` / `Ctrl+Shift+Z`. Export never changes the project.
- **Autosave** in this browser (`fontcraft.project.v1`, plus the source font in IndexedDB `fontcraft` → `sources`). **Save** writes `<family>.fontcraft.json`; **Open…** reads a project or a font file; **New** starts a blank font. `Ctrl+S` saves.
- Not yet: `.woff`/`.woff2` export (Build 5), spacing and kerning tools, preview page, picture tracing, sending a font to `craft-fonts`. Font collections (`.ttc`) and `.woff`/`.woff2` input are refused with a clear note.

## The plan

- The short plan for the offline font studio is in [docs/SPEC.md](docs/SPEC.md).
- The TrueType export notes (as built) are in [docs/TTF-PLAN.md](docs/TTF-PLAN.md).
- The project map and ship steps are in [docs/HANDOFF.md](docs/HANDOFF.md); the module API is in [docs/API-MAP.md](docs/API-MAP.md).

| Build | What it adds |
| --- | --- |
| 1 | Repo, docs, plan, font model, studio shell |
| 2 | Pen, points, shapes, eraser, undo, autosave, `.fontcraft.json` save/open |
| 3 | TTF export with `FontFace` check; TTF/OTF import with source-backed vector editing; the Craft Fonts catalog; designer/licence; Reverse outline; Remove overlap with the plugin polygon clipper |
| 4 (this build) | Desktop chrome: menu bar, ribbon undo/redo arrows, status line under the ribbon, bottom bar with glyph readout and scale (zoom, Fit), canvas zoom and pan, shortcuts and About dialogs |
| 5 | `.woff` / `.woff2` export, spacing and kerning |
| 6 | Preview specimen, send to `craft-fonts`, start screen, starter sets, `AGENTS.md` |

## Files

    index.html              studio shell; holds the ?v= marks
    css/fontcraft.css       one stylesheet
    js/model.js             the font project document and shape helpers
    js/sfnt.js              reads .ttf/.otf fonts (glyf + CFF) into vector contours
    js/ttf.js               writes a .ttf: ten tables, checksums, source merge
    js/vector.js            curve flattening and Remove overlap
    js/vendor/craft-polyclip.js  polygon-clipping 0.15.7 (MIT), from PluginsCraft
    js/craft-fonts.js       the xoxide101/craft-fonts catalog at a pinned commit
    js/view.js              zoom and pan math (font box layout on the canvas)
    js/app.js               the studio: tools, canvas, history, storage, inspector, import/export
    build.json, VERSION     the build number and one note per build
    launcher.json           entry for the Craft Hub
    test/model.test.js      22 tests for the font model
    test/sfnt.test.js       6 tests for the font reader (glyf, composites, CFF, round trip)
    test/ttf.test.js        10 tests for the TTF writer
    test/vector.test.js     6 tests for the plugin clipper wrapper
    test/view.test.js       7 tests for the zoom and pan math
    docs/SPEC.md            product spec and short plan
    docs/TTF-PLAN.md        TrueType (.ttf) export notes, as built
    docs/HANDOFF.md         project map, state, checks, ship steps
    docs/API-MAP.md         the module exports and browser storage

## Run and check

    open index.html                 # double-click it, or:
    python3 -m http.server 8000     # then open http://localhost:8000/
    for f in js/model.js js/sfnt.js js/ttf.js js/vector.js js/craft-fonts.js js/view.js js/app.js; do node --check "$f"; done
    npm test                        # node --test: 51 tests

## How fonts move

The studio follows the PressCraft studio pattern (`xoxide101/presscraft`). The font-tool conventions come from ArtCraft's FontCraft font manager, the confirmed ABDCraft base ([storytold/fontcraft](https://github.com/storytold/fontcraft)): the Craft Fonts store, the same ten outline tables, Info facts, view words and web font use — see [docs/SPEC.md](docs/SPEC.md) §2. Fonts used by the Craft apps live in [xoxide101/craft-fonts](https://github.com/xoxide101/craft-fonts); the **Craft Fonts** tab lists them and imports them for editing. A later build adds "send to craft-fonts". FontCraft itself lives at [xoxide101/fontcraft](https://github.com/xoxide101/fontcraft) and at <https://xoxide101.github.io/fontcraft/>.
