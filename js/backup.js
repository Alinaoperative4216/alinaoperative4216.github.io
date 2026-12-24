/* FontCraft — project backups (js/backup.js).
 * Build 15, from FontWizard (github.com/karnyadavdev/FontWizard, MIT): it
 * backs up the original before a change and restores it later. Fresh
 * JavaScript; no code is copied.
 * UMD: window.FontCraftBackup in the browser, require() in Node.
 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.FontCraftBackup = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const KEY = 'fontcraft.backups.v1'; // localStorage key of the backup list
  const MAX = 3; // the newest backups kept; a new one drops the oldest

  function textOf(value) {
    return typeof value === 'string' ? value : '';
  }

  function countOf(value) {
    const n = Number(value);
    return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  }

  /* One backup: { id, at, family, style, glyphs, chars, size, text }.
   * `at` is an ISO date-time, `text` the project JSON and `size` its length
   * in characters. A backup without an id, a date or a text is not valid. */
  function cleanEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const id = textOf(raw.id).trim();
    const at = textOf(raw.at).trim();
    const text = textOf(raw.text);
    if (!id || !at || !text) return null;
    return {
      id: id.slice(0, 64),
      at: at.slice(0, 40),
      family: textOf(raw.family).slice(0, 64),
      style: textOf(raw.style).slice(0, 32),
      glyphs: countOf(raw.glyphs),
      chars: countOf(raw.chars),
      size: countOf(raw.size),
      text: text
    };
  }

  /* A saved list (text or array) to a clean list: bad entries and repeated
   * ids dropped, newest first as stored, at most MAX entries. */
  function clean(raw) {
    let list = raw;
    if (typeof raw === 'string') {
      try { list = JSON.parse(raw); } catch (err) { return []; }
    }
    if (!Array.isArray(list)) return [];
    const seen = new Set();
    const out = [];
    for (let i = 0; i < list.length; i++) {
      const entry = cleanEntry(list[i]);
      if (!entry || seen.has(entry.id)) continue;
      seen.add(entry.id);
      out.push(entry);
      if (out.length >= MAX) break;
    }
    return out;
  }

  /* Make a backup entry from the project JSON text and its facts:
   * info = { family, style, glyphs, chars }. Null when id or at is empty. */
  function create(text, info, at, id) {
    const font = info || {};
    return cleanEntry({
      id: id,
      at: at,
      text: text,
      family: font.family,
      style: font.style,
      glyphs: font.glyphs,
      chars: font.chars,
      size: typeof text === 'string' ? text.length : 0
    });
  }

  /* Add a backup at the top of the list; over MAX the oldest drops. */
  function add(list, entry) {
    return clean([entry].concat(clean(list)));
  }

  /* Remove the backup with this id. */
  function remove(list, id) {
    return clean(list).filter(function (entry) { return entry.id !== id; });
  }

  /* "Family · Style" for the list; Regular is kept here so two backups of
   * one family with different styles are easy to tell apart. */
  function label(entry) {
    const family = entry && entry.family ? entry.family : 'Untitled font';
    const style = entry && entry.style ? entry.style : 'Regular';
    return family + ' \u00b7 ' + style;
  }

  return { KEY: KEY, MAX: MAX, clean: clean, create: create, add: add, remove: remove, label: label };
});
