/* FontCraft — command palette (js/palette.js).
 *
 * ZFontManager's command palette (github.com/TheHolyOneZ/ZFontManager):
 * press Ctrl+K, type, and run any command. This file holds the rules only:
 * the entries come from the menu bar and the theme list, and the app draws
 * the dialog.
 *
 * Browser: window.FontCraftPalette.  Node: require('./js/palette.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftPalette = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* One entry per menu item that has a command, then one per colour theme.
   * menus: [{ label, items: [{ label, cmd, keys?, hint?, need? } | { sep: true }] }]
   * themes: [{ id, name, note? }]
   * Returns [{ cmd, label, menu, keys, hint, need }]. */
  function build(menus, themes) {
    const out = [];
    (menus || []).forEach(function (menu) {
      (menu.items || []).forEach(function (item) {
        if (!item || item.sep || !item.cmd) return;
        out.push({
          cmd: item.cmd,
          label: item.label,
          menu: menu.label,
          keys: item.keys || '',
          hint: item.hint || '',
          need: item.need || ''
        });
      });
    });
    (themes || []).forEach(function (t) {
      out.push({
        cmd: 'theme:' + t.id,
        label: 'Theme: ' + t.name,
        menu: 'Appearance',
        keys: '',
        hint: t.note || '',
        need: ''
      });
    });
    return out;
  }

  /* Score one lower-case word against one entry. 0 = no match.
   * 5: the label is the word; 4: the label starts with it; 3: a word in the
   * label starts with it; 2: the label contains it; 1: the menu name, the
   * hint or the shortcut contains it. */
  function scoreWord(item, word) {
    const label = String(item.label || '').toLowerCase();
    if (label === word) return 5;
    if (label.indexOf(word) === 0) return 4;
    const words = label.split(/[^a-z0-9]+/);
    for (let i = 0; i < words.length; i++) {
      if (words[i] && words[i].indexOf(word) === 0) return 3;
    }
    if (label.indexOf(word) >= 0) return 2;
    const rest = [item.menu, item.hint, item.keys].join(' ').toLowerCase();
    return rest.indexOf(word) >= 0 ? 1 : 0;
  }

  /* Filter and order the entries for a typed query. Every word of the query
   * must match. Higher scores come first; equal scores keep the menu order.
   * An empty query returns a copy of the whole list. */
  function filter(items, query) {
    const list = Array.isArray(items) ? items : [];
    const q = String(query == null ? '' : query).trim().toLowerCase();
    if (!q) return list.slice();
    const words = q.split(/\s+/);
    const scored = [];
    list.forEach(function (item, index) {
      let total = 0;
      for (let i = 0; i < words.length; i++) {
        const s = scoreWord(item, words[i]);
        if (!s) return;
        total += s;
      }
      scored.push({ item: item, score: total, index: index });
    });
    scored.sort(function (a, b) { return b.score - a.score || a.index - b.index; });
    return scored.map(function (s) { return s.item; });
  }

  /* The next selectable index, moving by delta (+1 or -1) and wrapping
   * around. Entries with disabled: true are skipped. active may be -1 (no
   * entry picked yet). Returns -1 when no entry can be picked. */
  function step(list, active, delta) {
    const n = Array.isArray(list) ? list.length : 0;
    if (!n) return -1;
    const d = delta < 0 ? -1 : 1;
    const start = active < 0 ? (d > 0 ? -1 : 0) : active;
    for (let k = 1; k <= n; k++) {
      const idx = (((start + d * k) % n) + n) % n;
      if (list[idx] && !list[idx].disabled) return idx;
    }
    return -1;
  }

  return { build: build, filter: filter, step: step };
});
