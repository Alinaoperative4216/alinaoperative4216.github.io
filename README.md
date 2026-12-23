# FontCraft — font studio

FontCraft is an offline font studio and creation tool in the browser. Draw letters, set their spacing, import real `.ttf` and `.otf` fonts to edit in vector mode, and export installable `.ttf` fonts for the Craft apps.

**Status: Build 8 — OpenType `GPOS` kerning with pair classes, auto-spacing help, and import of `.woff` and `.woff2` fonts.** Build 7 added the start screen with starter sets, Send to Craft Fonts and `AGENTS.md`. Build 6 added `.woff` and `.woff2` export and the spacing and kerning tools. Build 5 added the image and curve tools from VectorCraft (storytold/vectorcraft): picture guide, Image Trace, Curve tool, Add / Convert / Delete point, Simplify, Pathfinder booleans, Flip and Rotate; and the glyph tools from ABDCraft (storytold/fontcraft): cell size, cell copy menu, Preview dialog with Tester, Waterfall and Compare. The shell follows the PressCraft studio base: top bar, menu bar, ribbon, status line, character grid, canvas desk, inspector and bottom status bar.

Open `index.html` in Chrome or Edge. Double-click works: the page needs no server and no internet. (The first download of a Craft Fonts entry needs a network link.)

## What works now

- **Desktop chrome (Build 4):**
  - **Menu bar:** File (Start screen…, New font, Open…, Save, Import font…, Craft Fonts, Import picture…, Export TTF, Export WOFF, Export WOFF2, Send to Craft Fonts…), Edit (Undo, Redo, Add character…, Delete picked point, Reverse outline, Remove overlap, Subtract, Intersect, Exclude, Simplify outline, Flip horizontal, Flip vertical, Rotate 90° clockwise, Spacing and kerning…), View (Zoom in, Zoom out, Fit glyph, Characters tab, Craft Fonts tab, Find a character, Preview…), Tools (Select, Pen, Curve, Add point, Convert point, Delete point, Rectangle, Ellipse, Erase) and Help (Keyboard shortcuts, About FontCraft). Hover over another menu while one is open to switch; `Esc` or a click outside closes it. Items that need history or a picked point stay off until they can run.
  - **Ribbon:** starts with a History group with undo and redo arrow buttons, then Characters (add, import picture), Font (import font, Craft Fonts, Preview…, Spacing…), Draw (Select, Pen, Curve, Add point, Convert, Delete point, Shape with kind, Erase) and Export (TTF, WOFF, WOFF2, Send to Craft Fonts…). The ribbon wraps onto more rows on narrow screens.
  - **Status line under the ribbon:** the tool hint and short messages (imports, export result, errors).
  - **Bottom bar:** the picked glyph (character, code point, name, advance, shapes, points), the font summary (family, style, units per em), the scale controls and the build label.
  - **Scale and Fit:** `−` / `+` step the zoom by 25% (25%–800%); the percent readout or **Fit** (`F`, `Ctrl+0`) fits the glyph box on screen again. `Ctrl+=` / `Ctrl+−` zoom from the keyboard, `Ctrl+wheel` zooms at the pointer, the wheel and `Shift+wheel` move the view, and `Space`+drag or middle drag pans so any part of the glyph can be reached.
  - **Help › Keyboard shortcuts** (`?`) lists every key; **Help › About FontCraft** shows the version and build.
- **Draw (ribbon):** **Select** (click a point and drag to move it, Delete removes it), **Pen** (click to add a point; drag to pull a curve handle; click the first point or press Enter to close the shape; Esc drops the shape), **Curve** (click to place smooth points; the closed curve runs through them; Enter or a click on the first point closes it, Esc drops it), **Add point** (click a line or curve to split it there; the shape does not change), **Convert** (click an on-curve point: corner ⇄ smooth with two mirrored handles), **Delete point** (click a point; a corner takes its handles with it), **Shape** (drag to draw a rectangle or an ellipse), **Erase** (click a point to remove it, or click inside a shape to remove the whole shape). Keys: `V`, `P`, `C`, `+`, `Shift+C`, `−`, `U`, `E`.
- **Curve and path tools (Build 5, from VectorCraft):** handle lines run from every control point to its on-curve neighbours. In the Edit menu and the inspector: **Subtract** (the picked shape, or the last one, cut out of the others), **Intersect**, **Exclude**, plus the earlier **Remove overlap**; **Simplify outline** removes extra points (tolerance `units per em / 500`; a simple outline is left as it is); **Flip H** mirrors in the advance width, **Flip V** mirrors top to bottom, **Rotate 90°** turns a quarter turn clockwise around the outline centre. One step = one undo.
- **Picture guide and Image Trace (Build 5, from VectorCraft):** **Import picture…** (PNG, JPG, WebP, GIF, SVG, BMP) puts the picture dimmed behind the picked character, fitted from the baseline to the cap height across the advance width. The picture is a guide, never part of the font, and stays in this session only. The **Picture and Image Trace** block in the inspector holds the six Black and White presets of VectorCraft Image Trace with the same values (Default, Black and White Logo, Sketched Art, Silhouettes, Line Art, Technical Drawing), **Threshold** 0–255, **Paths** 0–100, **Corners** 0–100, **Noise** 1–100 px and **Snap curves to lines**. A dashed preview and the counts (`Paths n · Anchors m`) update as you change them; moving a slider turns the preset into Custom. **Trace** replaces the character's outlines (one undo step; outer shapes clockwise, holes counter-clockwise). White is always left out: a glyph is one colour.
- **Glyph tools (Build 5, from ABDCraft):** a **cell size** slider in the Characters panel sets 4–10 columns (saved). Right-click a cell for the copy menu; double-click or press Enter on a focused cell to copy its character. The menu copies **Character**, **Code Point**, **HTML Entity** (ABDCraft's named references, else `&#x…;`) or **Glyph Name**.
- **Preview… (Build 5, from ABDCraft):** a dialog with three tabs. **Tester:** type sample text, set 8–120 pt and left/center/right alignment, and show **Guides** (cap height, x-height, baseline). **Waterfall:** the sample at ABDCraft's ladder — 8, 9, 10, 11, 12, 14, 16, 18, 21, 24, 28, 32, 36, 48, 60, 72, 96, 120 pt. **Compare:** this font against its source font, side by side, with guides. The preview font is written from the project with `js/ttf.js` and loaded with `FontFace`.
- **Characters** (left panel, first tab): A–Z, a–z, 0–9 and common punctuation, then **More in this font (N)** with **Show more** for large fonts. The search box finds a character, a code point (`U+3042`) or a glyph name; Enter picks the first match. A dot marks a character that has an outline. **+ Character** adds another character.
- **Craft Fonts** (left panel, second tab, or the ribbon button of the same name): the 7 font files (6 families) used in the other Craft apps, from [xoxide101/craft-fonts](https://github.com/xoxide101/craft-fonts) at a pinned commit: Shippori Mincho Regular, BIZ UDPGothic Regular and Bold, BIZ UDMincho Regular, Noto Sans CJK SC Regular (`.otf`), Noto Sans Arabic Regular, Noto Sans Thai Regular. **Import** downloads that file and opens it for editing. No download? **Pick a font file…** opens a `.ttf`/`.otf` from the computer instead.
- **Import font…** (ribbon): open any `.ttf`, `.otf`, `.woff` or `.woff2` font for editing in vector mode; **Open…** takes the same font files too.
  - TrueType glyphs keep their exact nodes (lines, quadratic curves, contours). Composite glyphs open out to their final outlines.
  - OpenType CFF (`.otf`) cubic curves become quadratic vector nodes; every curve stays within 0.25 font units of the original. Nothing is rasterized and nothing is flattened to polygons.
  - **`.woff` and `.woff2` import (Build 8):** a `.woff` file is unpacked with zlib (`DecompressionStream('deflate')` in the page; a stored table is copied as it is). A `.woff2` file is unpacked with the Brotli decoder inside `js/vendor/brotli-encode.js` (`FontCraftBrotliDecode`). The result is the same plain font, then read as above. The flash message ends with `Unpacked from WOFF.` or `Unpacked from WOFF2.`. FontCraft reads WOFF2 files with **plain tables** (its own exports, for example). A WOFF2 whose `glyf`, `loca`, `hmtx` or other table uses a WOFF2 transform (most `.woff2` files from other tools) is refused with a message that names the table and suggests exporting `.ttf` instead. The stored source is the unpacked font, so it reopens from this browser as usual.
  - The font keeps its own units per em, metrics, family, style, designer and licence. The canvas box follows those metrics (2048-unit fonts fit too).
  - The source font bytes stay in this browser (IndexedDB). The project holds only the glyphs you edit or add, so a 65,535-glyph font is a small project. **TTF** merges your glyphs back into the source font.
- **Start screen and starter sets (Build 7):** on the first visit (when this browser has no saved project) the **Start a font** screen opens; **File › Start screen…** opens it again. It offers a **Blank font** (A–Z, a–z, 0–9 and punctuation) and three starter sets: **Caps first** (A–Z and space, 27 characters), **Lowercase** (a–z and space, 27) and **Numbers** (0–9, + - = . , : / and space, 18). A starter set makes a project with only those glyphs (plus `.notdef`); **+ Character** adds any other character later. The screen also has **Open a project or font file…**, **Import from Craft Fonts…** and a short list of first steps. Replacing a project that has changes asks first.
- **Send to Craft Fonts (Build 7):** the ribbon button and File menu item open a dialog with two routes. **Use it on this computer:** shows the Craft Fonts store folder for this system (`~/Library/Application Support/Craft Fonts`, `%LOCALAPPDATA%\Craft Fonts` or `$XDG_DATA_HOME/craft-fonts`) with **Copy store path**, **Download TTF** and **Download WOFF2**. **Add it to the craft-fonts repository:** **Download package (.zip)** writes `<family>.zip` with a folder that holds `<family>.ttf`, `<family>.woff2`, `fonts.css` (a `@font-face` rule) and `README.txt` (files, store paths and where to put them). The page cannot write to the store folder or push to GitHub itself. The dialog shows the package size and **Font check: pass**.
- **Spacing and kerning (Build 6):** **Spacing…** (Font group of the ribbon, Edit menu) opens a dialog with a strip of the sample text (`Hamburgefonstiv` at start; type any text in **Sample**) drawn with a font written from the project. **Spacing** mode: drag the pink gap after a glyph to set its advance width. **Kerning** mode: drag the gap between two glyphs to set the pair value; a value of 0 removes the pair. Under the strip: a readout of the value, the **Kerning pairs** list (each pair with a value field and ×) and **Left** / **Right** / **Value** / **Add pair** for a pair that is not in the sample. Arrow keys move a focused gap handle by 10 units (Shift: 1). One drag is one undo step; `Ctrl+Z` / `Ctrl+Shift+Z` also work inside the dialog. The pairs are saved in the project (`kerning`) and written to the font as a legacy `kern` table **and** an OpenType `GPOS` `kern` feature (Build 8).
- **Auto-spacing (Build 8, in the Spacing dialog):** an **Auto-spacing** section sets the side bearings of every glyph that has an outline (plain glyphs such as space and `.notdef` stay as they are). **Tight** / **Normal** / **Loose** set the left and right side bearing to 3%, 6% or 10% of the em (30 / 60 / 100 units at 1000 units per em; the buttons show the value for this font); the outline moves and the advance becomes left + width + right. **Equal sides** gives every outlined glyph the same side bearing on both sides: the average of all current side bearings. **Copy advance from the source** (shown when the project has a source font) sets each project glyph's advance width back to the advance of the same character in the source font. Every press is one undo step, refreshes the strip, and shows what it did in the readout and the status line.
- **Export TTF** (ribbon, File menu): writes `<family>.ttf` with ten tables (`OS/2 cmap glyf head hhea hmtx loca maxp name post`), plus `kern` and `GPOS` when the font has kerning pairs (twelve tables), checksums, `cmap` format 4 and/or format 12 (above the BMP, or for large scattered maps), designer (`name` ID 9) and licence (ID 13) records. The browser then loads the bytes with `FontFace`; the status line shows the file name, byte size, table count, glyph counts, kerning pair count, **Font check: pass** (or the error) and where the file goes for the Craft apps: the **Craft Fonts store** ("Craft Fonts" on macOS and Windows, "craft-fonts" under `XDG_DATA_HOME` on Linux).
- **Kerning in exported fonts (Build 8):** the pairs go into two tables. The legacy `kern` table (format 0) is read by older apps. The OpenType `GPOS` table holds one `kern` feature (scripts `DFLT` and `latn`, lookup type 2 PairPos, XAdvance only) for apps that ignore `kern`. The subtable is **class-based PairPos format 2** when shared rows and columns make it smaller than the pair-by-pair format 1 (for example a block of letters that all kern the same way): left glyphs with the same row of values share a class, right glyphs with the same column share a class. The same pair values are in both tables; `FontFace`, OTS and fontTools accept the result.
- **Export WOFF and WOFF2 (Build 6):** the same font in a web container. `.woff` holds the tables with zlib compression per table (`CompressionStream('deflate')`; a table that does not get smaller is stored as it is). `.woff2` holds one Brotli stream of all tables; the encoder is `js/vendor/brotli-encode.js` (npm `brotli` 1.3.3, MIT, 707 KB, bundled into one classic script). Both downloads are checked with `FontFace` too ("Font check: pass"). The export message is short: `Exported name · bytes · tables · glyphs, pairs · Font check: pass. For the Craft apps: the Craft Fonts store.` (the full store paths are in its tooltip).
- **Inspector** (right): character, codepoint, glyph name, advance width, outline count, side bearings; **Reverse outline** (the picked outline, or the only outline), **Remove overlap**, **Subtract**, **Intersect**, **Exclude**, **Simplify**, **Flip H**, **Flip V**, **Rotate 90°**; family, style, designer, licence and metrics; a **Source font** block; a **Picture and Image Trace** block.
- **Remove overlap** uses the polygon clipper from the Craft plugins: `js/vendor/craft-polyclip.js` is PluginsCraft's `include/craft-polyclip.js` (polygon-clipping 0.15.7, MIT). Curves are flattened only for the clipping sum, at 0.15 font units; the result is written back as on-curve vector nodes, outer shapes clockwise and holes counter-clockwise.
- **Undo / redo:** buttons and `Ctrl+Z` / `Ctrl+Shift+Z` (also inside the Spacing dialog). Export never changes the project.
- **Autosave** in this browser (`fontcraft.project.v1`, plus the source font in IndexedDB `fontcraft` → `sources`). **Save** writes `<family>.fontcraft.json`; **Open…** reads a project or a font file; **New** starts a blank font. `Ctrl+S` saves.
- Not yet: transformed-`glyf` WOFF2 **export** (the file is bigger than it could be) and **import** of `.woff2` files that use the WOFF2 transforms (see **Import font…**), `CFF`/`.otf` export, loading the 707 KB Brotli script only at the first WOFF2 use. Font collections (`.ttc`) are refused with a clear note. From VectorCraft's image tools, only the Black and White half of Image Trace fits a one-colour glyph: colour tracing, gradients, strokes, live shapes and variable axes are left out. **`AGENTS.md`** (repo root) holds notes for coding agents.

## The plan

- The short plan for the offline font studio is in [docs/SPEC.md](docs/SPEC.md).
- The TrueType export notes (as built) are in [docs/TTF-PLAN.md](docs/TTF-PLAN.md).
- The project map and ship steps are in [docs/HANDOFF.md](docs/HANDOFF.md); the module API is in [docs/API-MAP.md](docs/API-MAP.md).

| Build | What it adds |
| --- | --- |
| 1 | Repo, docs, plan, font model, studio shell |
| 2 | Pen, points, shapes, eraser, undo, autosave, `.fontcraft.json` save/open |
| 3 | TTF export with `FontFace` check; TTF/OTF import with source-backed vector editing; the Craft Fonts catalog; designer/licence; Reverse outline; Remove overlap with the plugin polygon clipper |
| 4 | Desktop chrome: menu bar, ribbon undo/redo arrows, status line under the ribbon, bottom bar with glyph readout and scale (zoom, Fit), canvas zoom and pan, shortcuts and About dialogs |
| 5 | Image and curve tools from VectorCraft: picture guide, Image Trace, Curve tool, Add / Convert / Delete point, handle lines, Simplify, Pathfinder (Subtract, Intersect, Exclude), Flip, Rotate 90°; glyph tools from ABDCraft: cell size, cell copy menu, Preview dialog (Tester, Waterfall, Compare, Guides) |
| 6 | `.woff` and `.woff2` export, spacing and kerning tools (`kern` table), the Craft Fonts store named in the export text |
| 7 | Start screen with starter sets, Send to Craft Fonts (store path + ZIP package), `AGENTS.md`, shorter export message |
| 8 (this build) | OpenType `GPOS` kerning with pair classes next to `kern`; auto-spacing in the Spacing dialog (side-bearing presets, equal sides, copy advance from the source); import of `.woff` and `.woff2` fonts |

## Files

    index.html              studio shell; holds the ?v= marks
    css/fontcraft.css       one stylesheet
    js/model.js             the font project document and shape helpers
    js/sfnt.js              reads .ttf/.otf fonts (glyf + CFF) into vector contours
    js/ttf.js               writes a .ttf: ten tables (+ kern), checksums, source merge
    js/vector.js            curve flattening, Remove overlap, Subtract, Intersect, Exclude
    js/curve.js             curve and path math: Curve tool, Add/Convert/Delete point, Simplify, Flip, Rotate
    js/trace.js             Image Trace: mask, denoise, edge loops, presets, trace
    js/woff.js              writes .woff (zlib per table) and .woff2 (Brotli) from the TTF
    js/spacing.js           spacing and kerning math: pairs, sample layout
    js/zip.js               small ZIP writer (stored entries) for the Craft Fonts package
    js/starter.js           starter sets for the start screen
    js/send.js              Craft Fonts store paths, fonts.css and README.txt for the package
    js/vendor/craft-polyclip.js  polygon-clipping 0.15.7 (MIT), from PluginsCraft
    js/vendor/brotli-encode.js   Brotli encoder from npm brotli 1.3.3 (MIT), for WOFF2
    js/craft-fonts.js       the xoxide101/craft-fonts catalog at a pinned commit
    js/view.js              zoom and pan math (font box layout on the canvas)
    js/app.js               the studio: tools, canvas, history, storage, inspector, import/export
    build.json, VERSION     the build number and one note per build
    launcher.json           entry for the Craft Hub
    test/model.test.js      22 tests for the font model
    test/sfnt.test.js       6 tests for the font reader (glyf, composites, CFF, round trip)
    test/ttf.test.js        14 tests for the TTF writer (incl. kern and GPOS)
    test/vector.test.js     8 tests for the plugin clipper wrapper (overlap, subtract, intersect, exclude)
    test/curve.test.js      10 tests for the curve and path tools
    test/trace.test.js      7 tests for Image Trace
    test/woff.test.js       10 tests for WOFF and WOFF2 (write, unpack, refusals)
    test/spacing.test.js    11 tests for spacing, kerning and auto-spacing
    test/zip.test.js        5 tests for the ZIP writer
    test/starter.test.js    5 tests for the starter sets
    test/send.test.js       6 tests for the Craft Fonts package text
    test/view.test.js       7 tests for the zoom and pan math
    AGENTS.md               notes for coding agents (layout, rules, checks, ship)
    docs/SPEC.md            product spec and short plan
    docs/TTF-PLAN.md        TrueType (.ttf) export notes, as built
    docs/HANDOFF.md         project map, state, checks, ship steps
    docs/API-MAP.md         the module exports and browser storage

## Run and check

    open index.html                 # double-click it, or:
    python3 -m http.server 8000     # then open http://localhost:8000/
    for f in js/model.js js/sfnt.js js/ttf.js js/vector.js js/curve.js js/trace.js js/craft-fonts.js js/view.js js/woff.js js/spacing.js js/zip.js js/starter.js js/send.js js/app.js; do node --check "$f"; done
    npm test                        # node --test: 111 tests

## How fonts move

The studio follows the PressCraft studio pattern (`xoxide101/presscraft`). The font-tool conventions come from ArtCraft's FontCraft font manager, the confirmed ABDCraft base ([storytold/fontcraft](https://github.com/storytold/fontcraft)): the Craft Fonts store, the same ten outline tables, Info facts, view words and web font use — see [docs/SPEC.md](docs/SPEC.md) §2. The image and curve tools come from VectorCraft ([storytold/vectorcraft](https://github.com/storytold/vectorcraft), pinned at commit `3410d10`): the six Black and White Image Trace presets keep its values, and `js/curve.js` / `js/trace.js` are fresh JavaScript for the same jobs. Fonts used by the Craft apps live in [xoxide101/craft-fonts](https://github.com/xoxide101/craft-fonts); the **Craft Fonts** tab lists them and imports them for editing, and **Send to Craft Fonts…** makes a ZIP package for that repository or shows the Craft Fonts store path on this computer. FontCraft itself lives at [xoxide101/fontcraft](https://github.com/xoxide101/fontcraft) and at <https://xoxide101.github.io/fontcraft/>.
