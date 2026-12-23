# FontCraft — font studio

FontCraft is an offline font studio and creation tool in the browser. Draw letters, set their spacing, preview real words and export installable `.ttf` and `.woff2` fonts for the Craft apps.

**Status: Build 1 — project start.** The repo, docs, short plan, font-project model and studio shell are here. The shell follows the PressCraft studio base: top bar, ribbon, character grid, canvas desk, inspector and status bar. Drawing tools and export come next.

Open `index.html` in Chrome or Edge. Double-click works: the page needs no server and no internet.

## What works now

- **Characters** (left panel): A–Z, a–z, 0–9 and common punctuation. Click a character to pick it.
- **Desk** (centre): the glyph canvas with the font's metric lines: ascender, cap height, x-height, baseline and descender. The picked character's advance width shows as a vertical line.
- **Inspector** (right): the picked character, codepoint, glyph name and advance width; the font family and metrics. Advance width and family edit now. The other metrics and outlines come in the next builds.
- Not yet: outline drawing, undo, save/open and export. The ribbon shows where they go.

## The plan

The short plan for the offline font studio is in [docs/SPEC.md](docs/SPEC.md). The project map and ship steps are in [docs/HANDOFF.md](docs/HANDOFF.md).

| Build | What it adds |
| --- | --- |
| 1 (this build) | Repo, docs, plan, font model, studio shell |
| 2 | Pen, nodes, shapes, eraser, undo, autosave, `.fontcraft.json` save/open |
| 3 | `.ttf` export from the page |
| 4 | `.woff` / `.woff2` export, spacing and kerning |
| 5 | Preview specimen, import a font to edit, send to `craft-fonts` |

## Files

    index.html              studio shell; holds the ?v= marks
    css/fontcraft.css       one stylesheet
    js/model.js             the font project document (window.FontCraftModel)
    js/app.js               the shell: character grid, canvas desk, inspector
    build.json, VERSION     the build number and one note per build
    launcher.json           entry for the Craft Hub
    test/model.test.js      node --test suite for the font model
    docs/SPEC.md            product spec and short plan
    docs/HANDOFF.md         project map, state, checks, ship steps
    docs/API-MAP.md         the model's exports and the planned bridge

## Run and check

    open index.html                 # double-click it, or:
    python3 -m http.server 8000     # then open http://localhost:8000/
    node --check js/model.js && node --check js/app.js
    npm test                        # node --test: 15 tests

## How fonts move

Fonts used by the Craft apps live in [xoxide101/craft-fonts](https://github.com/xoxide101/craft-fonts). A later build adds "send to craft-fonts". FontCraft itself lives at [xoxide101/fontcraft](https://github.com/xoxide101/fontcraft) and at <https://xoxide101.github.io/fontcraft/>.
