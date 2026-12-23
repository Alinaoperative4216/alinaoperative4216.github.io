/* FontCraft — appearance helpers (js/style.js).
 *
 * ZFontManager's theme editor (github.com/TheHolyOneZ/ZFontManager) lets a
 * theme be made your own: an accent colour and the font the interface is
 * set in. These helpers clean the saved values and pick readable colours.
 * The app sets the CSS variables.
 *
 * Browser: window.FontCraftStyle.  Node: require('./js/style.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftStyle = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  /* The accent presets of the Appearance dialog. */
  const ACCENTS = ['#c2185b', '#2563eb', '#15803d', '#b45309', '#7c3aed', '#0f766e'];

  /* The interface fonts: the default stack of the stylesheet, a serif and a
   * monospace stack (all fonts that every desktop system has). */
  const UI_FONTS = [
    { id: 'default', name: 'Default (system sans)', stack: '' },
    { id: 'serif', name: 'Serif', stack: 'Georgia, "Times New Roman", serif' },
    { id: 'mono', name: 'Monospace', stack: 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace' }
  ];

  const DARK_INK = '#161412';
  const LIGHT_INK = '#ffffff';

  /* '#rrggbb' in lower case, from '#abc', 'abc', '#AABBCC' and the like;
   * null for anything else. */
  function cleanHex(value) {
    if (typeof value !== 'string') return null;
    let v = value.trim().toLowerCase();
    if (v.indexOf('#') === 0) v = v.slice(1);
    if (/^[0-9a-f]{3}$/.test(v)) v = v[0] + v[0] + v[1] + v[1] + v[2] + v[2];
    if (!/^[0-9a-f]{6}$/.test(v)) return null;
    return '#' + v;
  }

  /* Relative luminance 0..1 of a colour (sRGB channels, linearised). */
  function luminance(hex) {
    const c = cleanHex(hex);
    if (!c) return 0;
    const ch = [1, 3, 5].map(function (i) {
      const v = parseInt(c.slice(i, i + 2), 16) / 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  }

  /* The ink colour that reads on an accent: dark on a light accent, white
   * on a dark one. */
  function contrastInk(hex) {
    return luminance(hex) > 0.45 ? DARK_INK : LIGHT_INK;
  }

  /* The soft accent for backgrounds: the colour with alpha 0x26 on a dark
   * theme and 0x1f on a light theme. */
  function soft(hex, dark) {
    const c = cleanHex(hex);
    return c ? c + (dark ? '26' : '1f') : null;
  }

  /* Sanitise a saved appearance object: { accent: null | '#rrggbb',
   * font: 'default' | 'serif' | 'mono' }. Anything else falls back. */
  function appearanceFrom(raw) {
    const o = raw && typeof raw === 'object' ? raw : {};
    const font = UI_FONTS.some(function (f) { return f.id === o.font; }) ? o.font : 'default';
    return { accent: cleanHex(o.accent), font: font };
  }

  /* The CSS font stack for an interface font id; '' means the default. */
  function fontStack(id) {
    for (let i = 0; i < UI_FONTS.length; i++) {
      if (UI_FONTS[i].id === id) return UI_FONTS[i].stack;
    }
    return '';
  }

  return {
    ACCENTS: ACCENTS,
    UI_FONTS: UI_FONTS,
    cleanHex: cleanHex,
    luminance: luminance,
    contrastInk: contrastInk,
    soft: soft,
    appearanceFrom: appearanceFrom,
    fontStack: fontStack
  };
});
