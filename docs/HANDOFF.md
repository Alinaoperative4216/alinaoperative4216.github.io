# FontCraft — handoff and project map

Last update: December 23, 2026 (Build 2).

This page is the short way into the project. It says where the work lives, what
the app does now, how to check a change, how to ship it, and what comes next.

## Where the project lives

| What | Where |
| --- | --- |
| GitHub project folder | <https://github.com/xoxide101/fontcraft> — the repo root is the app folder |
| Live site (the same files) | <https://xoxide101.github.io/fontcraft/> — GitHub Pages serves `main`, repo root |
| Workspace copy | `apps/fontcraft/` in the Craft workspace |
| Studio base (read) | <https://github.com/xoxide101/presscraft> — the PressCraft studio pattern |
| ABDCraft base (read) | <https://github.com/storytold/fontcraft> — ArtCraft's FontCraft font manager (Rust, MIT OR Apache-2.0); confirmed by the user Dec 23. Shared parts: Craft Fonts store, Info facts, Glyphs/Guides words, and the 10 tables its reader reads (same set Build 3 writes). See SPEC §2. |
| Fonts for the Craft apps | <https://github.com/xoxide101/craft-fonts> |

GitHub Pages serves the same folder that holds the code. There is no build
output and no second copy to keep in step. A push to `main` changes the live
site. `index.html` must stay at the repo root for Pages to find it.

## State of the work (Build 2)

- `build.json`: app `fontcraft`, version 1, revision 2.
- Tests: 20, all pass (`npm test` in this folder).
- No build step, no backend, no API keys. Static HTML, CSS and classic JS.
- The shell opens offline by double-click on `index.html` (like PressCraft).
  ES modules are not used in the page, so `file://` works.
- Build 1 was reviewed at the start of Build 2: the advance field no longer
  turns empty to 0, and focus/change handling for advance and family gives one
  undo step per edit.

## What the app is (Build 2)

FontCraft is an offline font studio and creation tool. The full spec and the
short plan are in [SPEC.md](SPEC.md); the `.ttf` plan is in
[TTF-PLAN.md](TTF-PLAN.md).

Built so far:

1. **Font model** (`js/model.js`): one project = one font object. Family,
   style, 1000 units per em, metric lines (ascender 800, cap 700, x-height
   500, descender −200), glyphs keyed by name (`.notdef`, A–Z, a–z, 0–9 and
   punctuation at start), kerning pairs. `cleanFont` checks and clamps any
   loaded project; `serializeFont` / `parseFont` read and write
   `.fontcraft.json` text. `rectangleContour` and `ellipseContour` build the
   shape outlines (quadratic nodes for the ellipse).
2. **Studio shell** (`index.html`, `css/fontcraft.css`, `js/app.js`), in the
   PressCraft look: top bar, tool ribbon, left Characters grid, centre canvas
   desk with metric lines, right Inspector, status bar.
3. **Drawing tools (Build 2):**
   - **Select** (`V`): click a point, drag to move it; Delete/Backspace
     removes the picked point.
   - **Pen** (`P`): click adds an on-curve point; press-and-drag pulls an
     off-curve handle after that point (the control for the next segment);
     click the first point (or Enter) closes the contour; Esc drops the shape
     being drawn.
   - **Shape** (`U`): drag to draw a **Rectangle** or **Ellipse** (chosen in
     the ribbon). Clamped to at least 8 units.
   - **Erase** (`E`): click a point to remove it; click inside a shape to
     remove the whole contour.
4. **History:** undo/redo buttons and `Ctrl+Z` / `Ctrl+Shift+Z` (`Ctrl+Y`).
   One action = one step (a node drag is one step). Up to 120 steps.
5. **Autosave and files:** the project saves to localStorage
   `fontcraft.project.v1` (debounced 250 ms, flushed on hide/unload). Save
   writes `<family>.fontcraft.json`; Open reads it back; New starts a blank
   font. **+ Character** adds a character to the font.
6. **Inspector:** character, codepoint, glyph name, advance width, outline
   count, side bearings (Left = xMin, Right = advance − xMax); font family and
   metrics. Advance width and family edit now, each as one undo step. The
   grid marks characters that have an outline.

Not built yet: `.ttf` export (Build 3 — see [TTF-PLAN.md](TTF-PLAN.md)),
`.woff`/`.woff2`, spacing and kerning, preview page, import of an existing
font, picture tracing, start screen.

## Files

    index.html              studio shell; holds the ?v= marks
    css/fontcraft.css       one stylesheet, PressCraft colour tokens, light + dark
    js/model.js             the font project document and shape helpers
    js/app.js               the studio: tools, canvas, history, storage, inspector
    build.json, VERSION     the build number and one note per build
    launcher.json           entry for the Craft Hub (name, icon, group, order)
    package.json            npm test -> node --test
    test/model.test.js      20 tests for js/model.js
    docs/SPEC.md            product spec and the short plan
    docs/TTF-PLAN.md        TrueType (.ttf) export plan for Build 3
    docs/HANDOFF.md         this file
    docs/API-MAP.md         the model's exports and the planned bridge

`js/model.js` is a UMD-style script: in the browser it sets
`window.FontCraftModel`; in Node `require('./js/model.js')` returns the same
API. That is how the page stays double-click offline and still has tests.

## Storage

- `fontcraft.project.v1` — the open project, `serializeFont` text (autosave).
- `fontcraft.ui.v1` — `{ picked, tool, shape }`.
- Both keys start with `fontcraft.` so apps on the same web address do not
  mix. Every read and write is wrapped in try/catch: with storage off, the
  app still works in memory.
- Planned: `fontcraft.recent.v1`; IndexedDB if projects grow large.

## Run and check

    cd apps/fontcraft
    open index.html                  # double-click works offline
    python3 -m http.server 8000      # or open http://localhost:8000/
    node --check js/model.js && node --check js/app.js
    npm test                         # node --test: 20 tests

## How to ship a build

The live repo root is the app folder.

1. Make the change in this folder. If a script or stylesheet changed, bump its
   `?v=` mark in `index.html`.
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
| 2 | this build | Drawing tools (select, pen with curve handles, rectangle/ellipse, eraser), undo/redo, autosave, Save/Open `.fontcraft.json`, + Character, outline and side-bearing readout, shape helpers in the model; TTF export plan in `docs/TTF-PLAN.md` |

## Docs index

- [README.md](../README.md) — what FontCraft is, what works, how to run and check.
- [SPEC.md](SPEC.md) — product spec and the short plan for the offline font studio.
- [TTF-PLAN.md](TTF-PLAN.md) — the `.ttf` export plan for Build 3.
- [HANDOFF.md](HANDOFF.md) — this file.
- [API-MAP.md](API-MAP.md) — the model's exports and the planned bridge.

## Next steps

1. **Build 3:** write `js/ttf.js` and `test/ttf.test.js` from
   [TTF-PLAN.md](TTF-PLAN.md) (ten tables, checksums, format 4 `cmap`,
   `FontFace` check, Reverse outline button), wire the TTF button in Export.
2. **Build 4:** `.woff` (zlib via `CompressionStream('deflate')`), then
   `.woff2` (Brotli — choose an encoder); spacing and kerning tools.
3. **ABDCraft base — done (Dec 23):** the user pointed to
   `storytold/fontcraft`. Read it and recorded the shared parts in SPEC §2. No
   code to take (it is Rust/egui desktop code). The Export text for Build 3
   should name the Craft Fonts store as the place to put the `.ttf`.
4. **Build 5:** preview specimen, import an existing font, `craft-fonts`
   package.

## First steps for a new session

1. Read this page, then `README.md` and `docs/SPEC.md` as needed.
2. Run `npm test` in `apps/fontcraft` to see the starting state.
3. Keep the repo root as the live site: `index.html` stays at the root.
4. Keep `build.json`, `VERSION` and the `?v=` marks in step.
5. Keep the page working by double-click (`file://`): classic scripts, no
   ES modules in `index.html`.
