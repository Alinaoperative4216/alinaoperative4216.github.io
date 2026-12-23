# FontCraft — font studio

FontCraft is an offline font studio and creation tool in the browser. Draw letters, set their spacing, preview real words and export installable `.ttf` and `.woff2` fonts for the Craft apps.

**Status: Build 2 — drawing tools.** The shell follows the PressCraft studio base: top bar, ribbon, character grid, canvas desk, inspector and status bar.

Open `index.html` in Chrome or Edge. Double-click works: the page needs no server and no internet.

## What works now

- **Draw (ribbon):** **Select** (click a point and drag to move it, Delete removes it), **Pen** (click to add a point; drag to pull a curve handle; click the first point or press Enter to close the shape; Esc drops the shape), **Shape** (drag to draw a rectangle or an ellipse), **Erase** (click a point to remove it, or click inside a shape to remove the whole shape). Keys: `V`, `P`, `U`, `E`.
- **Characters** (left panel): A–Z, a–z, 0–9 and common punctuation. Click a character to pick it. A dot marks a character that has an outline. **+ Character** adds another character.
- **Desk** (centre): the glyph canvas with the metric lines (ascender, cap height, x-height, baseline, descender) and the advance line. Outlines show as they are drawn; points show as squares (on the curve) and circles (curve handles). The picked character is faint in the cell while it has no outline.
- **Inspector** (right): character, codepoint, glyph name, advance width, outline count and side bearings; font family and metrics. Advance width and family edit now.
- **Undo / redo:** buttons and `Ctrl+Z` / `Ctrl+Shift+Z`.
- **Autosave** in this browser (`fontcraft.project.v1`). **Save** writes `<family>.fontcraft.json`; **Open…** reads it back; **New** starts a blank font. `Ctrl+S` saves.
- Not yet: `.ttf` / `.woff2` export (Builds 3–4), preview page, import of existing fonts, picture tracing.

## The plan

- The short plan for the offline font studio is in [docs/SPEC.md](docs/SPEC.md).
- The TrueType export plan is in [docs/TTF-PLAN.md](docs/TTF-PLAN.md).
- The project map and ship steps are in [docs/HANDOFF.md](docs/HANDOFF.md).

| Build | What it adds |
| --- | --- |
| 1 | Repo, docs, plan, font model, studio shell |
| 2 (this build) | Pen, points, shapes, eraser, undo, autosave, `.fontcraft.json` save/open |
| 3 | `.ttf` export from the page, font check, reverse outline |
| 4 | `.woff` / `.woff2` export, spacing and kerning |
| 5 | Preview specimen, import a font to edit, send to `craft-fonts` |
| 6 | Start screen, starter sets, shortcuts, `AGENTS.md` |

## Files

    index.html              studio shell; holds the ?v= marks
    css/fontcraft.css       one stylesheet
    js/model.js             the font project document and shape helpers
    js/app.js               the studio: tools, canvas, history, storage, inspector
    build.json, VERSION     the build number and one note per build
    launcher.json           entry for the Craft Hub
    test/model.test.js      node --test suite for the font model (20 tests)
    docs/SPEC.md            product spec and short plan
    docs/TTF-PLAN.md        TrueType (.ttf) export plan for Build 3
    docs/HANDOFF.md         project map, state, checks, ship steps
    docs/API-MAP.md         the model's exports and the planned bridge

## Run and check

    open index.html                 # double-click it, or:
    python3 -m http.server 8000     # then open http://localhost:8000/
    node --check js/model.js && node --check js/app.js
    npm test                        # node --test: 20 tests

## How fonts move

The studio follows the PressCraft studio pattern (`xoxide101/presscraft`). The font-tool conventions come from ArtCraft's FontCraft font manager, the confirmed ABDCraft base ([storytold/fontcraft](https://github.com/storytold/fontcraft)): the Craft Fonts store, the same ten outline tables, Info facts, view words and web font use — see [docs/SPEC.md](docs/SPEC.md) §2. Fonts used by the Craft apps live in [xoxide101/craft-fonts](https://github.com/xoxide101/craft-fonts). A later build adds "send to craft-fonts". FontCraft itself lives at [xoxide101/fontcraft](https://github.com/xoxide101/fontcraft) and at <https://xoxide101.github.io/fontcraft/>.
