# FontCraft — product spec and short plan

Status: concept v0.2, Build 2 (drawing tools), December 23, 2026.

This is the short plan for an offline browser font studio. FontCraft is a font
tool and a creation tool: you draw a typeface, set its metrics and spacing,
preview it in real words, and export a font you can install or use in the
Craft apps. The `.ttf` export steps are in [TTF-PLAN.md](TTF-PLAN.md).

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
  the same facts our `name` records must carry (designer and licence come in
  Build 3 when the model gets those fields).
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
| `unitsPerEm` | Design units in one em | `1000` |
| `ascender`, `capHeight`, `xHeight`, `descender` | The metric lines | `800`, `700`, `500`, `−200` |
| `glyphs` | One entry per glyph, keyed by glyph name | `notdef` + A–Z, a–z, 0–9, punctuation |
| `kerning` | Pairs `{ left, right, value }` between glyph names | none |

A glyph is `{ name, cp, advance, contours }`:

- `name`: glyph name (`A`, `zero`, `period`, `space`, `uni20AC`).
- `cp`: Unicode codepoint, or `null` for `.notdef`.
- `advance`: the glyph's width in font units (space 300, others 600 at start).
- `contours`: closed outlines. Each contour is a list of nodes
  `{ x, y, on }`; `on` is an on-curve point or a quadratic off-curve control
  point (the TrueType shape). All contours are closed.

The project file is `.fontcraft.json` (readable JSON). A project saved here
opens in a later build without loss.

## 4. The studio

- **Top bar:** logo, project name, undo/redo, Save, Offline pill, build badge.
- **Ribbon:** Characters (add, import picture), Draw (select, pen, shape,
  eraser), Metrics (metric lines, spacing), Export (TTF, WOFF2).
- **Left panel — Characters:** rows for A–Z, a–z, 0–9 and punctuation. A
  glyph without a real outline can show a mark. Click to pick a character.
- **Desk — glyph canvas:** paper cell with guides for ascender, cap height,
  x-height, baseline and descender; the start line at 0; the advance width
  line; a faint cue of the picked character. Zoom and pan; on-canvas readouts
  of advance and side bearings.
- **Right panel — Inspector:** the picked glyph (character, codepoint, name,
  advance, left and right side bearings, bounds) and the font (family, style,
  units per em, ascender, cap height, x-height, descender).
- **Start screen:** blank font, or start from a starter set (later).
- **Preview:** type sample words in the font being drawn, at several sizes,
  on light and dark paper.

## 5. Tools

Built in Build 2 (marked ✓); the rest come in later builds.

1. ✓ **Select / move:** click a point and drag it; Delete removes it.
2. ✓ **Pen:** click adds an on-curve point; drag pulls an off-curve handle
   after that point; click the first point (or Enter) closes the contour;
   Esc drops the shape being drawn.
3. ✓ **Shape:** rectangle and ellipse, dragged on the canvas.
4. ✓ **Eraser:** click a point to remove it, or click inside a shape to
   remove the whole contour.
5. **Import a picture** (later): load a PNG/JPG/SVG drawing to trace over it
   (the picture is a guide, never part of the font).
6. **Metrics:** advance width and family edit now; sliders that move the
   metric lines for the whole font come later.
7. **Spacing** (Build 4): a row of glyphs to set advances by eye; kerning
   pairs.
8. ✓ **Undo / redo:** one step per action (120 steps). Export never touches
   the project.

## 6. Export

- **`.ttf` (Build 3):** TrueType file written in the page. Tables: `head`,
  `hhea`, `maxp`, `OS/2`, `hmtx`, `cmap` (format 4), `loca`, `glyf`, `name`,
  `post`. Quadratic contours map straight from the model. The byte-level
  plan is in [TTF-PLAN.md](TTF-PLAN.md).
- **Check:** load the bytes with the browser's `FontFace` API and draw sample
  text on a canvas. A font that cannot render is not done.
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
| **2** (this build) | Canvas drawing: pen, nodes, shapes, eraser; pick/move; undo/redo; autosave; Save/Open `.fontcraft.json` | A glyph outline can be drawn, saved and reopened |
| 3 | `.ttf` export and font check ([TTF-PLAN.md](TTF-PLAN.md)) | An exported font loads with `FontFace` and draws A–Z, a–z, 0–9 in the browser |
| 4 | `.woff` and `.woff2` export; spacing and kerning tools | PressCraft can use a FontCraft font from `craft-fonts` |
| 5 | Preview specimen; import an existing `.ttf`/`.woff` to edit | Import → change → export round-trip |
| 6 | Start screen and starter sets; shortcuts; `AGENTS.md` | A new user can make a first font without help |

## 9. Open questions

1. **ABDCraft:** closed — it is `storytold/fontcraft`; see §2. Still open:
   should FontCraft also manage and preview installed fonts like that app (item
   4), or only create new ones?
2. **Outlines:** first export is TrueType (quadratic). Add cubic curves and
   `.otf` (CFF) only if a later build needs them.
3. **WOFF2:** which Brotli encoder to vendor, and its licence and size?
4. **Font library:** should FontCraft also preview and manage existing fonts,
   or only create new ones? Plan: create first.
5. **Craft apps:** how a finished font reaches `craft-fonts` — a commit from
   the studio (it cannot push offline), or a zip download the user uploads.
6. **Images to trace:** embed the picture in the project file, or keep it
   only for the session?
7. **Contour direction:** the export plan keeps the drawn direction and adds a
   Reverse outline button; is auto-fixing single contours acceptable?
