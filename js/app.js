/* FontCraft — the studio (js/app.js).
 *
 * Build 2: drawing tools on the glyph canvas (select/move points, pen with
 * corner points and curve handles, rectangle and ellipse shapes, eraser),
 * undo/redo, autosave in this browser, Save/Open .fontcraft.json, and a live
 * outline and side-bearing readout. Everything stays in this browser.
 */
(function () {
  'use strict';

  const Model = window.FontCraftModel;
  const $ = function (id) { return document.getElementById(id); };

  const PROJECT_KEY = 'fontcraft.project.v1';
  const UI_KEY = 'fontcraft.ui.v1';
  const TOOLS = ['select', 'pen', 'shape', 'erase'];
  const SHAPES = ['rect', 'ellipse'];
  const MAX_HISTORY = 120;
  const NODE_HIT_PX = 9;
  const CLOSE_HIT_PX = 11;
  const MIN_SHAPE_UNITS = 8;
  const VIEW = { xMin: -100, xMax: 1100, yMin: -350, yMax: 950 };

  const state = {
    font: Model.createFont({ family: 'Untitled font' }),
    picked: 65, // 'A'
    tool: 'select',
    shape: 'rect',
    selected: null, // { contour, node }
    active: null, // contour index that the pen is drawing
    build: null
  };

  const view = { scale: 1, originX: 0, baselineY: 0 };
  let past = [];
  let future = [];
  let gesture = null;
  let hover = null;
  let drawQueued = false;
  let saveTimer = 0;
  let statusTimer = 0;
  let editBefore = null;

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function codeLabel(cp) {
    return 'U+' + cp.toString(16).toUpperCase().padStart(4, '0');
  }

  function currentGlyph() {
    return Model.glyphFor(state.font, state.picked);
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

  // ---- status line ----

  function toolHint() {
    if (state.tool === 'pen') {
      return state.active == null
        ? 'Pen: click to add a point. Drag to pull a curve handle. Click the first point to close.'
        : 'Pen: click to add a point. Click the first point to close · Enter closes · Esc drops this shape.';
    }
    if (state.tool === 'shape') {
      return state.shape === 'ellipse'
        ? 'Shape: drag on the canvas to draw an ellipse.'
        : 'Shape: drag on the canvas to draw a rectangle.';
    }
    if (state.tool === 'erase') {
      return 'Erase: click a point to remove it, or click inside a shape to remove the whole shape.';
    }
    return 'Select: click a point and drag to move it. Delete removes the picked point.';
  }

  function setStatus(text) {
    $('status-left').textContent = text;
  }

  function flash(text) {
    clearTimeout(statusTimer);
    setStatus(text);
    statusTimer = setTimeout(function () {
      statusTimer = 0;
      setStatus(toolHint());
    }, 3500);
  }

  // ---- history ----

  function remember(before) {
    past.push(before);
    if (past.length > MAX_HISTORY) past.shift();
    future = [];
    updateHistoryButtons();
  }

  function mutate(fn) {
    const before = Model.serializeFont(state.font);
    fn();
    if (Model.serializeFont(state.font) !== before) remember(before);
  }

  function updateHistoryButtons() {
    $('undo-btn').disabled = past.length === 0;
    $('redo-btn').disabled = future.length === 0;
  }

  function clearEditState() {
    state.selected = null;
    state.active = null;
    gesture = null;
    hover = null;
  }

  function ensurePicked() {
    if (Model.glyphFor(state.font, state.picked)) return;
    const list = Model.glyphList(state.font).filter(function (g) { return g.cp !== null; });
    state.picked = list.length ? list[0].cp : 65;
  }

  function afterChange() {
    refresh();
    scheduleSave();
    updateHistoryButtons();
  }

  function undo() {
    if (!past.length) return;
    const before = Model.serializeFont(state.font);
    const font = Model.parseFont(past.pop());
    if (!font) { updateHistoryButtons(); return; }
    future.push(before);
    state.font = font;
    clearEditState();
    ensurePicked();
    afterChange();
    flash('Undone.');
  }

  function redo() {
    if (!future.length) return;
    const before = Model.serializeFont(state.font);
    const font = Model.parseFont(future.pop());
    if (!font) { updateHistoryButtons(); return; }
    past.push(before);
    state.font = font;
    clearEditState();
    ensurePicked();
    afterChange();
    flash('Redone.');
  }

  // ---- autosave and project files ----

  function saveNow() {
    clearTimeout(saveTimer);
    saveTimer = 0;
    try {
      localStorage.setItem(PROJECT_KEY, Model.serializeFont(state.font));
      localStorage.setItem(UI_KEY, JSON.stringify({ picked: state.picked, tool: state.tool, shape: state.shape }));
    } catch (err) {
      /* storage is off: the app still works in memory */
    }
  }

  function scheduleSave() {
    if (saveTimer) return;
    saveTimer = setTimeout(saveNow, 250);
  }

  function loadSaved() {
    try {
      const ui = JSON.parse(localStorage.getItem(UI_KEY) || 'null');
      if (ui && typeof ui === 'object') {
        if (Number.isInteger(ui.picked) && ui.picked >= 0) state.picked = ui.picked;
        if (TOOLS.indexOf(ui.tool) >= 0) state.tool = ui.tool;
        if (SHAPES.indexOf(ui.shape) >= 0) state.shape = ui.shape;
      }
      const text = localStorage.getItem(PROJECT_KEY);
      if (text) {
        const font = Model.parseFont(text);
        if (font) state.font = font;
      }
    } catch (err) {
      /* keep the fresh font */
    }
    ensurePicked();
  }

  function fileNameFor(font) {
    const clean = function (s) {
      return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
    };
    const base = clean(font.family) || 'font';
    const style = clean(font.style);
    return base + (style && style !== 'regular' ? '-' + style : '') + '.fontcraft.json';
  }

  function saveFile() {
    saveNow();
    const name = fileNameFor(state.font);
    const blob = new Blob([Model.serializeFont(state.font)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    flash('Saved ' + name + '.');
  }

  function newFont() {
    if (!window.confirm('Start a new blank font? This replaces the project kept in this browser.')) return;
    state.font = Model.createFont({ family: 'Untitled font' });
    state.picked = 65;
    past = [];
    future = [];
    clearEditState();
    afterChange();
    saveNow();
    flash('Started a new blank font.');
  }

  async function openFileFrom(input) {
    const file = input.files && input.files[0];
    input.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const font = Model.parseFont(text);
      if (!font) { flash('That file is not a FontCraft project.'); return; }
      state.font = font;
      past = [];
      future = [];
      clearEditState();
      ensurePicked();
      afterChange();
      saveNow();
      flash('Opened ' + file.name + '.');
    } catch (err) {
      flash('Could not read that file.');
    }
  }

  // ---- left panel: character grid ----

  function gridGroups() {
    const groups = Model.CHAR_GROUPS.map(function (g) { return { label: g.label, chars: g.chars }; });
    const known = new Set();
    for (const group of Model.CHAR_GROUPS) {
      for (const ch of group.chars) known.add(ch.codePointAt(0));
    }
    let extra = '';
    for (const glyph of Model.glyphList(state.font)) {
      if (glyph.cp === null || known.has(glyph.cp)) continue;
      try { extra += String.fromCodePoint(glyph.cp); } catch (err) { /* skip bad codepoint */ }
    }
    if (extra) groups.push({ label: 'More in this font', chars: extra });
    return groups;
  }

  function pickCharacter(cp) {
    if (state.picked === cp) return;
    leavePen();
    state.selected = null;
    state.picked = cp;
    refresh();
    scheduleSave();
  }

  function renderGrid() {
    const host = $('glyph-grid');
    host.textContent = '';
    for (const group of gridGroups()) {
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
        if (!glyph) btn.classList.add('missing');
        if (glyph && glyph.contours.length) btn.classList.add('has-outline');
        btn.dataset.cp = String(cp);
        btn.title = (glyph ? glyph.name : 'no glyph') + ' · ' + codeLabel(cp) +
          (glyph && glyph.contours.length ? ' · has an outline' : '');
        btn.setAttribute('aria-pressed', cp === state.picked ? 'true' : 'false');
        if (cp === state.picked) btn.classList.add('picked');
        btn.textContent = ch === ' ' ? '␣' : ch;
        btn.addEventListener('click', function () { pickCharacter(cp); });
        grid.appendChild(btn);
      }
      wrap.appendChild(grid);
      host.appendChild(wrap);
    }
  }

  // ---- geometry helpers ----

  function mapUnit(x, y) {
    return { x: view.originX + x * view.scale, y: view.baselineY - y * view.scale };
  }

  function eventPoint(e) {
    const canvas = $('glyph-canvas');
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const ux = (px - view.originX) / view.scale;
    const uy = (view.baselineY - py) / view.scale;
    const lo = -Model.LIMITS.coordinate;
    const hi = Model.LIMITS.coordinate;
    return {
      x: clamp(Math.round(ux), lo, hi),
      y: clamp(Math.round(uy), lo, hi),
      px: px,
      py: py
    };
  }

  function hitNode(px, py) {
    const glyph = currentGlyph();
    if (!glyph) return null;
    let best = null;
    let bestD = NODE_HIT_PX;
    for (let c = glyph.contours.length - 1; c >= 0; c--) {
      const nodes = glyph.contours[c];
      for (let i = nodes.length - 1; i >= 0; i--) {
        const p = mapUnit(nodes[i].x, nodes[i].y);
        const d = Math.hypot(px - p.x, py - p.y);
        if (d <= bestD) {
          bestD = d;
          best = { contour: c, node: i };
        }
      }
    }
    return best;
  }

  function pointInPolygon(x, y, nodes) {
    let inside = false;
    for (let i = 0, j = nodes.length - 1; i < nodes.length; j = i++) {
      const xi = nodes[i].x;
      const yi = nodes[i].y;
      const xj = nodes[j].x;
      const yj = nodes[j].y;
      if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside;
    }
    return inside;
  }

  function hitContour(px, py) {
    const glyph = currentGlyph();
    if (!glyph) return -1;
    const ux = (px - view.originX) / view.scale;
    const uy = (view.baselineY - py) / view.scale;
    for (let c = glyph.contours.length - 1; c >= 0; c--) {
      const nodes = glyph.contours[c];
      if (nodes.length < 3) continue;
      if (pointInPolygon(ux, uy, nodes)) return c;
    }
    return -1;
  }

  // ---- centre desk: canvas ----

  function traceContour(ctx, nodes, map) {
    const n = nodes.length;
    if (!n) return;
    const pts = nodes.map(function (nd) { return map(nd.x, nd.y); });
    let startIdx = -1;
    for (let i = 0; i < n; i++) {
      if (nodes[i].on) { startIdx = i; break; }
    }
    let start;
    if (startIdx >= 0) {
      start = pts[startIdx];
    } else {
      start = { x: (pts[n - 1].x + pts[0].x) / 2, y: (pts[n - 1].y + pts[0].y) / 2 };
      startIdx = 0;
    }
    ctx.moveTo(start.x, start.y);
    let ctrl = null;
    for (let k = 1; k <= n; k++) {
      const i = (startIdx + k) % n;
      const p = pts[i];
      if (nodes[i].on) {
        if (ctrl) {
          ctx.quadraticCurveTo(ctrl.x, ctrl.y, p.x, p.y);
          ctrl = null;
        } else {
          ctx.lineTo(p.x, p.y);
        }
      } else {
        if (ctrl) {
          const mx = (ctrl.x + p.x) / 2;
          const my = (ctrl.y + p.y) / 2;
          ctx.quadraticCurveTo(ctrl.x, ctrl.y, mx, my);
        }
        ctrl = p;
      }
    }
    if (ctrl) ctx.quadraticCurveTo(ctrl.x, ctrl.y, start.x, start.y);
    ctx.closePath();
  }

  function requestDraw() {
    if (drawQueued) return;
    drawQueued = true;
    requestAnimationFrame(function () {
      drawQueued = false;
      drawGlyphCanvas();
    });
  }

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
    const glyph = currentGlyph();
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
    view.scale = scale;
    view.originX = originX;
    view.baselineY = baselineY;
    const X = function (u) { return originX + u * scale; };
    const Y = function (v) { return baselineY - v * scale; };
    const map = function (u, v) { return { x: X(u), y: Y(v) }; };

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

    // The picked character, faint, while the glyph has no outline yet.
    if (glyph && !glyph.contours.length) {
      ctx.setLineDash([]);
      ctx.save();
      ctx.globalAlpha = 0.1;
      ctx.fillStyle = col.fg;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const boxMidX = X(Math.max(200, glyph.advance / 2));
      const boxMidY = Y(font.capHeight / 2);
      ctx.font = '600 ' + Math.round(boxH * 0.42) + 'px Georgia, "Times New Roman", serif';
      ctx.fillText(ch, boxMidX, boxMidY);
      ctx.restore();
    }

    // The outlines of the glyph.
    if (glyph && glyph.contours.length) {
      ctx.save();
      ctx.beginPath();
      for (const nodes of glyph.contours) traceContour(ctx, nodes, map);
      ctx.fillStyle = col.fg;
      ctx.fill('nonzero');
      ctx.strokeStyle = col.fg;
      ctx.lineWidth = 1.25;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // Shape preview while dragging.
    if (gesture && gesture.kind === 'shape') {
      const px = X(Math.min(gesture.x0, gesture.x1));
      const py = Y(Math.max(gesture.y0, gesture.y1));
      const w = Math.abs(X(gesture.x1) - X(gesture.x0));
      const h = Math.abs(Y(gesture.y1) - Y(gesture.y0));
      ctx.save();
      ctx.beginPath();
      if (state.shape === 'ellipse') ctx.ellipse(px + w / 2, py + h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
      else ctx.rect(px, py, w, h);
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = col.accent;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.restore();
    }

    // Pen previews: the closing hint, the next segment and a pulled handle.
    ctx.setLineDash([]);
    if (state.tool === 'pen' && state.active != null && glyph) {
      const contour = glyph.contours[state.active];
      if (contour && contour.length) {
        const first = contour[0];
        const last = contour[contour.length - 1];
        const fp = map(first.x, first.y);
        const lp = map(last.x, last.y);
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = col.accent;
        ctx.lineWidth = 1.25;
        if (contour.length >= 2) {
          ctx.beginPath();
          ctx.moveTo(lp.x, lp.y);
          ctx.lineTo(fp.x, fp.y);
          ctx.stroke();
        }
        if (hover) {
          const hp = map(hover.x, hover.y);
          ctx.beginPath();
          ctx.moveTo(lp.x, lp.y);
          ctx.lineTo(hp.x, hp.y);
          ctx.stroke();
        }
        if (contour.length >= 2) {
          ctx.beginPath();
          ctx.setLineDash([]);
          ctx.strokeStyle = col.accent;
          ctx.lineWidth = 1.5;
          ctx.arc(fp.x, fp.y, 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.restore();
      }
    }
    if (gesture && gesture.kind === 'pen' && gesture.ctrl && glyph) {
      const contour = glyph.contours[gesture.contour];
      const node = contour && contour[gesture.node];
      if (node) {
        const np = map(node.x, node.y);
        const cp = map(gesture.ctrl.x, gesture.ctrl.y);
        ctx.save();
        ctx.setLineDash([3, 3]);
        ctx.strokeStyle = col.accent;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(np.x, np.y);
        ctx.lineTo(cp.x, cp.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.arc(cp.x, cp.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = col.paper;
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    // Points of every outline.
    if (glyph) {
      for (let c = 0; c < glyph.contours.length; c++) {
        const nodes = glyph.contours[c];
        for (let i = 0; i < nodes.length; i++) {
          const node = nodes[i];
          const p = map(node.x, node.y);
          const picked = state.selected && state.selected.contour === c && state.selected.node === i;
          ctx.save();
          ctx.lineWidth = 1.5;
          if (node.on) {
            const s = picked ? 8 : 6;
            ctx.fillStyle = picked ? col.accent : col.paper;
            ctx.strokeStyle = picked ? col.accent : col.accent;
            ctx.fillRect(p.x - s / 2, p.y - s / 2, s, s);
            ctx.strokeRect(p.x - s / 2, p.y - s / 2, s, s);
          } else {
            ctx.beginPath();
            ctx.arc(p.x, p.y, picked ? 4.5 : 3.5, 0, Math.PI * 2);
            ctx.fillStyle = picked ? col.accent : col.paper;
            ctx.strokeStyle = picked ? col.accent : col.muted;
            ctx.fill();
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // Hint line.
    let hint = '';
    if (!glyph) hint = 'This character is not in the font yet. Use + Character to add it.';
    else if (state.tool === 'pen') {
      hint = state.active == null
        ? 'Pen: click to add a point. Drag to pull a curve handle. Click the first point to close.'
        : 'Click the first point to close · Enter closes · Esc drops this shape.';
    }
    if (hint) {
      ctx.fillStyle = col.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.font = '12px system-ui, -apple-system, "Segoe UI", sans-serif';
      ctx.fillText(hint, left + 12, Y(font.descender - 100) - 18);
    }

    ctx.restore();
  }

  // ---- tools ----

  function leavePen() {
    if (state.tool !== 'pen' || state.active == null) return;
    const glyph = currentGlyph();
    if (glyph && glyph.contours[state.active] && glyph.contours[state.active].length < 2) {
      mutate(function () { glyph.contours.splice(state.active, 1); });
    }
    state.active = null;
    state.selected = null;
    hover = null;
  }

  function setTool(name) {
    if (TOOLS.indexOf(name) < 0 || state.tool === name) return;
    leavePen();
    state.tool = name;
    state.selected = null;
    hover = null;
    gesture = null;
    updateRibbon();
    drawGlyphCanvas();
    scheduleSave();
  }

  function setShape(name) {
    if (SHAPES.indexOf(name) < 0) return;
    state.shape = name;
    updateRibbon();
    drawGlyphCanvas();
    scheduleSave();
  }

  function capturePointer(canvas, e) {
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* no capture */ }
  }

  function onPointerDown(e) {
    if (e.button !== 0) return;
    const glyph = currentGlyph();
    if (!glyph) return;
    const canvas = $('glyph-canvas');
    const pt = eventPoint(e);

    if (state.tool === 'select') {
      const hit = hitNode(pt.px, pt.py);
      if (hit) {
        state.selected = hit;
        gesture = { kind: 'node', contour: hit.contour, node: hit.node, before: Model.serializeFont(state.font) };
        capturePointer(canvas, e);
      } else {
        state.selected = null;
      }
      drawGlyphCanvas();
      return;
    }

    if (state.tool === 'pen') {
      if (state.active != null) {
        const contour = glyph.contours[state.active];
        if (!contour) {
          state.active = null;
        } else if (contour.length >= 2) {
          const fp = mapUnit(contour[0].x, contour[0].y);
          if (Math.hypot(pt.px - fp.x, pt.py - fp.y) <= CLOSE_HIT_PX) {
            state.active = null;
            state.selected = null;
            hover = null;
            refresh();
            scheduleSave();
            return;
          }
        }
      }
      const before = Model.serializeFont(state.font);
      if (state.active == null) {
        if (glyph.contours.length >= Model.LIMITS.contours) {
          flash('This glyph already has the most shapes it can hold.');
          return;
        }
        glyph.contours.push([]);
        state.active = glyph.contours.length - 1;
      }
      const contour = glyph.contours[state.active];
      if (contour.length >= Model.LIMITS.nodesPerContour) {
        flash('This shape already has the most points it can hold.');
        return;
      }
      contour.push({ x: pt.x, y: pt.y, on: true });
      state.selected = { contour: state.active, node: contour.length - 1 };
      gesture = {
        kind: 'pen',
        contour: state.active,
        node: contour.length - 1,
        startPx: pt.px,
        startPy: pt.py,
        moved: false,
        ctrl: null,
        before: before
      };
      capturePointer(canvas, e);
      updateStatusNow();
      drawGlyphCanvas();
      return;
    }

    if (state.tool === 'shape') {
      gesture = {
        kind: 'shape',
        x0: pt.x,
        y0: pt.y,
        x1: pt.x,
        y1: pt.y,
        before: Model.serializeFont(state.font)
      };
      capturePointer(canvas, e);
      drawGlyphCanvas();
      return;
    }

    if (state.tool === 'erase') {
      const hit = hitNode(pt.px, pt.py);
      if (hit) {
        mutate(function () {
          const contour = glyph.contours[hit.contour];
          contour.splice(hit.node, 1);
          if (!contour.length) glyph.contours.splice(hit.contour, 1);
        });
        state.active = null;
        state.selected = null;
        afterChange();
        return;
      }
      const index = hitContour(pt.px, pt.py);
      if (index >= 0) {
        mutate(function () { glyph.contours.splice(index, 1); });
        state.active = null;
        state.selected = null;
        afterChange();
      }
    }
  }

  function onPointerMove(e) {
    const glyph = currentGlyph();
    if (!glyph) return;
    const pt = eventPoint(e);
    if (gesture) {
      if (gesture.kind === 'node') {
        const contour = glyph.contours[gesture.contour];
        const node = contour && contour[gesture.node];
        if (node) {
          node.x = clamp(pt.x, -Model.LIMITS.coordinate, Model.LIMITS.coordinate);
          node.y = clamp(pt.y, -Model.LIMITS.coordinate, Model.LIMITS.coordinate);
        }
        requestDraw();
      } else if (gesture.kind === 'pen') {
        if (!gesture.moved && Math.hypot(pt.px - gesture.startPx, pt.py - gesture.startPy) > 6) {
          gesture.moved = true;
        }
        if (gesture.moved) gesture.ctrl = { x: pt.x, y: pt.y };
        requestDraw();
      } else if (gesture.kind === 'shape') {
        gesture.x1 = pt.x;
        gesture.y1 = pt.y;
        requestDraw();
      }
      return;
    }
    if (state.tool === 'pen' && state.active != null) {
      hover = { x: pt.x, y: pt.y };
      requestDraw();
    } else if (hover) {
      hover = null;
      requestDraw();
    }
  }

  function commitGesture(before) {
    if (Model.serializeFont(state.font) !== before) remember(before);
    afterChange();
  }

  function onPointerUp(e) {
    if (!gesture) return;
    const g = gesture;
    gesture = null;
    const canvas = $('glyph-canvas');
    try { canvas.releasePointerCapture(e.pointerId); } catch (err) { /* no capture */ }
    const glyph = currentGlyph();
    if (!glyph) { drawGlyphCanvas(); return; }

    if (g.kind === 'node') {
      commitGesture(g.before);
      return;
    }

    if (g.kind === 'pen') {
      if (g.moved && g.ctrl) {
        const contour = glyph.contours[g.contour];
        if (contour && contour.length < Model.LIMITS.nodesPerContour) {
          contour.splice(g.node + 1, 0, { x: g.ctrl.x, y: g.ctrl.y, on: false });
          state.selected = { contour: g.contour, node: g.node };
        }
      }
      hover = null;
      commitGesture(g.before);
      return;
    }

    if (g.kind === 'shape') {
      const w = Math.abs(g.x1 - g.x0);
      const h = Math.abs(g.y1 - g.y0);
      if (w >= MIN_SHAPE_UNITS && h >= MIN_SHAPE_UNITS && glyph.contours.length < Model.LIMITS.contours) {
        const contour = state.shape === 'ellipse'
          ? Model.ellipseContour((g.x0 + g.x1) / 2, (g.y0 + g.y1) / 2, w / 2, h / 2)
          : Model.rectangleContour(g.x0, g.y0, g.x1, g.y1);
        glyph.contours.push(contour);
        state.selected = null;
        commitGesture(g.before);
      } else {
        drawGlyphCanvas();
      }
    }
  }

  function closeActiveContour() {
    if (state.tool !== 'pen' || state.active == null) return;
    const glyph = currentGlyph();
    const contour = glyph && glyph.contours[state.active];
    if (!contour || contour.length < 2) {
      flash('Add at least two points before you close the shape.');
      return;
    }
    state.active = null;
    state.selected = null;
    hover = null;
    refresh();
    scheduleSave();
  }

  function cancelActiveContour() {
    if (state.active == null) return;
    const glyph = currentGlyph();
    if (glyph) {
      mutate(function () { glyph.contours.splice(state.active, 1); });
    }
    state.active = null;
    state.selected = null;
    hover = null;
    afterChange();
  }

  function deleteSelectedNode() {
    if (!state.selected) return;
    const glyph = currentGlyph();
    if (!glyph) return;
    const sel = state.selected;
    mutate(function () {
      const contour = glyph.contours[sel.contour];
      if (!contour) return;
      contour.splice(sel.node, 1);
      if (!contour.length) glyph.contours.splice(sel.contour, 1);
    });
    state.selected = null;
    if (state.active != null && !glyph.contours[state.active]) state.active = null;
    afterChange();
  }

  function addCharacter() {
    const answer = window.prompt('Add a character (type one character):');
    if (!answer) return;
    const chars = Array.from(answer.trim());
    if (!chars.length) return;
    const cp = chars[0].codePointAt(0);
    const existing = Model.glyphFor(state.font, cp);
    if (existing) {
      pickCharacter(cp);
      flash('That character is already in the font.');
      return;
    }
    let added = null;
    mutate(function () { added = Model.addGlyph(state.font, cp); });
    if (!added) {
      flash('That character could not be added.');
      return;
    }
    leavePen();
    state.picked = cp;
    state.selected = null;
    afterChange();
    flash('Added ' + chars[0] + ' (' + codeLabel(cp) + ').');
  }

  // ---- right panel: inspector ----

  function updateGlyphRows() {
    const glyph = currentGlyph();
    let shapes = '—';
    let bearings = '—';
    if (glyph) {
      const points = glyph.contours.reduce(function (n, c) { return n + c.length; }, 0);
      shapes = glyph.contours.length + (glyph.contours.length === 1 ? ' shape' : ' shapes') +
        ' · ' + points + (points === 1 ? ' point' : ' points');
      const b = Model.glyphBounds(glyph);
      if (b) bearings = 'Left ' + b.xMin + ' · Right ' + (glyph.advance - b.xMax);
    }
    $('insp-shapes').textContent = shapes;
    $('insp-bearings').textContent = bearings;
    updateCap();
  }

  function updateInspector() {
    const font = state.font;
    const glyph = currentGlyph();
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
    updateGlyphRows();
  }

  function updateCap() {
    const glyph = currentGlyph();
    const ch = String.fromCodePoint(state.picked);
    const parts = [];
    parts.push(ch === ' ' ? 'Space' : 'Character ' + ch);
    parts.push(codeLabel(state.picked));
    if (glyph) {
      parts.push(glyph.name);
      parts.push('advance ' + glyph.advance);
    } else {
      parts.push('not in the font');
    }
    $('cap').textContent = parts.join(' · ');
  }

  function updateRibbon() {
    document.querySelectorAll('[data-tool]').forEach(function (btn) {
      const on = btn.dataset.tool === state.tool;
      btn.classList.toggle('active', on);
      btn.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    $('shape-kind').value = state.shape;
    $('glyph-canvas').style.cursor = state.tool === 'select' ? 'default' : state.tool === 'erase' ? 'cell' : 'crosshair';
    if (!statusTimer) setStatus(toolHint());
  }

  function updateStatusNow() {
    if (!statusTimer) setStatus(toolHint());
    else { clearTimeout(statusTimer); statusTimer = 0; setStatus(toolHint()); }
  }

  function refresh() {
    renderGrid();
    updateInspector();
    updateRibbon();
    drawGlyphCanvas();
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

  $('undo-btn').addEventListener('click', undo);
  $('redo-btn').addEventListener('click', redo);
  $('save-btn').addEventListener('click', saveFile);
  $('open-btn').addEventListener('click', function () { $('open-file').click(); });
  $('open-file').addEventListener('change', function () { openFileFrom($('open-file')); });
  $('new-btn').addEventListener('click', newFont);
  $('add-char-btn').addEventListener('click', addCharacter);

  document.querySelectorAll('[data-tool]').forEach(function (btn) {
    btn.addEventListener('click', function () { setTool(btn.dataset.tool); });
  });
  $('shape-kind').addEventListener('change', function () { setShape($('shape-kind').value); });

  const canvas = $('glyph-canvas');
  canvas.addEventListener('pointerdown', onPointerDown);
  canvas.addEventListener('pointermove', onPointerMove);
  canvas.addEventListener('pointerup', onPointerUp);
  canvas.addEventListener('pointercancel', onPointerUp);
  canvas.addEventListener('pointerleave', function () {
    if (state.tool === 'pen' && hover && !gesture) {
      hover = null;
      requestDraw();
    }
  });

  $('insp-advance').addEventListener('focus', function () { editBefore = Model.serializeFont(state.font); });
  $('insp-advance').addEventListener('input', function () {
    const raw = $('insp-advance').value.trim();
    if (raw === '') return;
    const value = Number(raw);
    if (!Number.isFinite(value)) return;
    if (Model.setAdvance(state.font, state.picked, value) === null) return;
    drawGlyphCanvas();
    updateGlyphRows();
  });
  $('insp-advance').addEventListener('change', function () {
    const before = editBefore;
    editBefore = null;
    const raw = $('insp-advance').value.trim();
    if (raw !== '') {
      const value = Number(raw);
      if (Number.isFinite(value)) Model.setAdvance(state.font, state.picked, value);
    }
    if (before && Model.serializeFont(state.font) !== before) remember(before);
    afterChange();
  });

  $('insp-family').addEventListener('focus', function () { editBefore = Model.serializeFont(state.font); });
  $('insp-family').addEventListener('change', function () {
    const before = editBefore;
    editBefore = null;
    const draft = Object.assign({}, state.font, { family: $('insp-family').value });
    const clean = Model.cleanFont(draft);
    if (clean && clean.family) state.font.family = clean.family;
    if (before && Model.serializeFont(state.font) !== before) remember(before);
    afterChange();
  });

  window.addEventListener('keydown', function (e) {
    const tag = ((e.target && e.target.tagName) || '').toLowerCase();
    const typing = tag === 'input' || tag === 'textarea' || tag === 'select';
    const mod = e.ctrlKey || e.metaKey;
    const key = (e.key || '').toLowerCase();
    if (mod && key === 'z' && !typing) {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (mod && key === 'y' && !typing) {
      e.preventDefault();
      redo();
      return;
    }
    if (mod && key === 's') {
      e.preventDefault();
      saveFile();
      return;
    }
    if (typing || mod || e.altKey) return;
    if (key === 'v') setTool('select');
    else if (key === 'p') setTool('pen');
    else if (key === 'u') setTool('shape');
    else if (key === 'e') setTool('erase');
    else if (key === 'enter') closeActiveContour();
    else if (key === 'escape') {
      if (state.active != null) cancelActiveContour();
      else if (state.selected) { state.selected = null; drawGlyphCanvas(); }
    } else if (key === 'delete' || key === 'backspace') {
      e.preventDefault();
      deleteSelectedNode();
    }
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

  window.addEventListener('beforeunload', saveNow);
  document.addEventListener('visibilitychange', function () {
    if (document.visibilityState === 'hidden') saveNow();
  });

  // ---- start ----

  loadSaved();
  refresh();
  updateHistoryButtons();
  loadBuild();
})();
