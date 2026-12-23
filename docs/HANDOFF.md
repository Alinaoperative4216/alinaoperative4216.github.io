# FontCraft — handoff and project map

Last update: December 23, 2026 (Build 4).

This page is the short way into the project. It says where the work lives, what
the app does now, how to check a change, how to ship it, and what comes next.

## Where the project lives

| What | Where |
| --- | --- |
| GitHub project folder | <https://github.com/xoxide101/fontcraft> — the repo root is the app folder |
| Live site (the same files) | <https://xoxide101.github.io/fontcraft/> — GitHub Pages serves `main`, repo root |
| Workspace copy | `apps/fontcraft/` in the Craft workspace |
| Studio base (read) | <https://github.com/xoxide101/presscraft> — the PressCraft studio pattern |
| ABDCraft base (read) | <https://github.com/storytold/fontcraft> — ArtCraft's FontCraft font manager (Rust, MIT OR Apache-2.0); confirmed by the user Dec 23. Shared parts: Craft Fonts store, Info facts, Glyphs/Guides words, and the 10 tables its reader reads (the same set FontCraft writes). See SPEC §2. |
| Fonts for the Craft apps | <https://github.com/xoxide101/craft-fonts> — 7 files, 6 families; the app lists them at commit `3d9ab3a132ed0eff457e424226a435a901da30d3` |
| Plugin vector code | PluginsCraft `include/craft-polyclip.js` (polygon-clipping 0.15.7, MIT), vendored as `js/vendor/craft-polyclip.js` |

GitHub Pages serves the same folder that holds the code. There is no build
output and no second copy to keep in step. A push to `main` changes the live
site. `index.html` must stay at the repo root for Pages to find it.

## State of the work (Build 4)

- `build.json`: app `fontcraft`, version 1, revision 5, build 4. The bottom
  bar reads `Build <build>` (4); the badge reads `v1 · 5`.
- Tests: 51, all pass (`npm test` in this folder): `model` 22, `sfnt` 6,
  `ttf` 10, `vector` 6, `view` 7.
- No build step, no backend, no API keys. Static HTML, CSS and classic JS.
- The page still opens offline by double-click on `index.html` (classic
  scripts, no ES modules). Only the first download of a Craft Fonts entry
  needs a network link.
- Build 4 browser check (Cloud browser on a local server, 1280×800 and
  600×900):
  - Menu bar shows File, Edit, View, Tools, Help; dropdowns paint above the
    ribbon, hover switches menus, Esc and a click outside close them, and
    Undo/Redo/WOFF2 items are off when they cannot run.
  - Drew an ellipse on `C`; the ribbon undo and redo arrows worked and the
    bottom glyph readout updated (`1 shape · 8 points`).
  - Zoom in ×2 → 150%, Ctrl+wheel → 188%, Fit → 100%, Ctrl+= → 125%, `F` →
    100%, zoom-out to the 25% limit disabled the button; zoom-in steps
    100 → 125 → 150 → 175%.
  - Space+drag panned at 150% (cursor grab, grabbing, default); the canvas
    pixels changed and `F` returned the exact fit image. Clicking the
    percent readout re-centred. Wheel, Shift+wheel and middle drag use the
    same pan path.
  - Help › Keyboard shortcuts opened a 15-row list (also `?`), Esc closed it;
    Help › About FontCraft showed `FontCraft v1 · Build 4`. No page errors.
- Build 3 browser check (Cloud browser on a local server):
  - BIZ UDPGothic Regular (`.ttf`, 13,932 glyphs, 2048 upm) imported through
    **Import font…**; a curve node dragged on the canvas; **Export TTF** gave
    4,508,564 bytes, 10 tables, Font check pass; fontTools: 0 bounds mismatches
    on 240 sampled glyphs; 300 random glyphs identical to the source.
  - Noto Sans CJK SC Regular (`.otf`, 65,535 CFF glyphs) imported; 永
    (U+6C38) opened and its advance changed to 1012; **Export TTF** gave
    25,772,464 bytes in about 4 s, Font check pass; 400 sampled glyphs
    identical; fontTools: 0 bounds mismatches. (The CFF path reads cubic
    charstrings into quadratic nodes within 0.25 font unit.)
  - Remove overlap on the real `A` (outer + counter) returned a clean vector
    outline; Undo restored the 16-point original. Reverse outline worked on `I`.
  - Noto Sans Thai Regular imported from the **Craft Fonts** tab (network
    download from the pinned raw URL). A reload reconnected the source font
    from IndexedDB and kept the edited `A`.
  - Noto Sans Arabic Regular (1,711 glyphs) imported, U+0628 opened
    (3 shapes, 51 points), exported 155,596 bytes, Font check pass.

## What the app is (Build 4)

FontCraft is an offline font studio and creation tool. The full spec and the
short plan are in [SPEC.md](SPEC.md); export/import notes are in
[TTF-PLAN.md](TTF-PLAN.md).

Built so far:

1. **Font model** (`js/model.js`): one project = one font object. Family,
   style, designer, licence, units per em (native; default 1000), metrics,
   glyphs keyed by name, kerning pairs, an optional `source` link.
   `cleanFont` checks and clamps any loaded project; `serializeFont` /
   `parseFont` read and write `.fontcraft.json`; `rectangleContour` and
   `ellipseContour` build shapes. Limits: 1024 overlay glyphs, 128 contours,
   2048 nodes per contour, advance and coordinate 16384, units per em
   16–16384.
2. **Studio** (`index.html`, `css/fontcraft.css`, `js/app.js`) in the
   PressCraft look: top bar, menu bar, ribbon, status line, left library,
   canvas desk, inspector, bottom status bar.
   - **Desktop chrome (Build 4):** menu bar File / Edit / View / Tools / Help
     built from `MENUS` in `js/app.js`; ribbon starts with History (undo and
     redo arrow buttons); status line under the ribbon (`#status-left`,
     `role="status"`, shows hints and flashes); bottom bar with `#status-glyph`,
     `#status-mid` (family · style · units per em), the scale group
     (`#zoom-out`, `#zoom-pct`, `#zoom-in`, `#zoom-fit`) and `#status-build`;
     `<dialog>` boxes for Keyboard shortcuts and About FontCraft.
   - **Zoom and pan (Build 4):** `js/view.js` (`FontCraftView`) lays the glyph
     box on the canvas: zoom 1 = fit, 25%–800% in 25% steps, pan in font
     units. Zoom buttons, View menu, `Ctrl+=` / `Ctrl+−`; Fit = `F`, `Ctrl+0`,
     percent readout or Fit button; `Ctrl+wheel` zooms at the pointer; wheel
     and `Shift+wheel` pan; `Space`+drag or middle drag pan. Zoom is saved in
     `fontcraft.ui.v1`; pan resets on a new character.
3. **Drawing tools (Build 2):** Select (`V`), Pen (`P`, drag pulls a curve
   handle, click the first point or Enter closes, Esc drops the shape), Shape
   (`U`, rectangle or ellipse), Erase (`E`). Undo/redo (120 steps, `Ctrl+Z` /
   `Ctrl+Shift+Z` / `Ctrl+Y`). One action = one step.
4. **Import (Build 3):** **Import font…** or **Open…** reads `.ttf` and `.otf`
   (magic sniffed). `js/sfnt.js` reads `glyf` (simple and composite) and CFF
   (CID-keyed Type 2 charstrings); CFF cubics become quadratic nodes within
   0.25 unit. Glyphs load on demand; only edited or added glyphs enter the
   project. The font bytes stay in IndexedDB (`fontcraft` → `sources`); the
   autosaved project is small.
5. **Craft Fonts tab (Build 3):** lists the 7 files of `xoxide101/craft-fonts`
   at the pinned commit (`js/craft-fonts.js`); **Import** downloads from the
   pinned raw URL; **Pick a font file…** opens a local file instead. The
   Characters tab has a search box (character, `U+3042`, glyph name) and
   **More in this font** with **Show more** (120 at a time).
6. **Vector tools (Build 3):** **Reverse outline** (picked contour, or the
   only one); **Remove overlap** via `js/vector.js` +
   `js/vendor/craft-polyclip.js` (0.15-unit flatten for the clip, result is
   vector nodes, outer clockwise, holes counter-clockwise).
7. **Export TTF (Build 3):** `js/ttf.js` writes the ten tables, checksums,
   `cmap` format 4 and/or 12, designer (ID 9) and licence (ID 13). The page
   downloads `<family>.ttf`, loads the bytes with `FontFace` and reports
   `Font check: pass` (or the failure) plus byte size, table count and glyph
   counts. Source merge: unchanged glyphs copied raw, CFF glyphs converted,
   edited glyphs replaced, new glyphs appended.
8. **Autosave and files:** localStorage `fontcraft.project.v1` (debounced
   250 ms, flushed on hide/unload) and `fontcraft.ui.v1`. **Save** writes
   `<family>.fontcraft.json`; **Open…** reads a project or a font; **New**
   starts a blank font; `Ctrl+S` saves. **+ Character** adds a character.

Not built yet: `.woff`/`.woff2` export (Build 4), spacing and kerning tools
(Build 4), preview page, sending a font to `craft-fonts`, picture tracing,
start screen.

## Files

    index.html              studio shell; holds the ?v= marks
    css/fontcraft.css       one stylesheet, PressCraft colour tokens, light + dark
    js/model.js             the font project document and shape helpers
    js/sfnt.js              reads .ttf/.otf fonts (glyf + CFF) into vector contours
    js/ttf.js               writes a .ttf: ten tables, checksums, source merge
    js/vector.js            curve flattening and Remove overlap
    js/vendor/craft-polyclip.js  polygon-clipping 0.15.7 (MIT), from PluginsCraft
    js/craft-fonts.js       catalog of xoxide101/craft-fonts at a pinned commit
    js/view.js              zoom and pan math (font box layout on the canvas)
    js/app.js               the studio: tools, canvas, menus, history, storage, inspector, import/export
    build.json, VERSION     the build number and one note per build
    launcher.json           entry for the Craft Hub (name, icon, group, order)
    package.json            npm test -> node --test
    test/model.test.js      22 tests for js/model.js
    test/sfnt.test.js       6 tests for js/sfnt.js
    test/ttf.test.js        10 tests for js/ttf.js
    test/vector.test.js     6 tests for js/vector.js
    test/view.test.js       7 tests for js/view.js (zoom, pan, layout)
    docs/SPEC.md            product spec and the short plan
    docs/TTF-PLAN.md        TrueType export and import notes, as built
    docs/HANDOFF.md         this file
    docs/API-MAP.md         module exports and browser storage

`js/model.js` is a UMD-style script: in the browser it sets
`window.FontCraftModel`; in Node `require('./js/model.js')` returns the same
API. The other modules follow the same pattern (`FontCraftSfnt`,
`FontCraftTTF`, `FontCraftVector`, `FontCraftCatalog`; the vendored clipper
sets `window.polygonClipping`). That is how the page stays double-click
offline and still has tests.

## Storage

- `fontcraft.project.v1` — the open project, `serializeFont` text (autosave).
  For an imported font: the overlay glyphs only, plus the `source` link.
- `fontcraft.ui.v1` — `{ picked, tool, shape, tab, zoom }`.
- IndexedDB database `fontcraft`, object store `sources` — `key → Uint8Array`
  of each imported font (key = content hash from `Sfnt.keyFor`, about 20–25
  MB for the CFF CJK font, 4–8 MB for the Japanese fonts).
- Keys start with `fontcraft.` so apps on the same web address do not mix.
  Every storage call is wrapped in try/catch: with storage off, the app still
  works in memory and says so after an import.
- On start, the saved project loads and `font.source` reconnects from
  IndexedDB. If the bytes are missing (another browser, cleared site data) the
  overlay still opens and the Source font block explains how to reconnect by
  importing the same file again.
- Planned: `fontcraft.recent.v1`; cache-size readout and cleanup for `sources`.

## Run and check

    cd apps/fontcraft
    open index.html                  # double-click works offline
    python3 -m http.server 8000      # or open http://localhost:8000/
    for f in js/model.js js/sfnt.js js/ttf.js js/vector.js js/craft-fonts.js js/view.js js/app.js; do node --check "$f"; done
    npm test                         # node --test: 51 tests

Optional external check of an exported file (fontTools):

    PYTHONPATH=/tmp/ft python3 /tmp/verify_ft.py out.ttf   # table list + bounds

## How to ship a build

The live repo root is the app folder.

1. Make the change in this folder. If a script or stylesheet changed, bump its
   `?v=` mark in `index.html` (CSS, `view.js` and `app.js` are `?v=4`; the
   other modules are `?v=3`).
2. Bump `"revision"` in `build.json`, add a line at the top of `VERSION`, and
   update `README.md` and `docs/SPEC.md` where the change is described.
3. Run the checks above and `npm test`.
4. Clone the live repo once: `git clone git@github.com-fontcraft:xoxide101/fontcraft.git /tmp/fontcraft-live`.
   Copy the changed files into the clone (the clone root is the app folder),
   commit with a message `Build N: …` and the Freebuff footer, and push `main`.
5. Poll `https://xoxide101.github.io/fontcraft/build.json` until it shows
   `"revision": N`. GitHub Pages takes a few seconds to a minute.

**Access note:** the fontcraft deploy key is `~/.ssh/fontcraft_deploy` and the
SSH host alias is `github.com-fontcraft` (in `~/.ssh/config`). The workspace
root git is a different repo: never stage or commit FontCraft there.

## Build history

| Build | Commit | What changed |
| --- | --- | --- |
| 1 | `3ac00a4` | Project start: repo, docs, short plan, font model, PressCraft-base studio shell |
| 2 | `b90577f` | Drawing tools (select, pen with curve handles, rectangle/ellipse, eraser), undo/redo, autosave, Save/Open `.fontcraft.json`, + Character, outline and side-bearing readout, shape helpers in the model |
| docs | `b6d1d63` | ABDCraft base confirmed as `storytold/fontcraft` (revision 3): SPEC §2 shared parts, TTF plan designer/licence records |
| 3 | `c93c445` | TTF export (`js/ttf.js`) + FontFace check; TTF/OTF import (`js/sfnt.js`) with source-backed vector editing (IndexedDB); Craft Fonts tab (`js/craft-fonts.js`, 7 files of `craft-fonts` at a pinned commit); designer and licence; Reverse outline; Remove overlap with the plugin clipper (`js/vector.js`, `js/vendor/craft-polyclip.js`); search and "More in this font" |
| 4 | (filled after commit) | Desktop chrome: menu bar (File, Edit, View, Tools, Help); ribbon undo/redo arrows; status line under the ribbon; bottom bar with glyph readout and scale (zoom, Fit); canvas zoom and pan (`js/view.js`); Keyboard shortcuts and About dialogs; `build.json` gains `build` 4 |

## Docs index

- [README.md](../README.md) — what FontCraft is, what works, how to run and check.
- [SPEC.md](SPEC.md) — product spec and the short plan for the offline font studio.
- [TTF-PLAN.md](TTF-PLAN.md) — TrueType export and font import notes, as built in Build 3.
- [HANDOFF.md](HANDOFF.md) — this file.
- [API-MAP.md](API-MAP.md) — module exports and browser storage.

## Next steps

1. **Build 5:** `.woff` (zlib via `CompressionStream('deflate')`) and
   `.woff2` (choose a Brotli encoder); spacing and kerning tools (`kern` or
   `GPOS` in the export); name the Craft Fonts store in the export text.
2. **Build 6:** preview specimen, send a finished font to `craft-fonts`
   (zip download the user uploads, or a commit), start screen and starter
   sets, `AGENTS.md`.
3. **Later:** writing CFF/`.otf` (if needed); reading `.ttc`/`.woff`; a
   cache-size readout for the `sources` store; moving `craft-fonts` to a newer
   commit (edit `js/craft-fonts.js` and the catalog test).

## First steps for a new session

1. Read this page, then `README.md` and `docs/SPEC.md` as needed.
2. Run `npm test` in `apps/fontcraft` to see the starting state (51 tests).
3. Keep the repo root as the live site: `index.html` stays at the root.
4. Keep `build.json`, `VERSION` and the `?v=` marks in step.
5. Keep the page working by double-click (`file://`): classic scripts, no
   ES modules in `index.html`.
