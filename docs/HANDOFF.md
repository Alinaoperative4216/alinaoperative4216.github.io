# FontCraft — handoff and project map

Last update: December 23, 2026 (Build 1).

This page is the short way into the project. It says where the work lives, what
the app does now, how to check a change, how to ship it, and what comes next.

## Where the project lives

| What | Where |
| --- | --- |
| GitHub project folder | <https://github.com/xoxide101/fontcraft> — the repo root is the app folder |
| Live site (the same files) | <https://xoxide101.github.io/fontcraft/> — GitHub Pages serves `main`, repo root |
| Workspace copy | `apps/fontcraft/` in the Craft workspace |
| Studio base (read) | <https://github.com/xoxide101/presscraft> — the PressCraft studio pattern |
| ABDCraft | not found yet: not in the workspace, not on GitHub under `xoxide101` |
| Fonts for the Craft apps | <https://github.com/xoxide101/craft-fonts> |

GitHub Pages serves the same folder that holds the code. There is no build
output and no second copy to keep in step. A push to `main` changes the live
site. `index.html` must stay at the repo root for Pages to find it.

## State of the work (Build 1)

- `build.json`: app `fontcraft`, version 1, revision 1.
- Tests: 15, all pass (`npm test` in this folder).
- No build step, no backend, no API keys. Static HTML, CSS and classic JS.
- The shell opens offline by double-click on `index.html` (like PressCraft).
  ES modules are not used in the page, so `file://` works.
- The top bar build badge reads `build.json` when served over HTTP; on
  `file://` it keeps its default `v1`.

## What the app is (Build 1)

FontCraft is an offline font studio and creation tool. The full spec and the
short plan are in [SPEC.md](SPEC.md).

Built so far:

1. **Font model** (`js/model.js`): one project = one font object. Family,
   style, 1000 units per em, metric lines (ascender 800, cap 700, x-height
   500, descender −200), glyphs keyed by name (`.notdef`, A–Z, a–z, 0–9 and
   punctuation at start), kerning pairs. `cleanFont` checks and clamps any
   loaded project; `serializeFont` / `parseFont` read and write
   `.fontcraft.json` text.
2. **Studio shell** (`index.html`, `css/fontcraft.css`, `js/app.js`), in the
   PressCraft look: top bar, tool ribbon (buttons disabled until their build),
   left Characters grid, centre canvas desk with metric lines, right
   Inspector, status bar.
3. **Small live edits:** advance width and font family change the model and
   redraw at once. Everything else is read-only for now.

Not built yet: outline drawing, undo, autosave, save/open, export, preview,
import, start screen. The ribbon shows where each tool will go.

## Files

    index.html              studio shell; holds the ?v= marks
    css/fontcraft.css       one stylesheet, PressCraft colour tokens, light + dark
    js/model.js             the font project document; no DOM, no storage
    js/app.js               the shell: character grid, canvas desk, inspector
    build.json, VERSION     the build number and one note per build
    launcher.json           entry for the Craft Hub (name, icon, group, order)
    package.json            npm test -> node --test
    test/model.test.js      15 tests for js/model.js
    docs/SPEC.md            product spec and the short plan
    docs/HANDOFF.md         this file
    docs/API-MAP.md         the model's exports and the planned bridge

`js/model.js` is a UMD-style script: in the browser it sets
`window.FontCraftModel`; in Node `require('./js/model.js')` returns the same
API. That is how the page stays double-click offline and still has tests.

## Storage (planned)

Nothing is stored yet: Build 1 keeps the font in memory and starts fresh on
every reload. Planned keys, all with the `fontcraft.` prefix so apps on the
same web address do not mix:

- `fontcraft.project.v1` — the open project (autosave).
- `fontcraft.ui.v1` — small UI marks (picked character, zoom, panel state).
- `fontcraft.recent.v1` — recent projects list.

A later build can move larger projects to IndexedDB. Save as a file writes
`.fontcraft.json`; open reads it back through `parseFont`.

## Run and check

    cd apps/fontcraft
    open index.html                  # double-click works offline
    python3 -m http.server 8000      # or open http://localhost:8000/
    node --check js/model.js && node --check js/app.js
    npm test                         # node --test: 15 tests

## How to ship a build

The live repo root is the app folder.

1. Make the change in this folder. If a script or stylesheet changed, bump its
   `?v=` mark in `index.html`.
2. Bump `"revision"` in `build.json`, add a line at the top of `VERSION`, and
   update `README.md` and `docs/SPEC.md` where the change is described.
3. Run the checks above and `npm test`.
4. Clone the live repo once: `git clone git@github.com-fontcraft:xoxide101/fontcraft.git /tmp/fontcraft-live`.
   Copy the changed files into the clone (the clone root is the app folder),
   commit with a message `Build N: …`, and push `main`.
5. Poll `https://xoxide101.github.io/fontcraft/build.json` until it shows
   `"revision": N`. GitHub Pages takes a few seconds to a minute.

**Access note:** the fontcraft deploy key is `~/.ssh/fontcraft_deploy` and the
SSH host alias is `github.com-fontcraft` (in `~/.ssh/config`). The workspace
root git is a different repo: never stage or commit FontCraft there.

## Build history

| Build | Commit | What changed |
| --- | --- | --- |
| 1 | this first commit | Project start: repo, docs, short plan, font model, PressCraft-base studio shell |

## Docs index

- [README.md](../README.md) — what FontCraft is, what works, how to run and check.
- [SPEC.md](SPEC.md) — product spec and the short plan for the offline font studio.
- [HANDOFF.md](HANDOFF.md) — this file.
- [API-MAP.md](API-MAP.md) — the model's exports and the planned bridge.

## Next steps

1. **Build 2:** pen tool on the canvas (on-curve and off-curve nodes), select
   and move nodes, rectangle/ellipse shapes, eraser, undo/redo, autosave in
   `fontcraft.project.v1`, Save/Open `.fontcraft.json`.
2. **Build 3:** `.ttf` writer in the page; load the bytes with `FontFace` and
   draw a sample to prove the font renders.
3. **Build 4:** `.woff` (zlib), then `.woff2` (Brotli — choose an encoder);
   spacing and kerning tools; font package for `craft-fonts`.
4. Find **ABDCraft** and note which base parts FontCraft should share.

## First steps for a new session

1. Read this page, then `README.md` and `docs/SPEC.md` as needed.
2. Run `npm test` in `apps/fontcraft` to see the starting state.
3. Keep the repo root as the live site: `index.html` stays at the root.
4. Keep `build.json`, `VERSION` and the `?v=` marks in step.
5. Keep the page working by double-click (`file://`): classic scripts, no
   ES modules in `index.html`.
