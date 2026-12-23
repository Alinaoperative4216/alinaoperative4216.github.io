/* FontCraft — the studio shell (js/app.js).
 *
 * Build 1: draw the PressCraft-style studio shell from the font project in
 * js/model.js. The canvas shows the metric lines and the picked character.
 * Drawing tools and export come in the next builds.
 */
(function () {
  'use strict';

  const Model = window.FontCraftModel;
  const $ = function (id) { return document.getElementById(id); };

  const state = {
    font: Model.createFont({ family: 'Untitled font' }),
    picked: 65, // 'A'
    build: null
  };

  const VIEW = { xMin: -100, xMax: 1100, yMin: -350, yMax: 950 };

  function codeLabel(cp) {
    return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
  }

  function theme() {
    const css = getComputedStyle(document.documentElement);
    const read = function (name, fallback) {
      return (css.getPropertyValue(name) || '').trim() || fallback;
    };
    return {
      paper: read('--panel', '#fffdf8'),
      line: read('--line', '#ddd5c6'),
      fg: read('--fg', '#23201b'),
      muted: read('--muted', '#6f675b'),
      accent: read('--accent', '#c2185b')
    };
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  // ---- left panel: character grid ----

  function renderGrid() {
    const host = $('glyph-grid');
    host.textContent = '';
    for (const group of Model.CHAR_GROUPS) {
      const wrap = document.createElement('section');
      wrap.className = 'glyph-group';
      const head = document.createElement('h3');
      head.textContent = group.label;
      wrap.appendChild(head);
      const grid = document.createElement('div');
      grid.className = 'glyph-cells';
      for (const ch of group.chars) {
        const cp = ch.codePointAt(0);
        const glyph = Model.glyphFor(state.font, cp);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'glyph-cell';
        btn.dataset.cp = String(cp);
        btn.title = (glyph ? glyph.name : 'no glyph') + ' · ' + codeLabel(cp);
        btn.setAttribute('aria-pressed', cp === state.picked ? 'true' : 'false');
        if (cp === state.picked) btn.classList.add('picked');
        btn.textContent = ch === ' ' ? '␣' : ch;
        btn.addEventListener('click', function () {
          state.picked = cp;
          refresh();
        });
        grid.appendChild(btn);
      }
      wrap.appendChild(grid);
      host.appendChild(wrap);
    }
  }

  // ---- centre desk: canvas with metric lines ----

  function drawGlyphCanvas() {
    const canvas = $('glyph-canvas');
    const frame = $('frame');
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    const cssW = Math.max(300, frame.clientWidth);
    const cssH = Math.max(300, frame.clientHeight);
    const pxW = Math.round(cssW * dpr);
    const pxH = Math.round(cssH * dpr);
    if (canvas.width !== pxW) canvas.width = pxW;
    if (canvas.height !== pxH) canvas.height = pxH;
    canvas.style.width = cssW + 'px';
    canvas.style.height = cssH + 'px';

    const ctx = canvas.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);

    const col = theme();
    const font = state.font;
    const glyph = Model.glyphFor(font, state.picked);
    const ch = String.fromCodePoint(state.picked);

    const pad = 22;
    const unitsW = VIEW.xMax - VIEW.xMin;
    const unitsH = VIEW.yMax - VIEW.yMin;
    const scale = Math.min((cssW - pad * 2) / unitsW, (cssH - pad * 2) / unitsH);
    const boxW = unitsW * scale;
    const boxH = unitsH * scale;
    const left = (cssW - boxW) / 2;
    const top = (cssH - boxH) / 2;
    const originX = left + (0 - VIEW.xMin) * scale;
    const baselineY = top + (VIEW.yMax - 0) * scale;
    const X = function (u) { return originX + u * scale; };
    const Y = function (v) { return baselineY - v * scale; };

    // Paper.
    roundRect(ctx, left, top, boxW, boxH, 12);
    ctx.fillStyle = col.paper;
    ctx.fill();
    ctx.strokeStyle = col.line;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.save();
    roundRect(ctx, left, top, boxW, boxH, 12);
    ctx.clip();

    // Horizontal metric lines.
    const rows = [
      ['Ascender', font.ascender, false],
      ['Cap height', font.capHeight, false],
      ['x-height', font.xHeight, false],
      ['Baseline', 0, true],
      ['Descender', font.descender, false]
    ];
    const lineEnd = left + boxW - Math.max(92, 104 * Math.min(1, scale * 1.6));
    ctx.font = '11px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'right';
    for (const row of rows) {
      const ly = Y(row[1]);
      ctx.beginPath();
      ctx.setLineDash(row[2] ? [] : [4, 4]);
      ctx.strokeStyle = row[2] ? col.fg : col.line;
      ctx.lineWidth = row[2] ? 1.25 : 1;
      ctx.moveTo(left + 12, Math.round(ly) + 0.5);
      ctx.lineTo(lineEnd, Math.round(ly) + 0.5);
      ctx.stroke();
      ctx.fillStyle = col.muted;
      ctx.fillText(row[0] + ' ' + row[1], left + boxW - 8, ly);
    }

    // Vertical lines: origin and advance width.
    const vTop = Y(font.ascender + 100);
    const vBottom = Y(font.descender - 100);
    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = col.line;
    ctx.beginPath();
    ctx.moveTo(Math.round(X(0)) + 0.5, vTop);
    ctx.lineTo(Math.round(X(0)) + 0.5, vBottom);
    ctx.stroke();

    if (glyph) {
      const ax = Math.round(X(glyph.advance)) + 0.5;
      ctx.setLineDash([4, 4]);
      ctx.strokeStyle = col.accent;
      ctx.beginPath();
      ctx.moveTo(ax, vTop);
      ctx.lineTo(ax, vBottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = col.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      const label = 'Advance ' + glyph.advance;
      const nearRight = ax + ctx.measureText(label).width + 10 > left + boxW;
      ctx.textAlign = nearRight ? 'right' : 'left';
      ctx.fillText(label, nearRight ? ax - 6 : ax + 6, top + 10);
    }

    // The picked character, faint, in the cell: a cue, not an outline.
    if (glyph) {
      ctx.setLineDash([]);
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = col.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const boxMidX = X(Math.max(200, glyph.advance / 2));
      const boxMidY = Y((font.capHeight + 0) / 2);
      ctx.font = '600 ' + Math.round(boxH * 0.42) + 'px Georgia, "Times New Roman", serif';
      ctx.fillText(ch, boxMidX, boxMidY);
      ctx.restore();
    }

    // Hint line.
    ctx.setLineDash([]);
    ctx.fillStyle = col.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
    ctx.fillText(glyph ? 'No outline yet · the pen comes in Build 2' : 'This character is not in the font yet', left + 12, Y(font.descender - 100) - 18);

    ctx.restore();
  }

  // ---- right panel: inspector ----

  function updateInspector() {
    const font = state.font;
    const glyph = Model.glyphFor(font, state.picked);
    const ch = String.fromCodePoint(state.picked);
    $('insp-char').textContent = ch;
    $('insp-cp').textContent = codeLabel(state.picked);
    $('insp-name').textContent = glyph ? glyph.name : '—';
    const advance = $('insp-advance');
    advance.value = glyph ? String(glyph.advance) : '';
    advance.disabled = !glyph;
    $('insp-family').value = font.family;
    $('insp-style').textContent = font.style;
    $('insp-upm').textContent = String(font.unitsPerEm);
    $('insp-asc').textContent = String(font.ascender);
    $('insp-cap').textContent = String(font.capHeight);
    $('insp-x').textContent = String(font.xHeight);
    $('insp-desc').textContent = String(font.descender);
    $('project-name').textContent = font.family;
  }

  function updateCap() {
    const glyph = Model.glyphFor(state.font, state.picked);
    const ch = String.fromCodePoint(state.picked);
    const parts = [];
    if (ch === ' ') parts.push('Space');
    else parts.push('Character ' + ch);
    parts.push(codeLabel(state.picked));
    if (glyph) {
      parts.push(glyph.name);
      parts.push('advance ' + glyph.advance);
    } else {
      parts.push('not in the font');
    }
    $('cap').textContent = parts.join(' · ');
  }

  function refresh() {
    renderGrid();
    updateInspector();
    drawGlyphCanvas();
    updateCap();
  }

  // ---- build number ----

  async function loadBuild() {
    try {
      const res = await fetch('./build.json', { cache: 'no-store' });
      if (!res.ok) return;
      const build = await res.json();
      if (!build || build.app !== 'fontcraft') return;
      state.build = build;
      $('build-name').textContent = 'v' + (build.version || 1);
      $('build-rev').textContent = build.revision ? ' · ' + build.revision : '';
      $('status-build').textContent = 'Build ' + (build.revision || '?');
    } catch (err) {
      /* file:// has no fetch; the page keeps its default v1 mark */
    }
  }

  // ---- events ----

  $('insp-advance').addEventListener('input', function () {
    const value = Number($('insp-advance').value);
    if (!Number.isFinite(value)) return;
    Model.setAdvance(state.font, state.picked, value);
    drawGlyphCanvas();
    updateCap();
  });

  $('insp-advance').addEventListener('change', function () {
    updateInspector();
    drawGlyphCanvas();
    updateCap();
  });

  $('insp-family').addEventListener('change', function () {
    const draft = Object.assign({}, state.font, { family: $('insp-family').value });
    const clean = Model.cleanFont(draft);
    if (clean && clean.family) state.font.family = clean.family;
    updateInspector();
  });

  let raf = 0;
  window.addEventListener('resize', function () {
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(drawGlyphCanvas);
  });

  if (window.matchMedia) {
    const dark = window.matchMedia('(prefers-color-scheme: dark)');
    if (dark.addEventListener) dark.addEventListener('change', drawGlyphCanvas);
  }

  // ---- start ----

  refresh();
  loadBuild();
})();
