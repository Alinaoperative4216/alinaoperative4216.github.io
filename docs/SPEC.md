# FontCraft — product spec and short plan

Status: concept v0.4, Build 4 (desktop chrome: menu bar, status line, scale and Fit, zoom and pan), December 23, 2026.

This is the short plan for an offline browser font studio. FontCraft is a font
tool and a creation tool: you draw a typeface or open an existing `.ttf`/`.otf`
to edit in vector mode, set metrics and spacing, preview it in real words, and
export a font you can install or use in the Craft apps. The `.ttf` export and
import notes are in [TTF-PLAN.md](TTF-PLAN.md).

## 1. What it is

- **A creation tool.** Draw every glyph on a canvas, set its width, then
  export a real font file (`.ttf`, `.woff2`).
- **Offline.** No server, no account, no upload. The project stays in this
  browser. Files leave only when you export or save them.
- **For the Craft apps.** Fonts made here can go to `xoxide101/craft-fonts`,
  so PressCraft, Syncraft and the other apps can use them.
- **First goal:** one small, clean text and display face that installs and
  renders in a browser, then in PressCraft.

## 2. The base

FontCraft does **not** grow from the Syncraft board. It is closer to
**PressCraft** and **ABDCraft** (`storytold/fontcraft`): a studio with a canvas
and creation tools, plus a font tool.

From the **PressCraft** base (`xoxide101/presscraft`):

- Plain files, no build step. **Open `index.html` by double-click.** Works
  offline from the folder, needs no server.
- Studio layout: top bar, ribbon with tool groups, left library panel, centre
  desk with a canvas, right inspector, status bar.
- Light and dark themes from one set of colour tokens (`css/`), a `.json`
  project file per project, autosave in the browser, `launcher.json` for the
  Craft Hub, screenshots in `docs/`.
- Classic scripts and one test file run with Node.

From **ABDCraft** — **confirmed Dec 23, 2026:** its public repo is
**`storytold/fontcraft`** (ArtCraft's FontCraft, a cross-platform font manager
for the Craft Apps: Rust + egui, MIT OR Apache-2.0, app id
`ai.storyteller.fontcraft`). It is a desktop font manager, not a drawing
studio, and it is external to `xoxide101`. FontCraft takes these shared parts:

- **Craft Fonts store** as the export target: macOS
  `~/Library/Application Support/Craft Fonts`, Windows
  `%LOCALAPPDATA%\Craft Fonts`, Linux and the BSDs `$XDG_DATA_HOME/craft-fonts`.
- **The same outline tables it reads:** `head hhea maxp OS/2 hmtx cmap name
  post glyf loca`. Build 3 writes exactly this set, so a FontCraft `.ttf` is
  readable by the browser and by the ArtCraft app. (It also reads CFF, CFF2,
  GSUB, `kern`; colour tables COLR, sbix, CBDT; and ignores `SVG ` glyphs. It
does not list a bitmap-only font with no outlines.)
- **Font facts it shows in Info:** designer, licence, scripts and languages —
  the same facts our `name` records carry: designer (ID 9) and licence
  (ID 13) are in the model and written since Build 3.
- **Words for the same views:** Glyphs grid (search by character, code point
  or glyph name; copy character, code point, HTML entity, glyph name), Info,
  Waterfall, Tester, Compare (2–6 families, rows or columns) with **Guides**
  (baseline, x-height, cap-height), and sample text and size in the toolbar.
- **Web use:** CSS `@font-face` copy and a web font kit with CSS and files
  (Build 4, with the `.woff2` export).

Its code is Rust desktop code, so no code is copied. Its name FontCraft is
shared with the ArtCraft app; our repo is `xoxide101/fontcraft`.

From **Syncraft**: only the repo and docs pattern. Repo root = app folder =
live site; `build.json`, `VERSION`, `?v=` marks; `docs/` with SPEC, HANDOFF
and API-MAP; tests with `npm test` (`node --test`).

## 3. What a font project holds

One project is one font. The model lives in `js/model.js`.

| Field | Meaning | Default |
| --- | --- | --- |
| `family`, `style` | Name shown in font menus | `Untitled font`, `Regular` |
| `designer`, `licence` | Credits and licence text (`name` IDs 9 and 13) | empty |
| `unitsPerEm` | Design units in one em (16–16384; an imported font keeps its own) | `1000` |
| `ascender`, `capHeight`, `xHeight`, `descender` | The metric lines | `800`, `700`, `500`, `−200` |
| `glyphs` | One entry per glyph, keyed by glyph name | `notdef` + A–Z, a–z, 0–9, punctuation |
| `kerning` | Pairs `{ left, right, value }` between glyph names | none |
| `source` | Link to an imported source font `{ key, file, format, glyphs }`, or `null` | `null` |

A glyph is `{ name, cp, advance, contours }`:

- `name`: glyph name (`A`, `zero`, `period`, `space`, `uni20AC`).
- `cp`: Unicode codepoint, or `null` for `.notdef`.
- `advance`: the glyph's width in font units (space 300, others 600 at start).
- `contours`: closed outlines. Each contour is a list of nodes
  `{ x, y, on }`; `on` is an on-curve point or a quadratic off-curve control
  point (the TrueType shape). All contours are closed.

The project file is `.fontcraft.json` (readable JSON). A project saved here
opens in a later build without loss.

**Source-backed projects (Build 3).** When you import a `.ttf` or `.otf`, the
font bytes stay in this browser (IndexedDB `fontcraft` → `sources`) and the
project holds only the glyphs you edit or add, plus the `source` link. The
Edit overlay is a small file even for a 65,535-glyph font. On TTF export the
overlay merges back into the source font (raw copy of unchanged glyphs; CFF
glyphs converted to quadratic TrueType contours; edited glyphs replaced; new
glyphs appended).

## 4. The studio

- **Top bar:** logo, project name, Offline pill, build badge.
- **Menu bar:** File (New font, Open…, Save, Import font…, Craft Fonts,
  Export TTF, Export WOFF2), Edit (Undo, Redo, Add character…, Delete picked
  point, Reverse outline, Remove overlap), View (Zoom in, Zoom out, Fit
  glyph, Characters tab, Craft Fonts tab, Find a character), Tools (Select,
  Pen, Rectangle, Ellipse, Erase), Help (Keyboard shortcuts, About
  FontCraft). Hover switches an open menu; Esc or a click outside closes
  it. Items that need history or a picked point are off until they can run.
- **Ribbon:** History (undo and redo arrow buttons), Characters (add,
  import picture), Font (import font, Craft Fonts), Draw (select, pen,
  shape, eraser), Export (TTF, WOFF2).
- **Status line (under the ribbon):** the tool hint and short messages:
  imports, export result, errors.
- **Left panel — Characters tab:** rows for A–Z, a–z, 0–9 and punctuation,
  then **More in this font** (with Show more) for large fonts. A search box
  finds a character, a code point or a glyph name. A glyph without a real
  outline can show a mark. Click to pick a character.
- **Left panel — Craft Fonts tab:** the 7 files (6 families) used by the other
  Craft apps, from `xoxide101/craft-fonts` at a pinned commit, each with an
  **Import** button and a **Pick a font file…** fallback.
- **Desk — glyph canvas:** paper cell with guides for ascender, cap height,
  x-height, baseline and descender; the start line at 0; the advance width
  line; a faint cue of the picked character. The box follows the font's units
  per em and metrics. Zoom (25%–800%, 25% steps) and pan (Space+drag, middle
  drag, wheel, Shift+wheel, Ctrl+wheel at the pointer) keep every node vector
  and hit-testable; Fit (F, Ctrl+0) returns to 100% with the box centred.
- **Right panel — Inspector:** the picked glyph (character, codepoint, name,
  advance, outline count, side bearings), **Reverse outline** and **Remove
  overlap**; the font (family, style, designer, licence, units per em,
  ascender, cap height, x-height, descender); a **Source font** block.
- **Bottom bar:** the picked glyph readout (character, code point, name,
  advance, shapes, points), the font summary (family, style, units per em),
  the scale controls (−, percent readout, +, Fit) and the build label.
- **Dialogs:** Keyboard shortcuts (?), About FontCraft (version and build).
- **Start screen:** blank font, or start from a starter set (later).
- **Preview:** type sample words in the font being drawn, at several sizes,
  on light and dark paper (later).

## 5. Tools

Built in Build 2 or Build 3 (marked ✓); the rest come in later builds.

1. ✓ **Select / move:** click a point and drag it; Delete removes it.
2. ✓ **Pen:** click adds an on-curve point; drag pulls an off-curve handle
   after that point; click the first point (or Enter) closes the contour;
   Esc drops the shape being drawn.
3. ✓ **Shape:** rectangle and ellipse, dragged on the canvas.
4. ✓ **Eraser:** click a point to remove it, or click inside a shape to
   remove the whole contour.
5. ✓ **Import fonts (Build 3):** `.ttf` and `.otf` (TrueType `glyf` and CFF).
   Everything opens in vector mode: TrueType nodes stay exact; CFF cubics
   become quadratic vector nodes within 0.25 font unit. Imported glyphs use
   the same tools as drawn glyphs, layer by layer on the source font.
6. ✓ **Reverse outline (Build 3):** reverse the picked contour, or the only
   contour; TTF export also fixes a lone counter-clockwise outline.
7. ✓ **Remove overlap (Build 3):** the plugin polygon clipper (PluginsCraft
   `include/craft-polyclip.js`, polygon-clipping 0.15.7, MIT, vendored in
   `js/vendor/`) unions overlapping shapes and cuts holes; curves flatten only
   for the clip at 0.15 unit and the result is vector nodes again.
8. **Import a picture** (later): load a PNG/JPG/SVG drawing to trace over it
   (the picture is a guide, never part of the font).
9. **Metrics:** advance width, family, designer and licence edit now; sliders
   that move the metric lines for the whole font come later.
10. **Spacing** (Build 4): a row of glyphs to set advances by eye; kerning
    pairs.
11. ✓ **Undo / redo:** one step per action (120 steps). Export never touches
    the project.
12. ✓ **Zoom and pan (Build 4):** 25%–800% in 25% steps from the bottom bar,
    the View menu or `Ctrl+=` / `Ctrl+−`; `F` / `Ctrl+0`, the percent readout
    or Fit returns to 100%; `Ctrl+wheel` zooms at the pointer; wheel and
    `Shift+wheel` pan; `Space`+drag or middle drag pans. Zoom is saved with
    the UI marks; pan resets on a new character.
13. ✓ **Keyboard shortcuts (Build 4):** Help › Keyboard shortcuts (`?`) lists
    every key.

## 6. Export

- **`.ttf` (Build 3, built):** TrueType file written in the page. Tables:
  `head`, `hhea`, `maxp`, `OS/2`, `hmtx`, `cmap` (format 4 and/or format 12),
  `loca`, `glyf`, `name` (including designer and licence), `post`. Quadratic
  contours map straight from the model; unchanged source-font glyphs are
  copied raw; CFF source glyphs are converted to quadratic contours. The
  notes are in [TTF-PLAN.md](TTF-PLAN.md).
- **Check:** load the bytes with the browser's `FontFace` API (`face.load()`).
  The status line shows `Font check: pass` or the failure. A font that cannot
  load is not done.
- **`.woff` (Build 4):** the same tables in a WOFF 1 container; zlib
  compression is built into the browser (`CompressionStream('deflate')`).
- **`.woff2` (Build 4):** WOFF2 container; it needs Brotli compression. Plan:
  vendor a small Brotli encoder, or write WOFF2 only where Brotli is
  available. Decide in Build 4; until then WOFF covers every browser.
- **Font package for the Craft apps:** a folder with `.ttf` + `.woff2` and a
  small `fonts.css` (`@font-face` lines), ready for `xoxide101/craft-fonts`.

## 7. Rules

- No glyph, contour or value changes without the user's action.
- One action = one undo step.
- Export and save never change the project.
- The project stays in this browser unless the user exports or saves it.
- `index.html` must keep working offline by double-click.
- Keep `build.json`, `VERSION` and the `?v=` marks in step.

## 8. Build plan (short)

| Build | What it adds | Done when |
| --- | --- | --- |
| **1** | Repo, docs, plan, font model, studio shell | Live site shows Build 1; 15 tests pass |
| **2** | Canvas drawing: pen, nodes, shapes, eraser; pick/move; undo/redo; autosave; Save/Open `.fontcraft.json` | A glyph outline can be drawn, saved and reopened |
| **3** | `.ttf` export with `FontFace` check; TTF/OTF import with source-backed vector editing; Craft Fonts catalog (7 files of `craft-fonts`); designer and licence; Reverse outline; Remove overlap with the plugin clipper | A real font imports, edits on the canvas and exports to a `.ttf` that passes the browser's `FontFace` load |
| **4** (this build) | Desktop chrome: menu bar (File, Edit, View, Tools, Help), ribbon undo/redo arrows, status line under the ribbon, bottom bar with glyph readout and scale (zoom, Fit), canvas zoom and pan, shortcuts and About dialogs | The studio has the usual menu, ribbon, status line and zoom controls; a real glyph zooms and pans on the canvas |
| 5 | `.woff` and `.woff2` export; spacing and kerning tools | PressCraft can use a FontCraft font from `craft-fonts` |
| 6 | Preview specimen; send to `craft-fonts`; start screen and starter sets; `AGENTS.md` | A new user can make a first font without help |

## 9. Open questions

1. **ABDCraft:** closed — it is `storytold/fontcraft`; see §2. Still open:
   should FontCraft also manage and preview installed fonts like that app (item
   4), or only create new ones?
2. **Outlines:** import reads TrueType and CFF (cubics become quadratic
   nodes within 0.25 unit); export writes TrueType only. Writing CFF/`.otf`
   stays open — add it only if a later build needs it.
3. **WOFF2:** which Brotli encoder to vendor, and its licence and size?
4. **Font library:** should FontCraft also preview and manage existing fonts,
   or only create new ones? Plan: create first.
5. **Craft apps:** how a finished font reaches `craft-fonts` — a commit from
   the studio (it cannot push offline), or a zip download the user uploads.
6. **Images to trace:** embed the picture in the project file, or keep it
   only for the session?
7. **Contour direction:** closed in Build 3 — a lone counter-clockwise
   outline is reversed on export; several contours keep their direction, and
   the Reverse outline button changes it by hand. **Font store growth:**
   imported source fonts stay in IndexedDB (`fontcraft` → `sources`); add a
   cache-size readout and cleanup in a later build.
