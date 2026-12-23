/* FontCraft — "Send to Craft Fonts" package text (js/send.js).
 *
 * The page cannot write into the Craft Fonts folder on the computer and
 * cannot push to GitHub, so FontCraft gives two routes (Build 7):
 *
 *   1. The Craft Fonts store on this computer (the folder the Craft apps
 *      read, as ArtCraft's FontCraft app knows it): copy the store path, then
 *      put the font files in that folder.
 *   2. A small package (ZIP, built with js/zip.js) to upload to
 *      xoxide101/craft-fonts: the TTF, the WOFF2, fonts.css (a @font-face
 *      rule) and README.txt (what the files are and where they go).
 *
 * STORES: { mac, win, linux } — the store folder as text:
 *   mac    ~/Library/Application Support/Craft Fonts
 *   win    %LOCALAPPDATA%\Craft Fonts
 *   linux  $XDG_DATA_HOME/craft-fonts   (default ~/.local/share/craft-fonts)
 *
 * platformFrom(text) -> 'mac' | 'win' | 'linux' from a platform or user
 *   agent string (anything that is not Mac or Windows is 'linux').
 * storePath(platform) -> the store folder for that platform.
 * storeNote(platform) -> one short line about the folder (for the dialog).
 * packageBase(font) -> the file name stem: family and style in lower case
 *   with hyphens (the same rule as the export file names in js/app.js):
 *   'Untitled font' Regular -> 'untitled-font'.
 * cssFor(font, options) -> fonts.css text. options: { ttf?, woff2? } booleans
 *   (both true by default); the file names follow packageBase(font).
 * readmeFor(font, info) -> README.txt text. info: { version?, build?, date?,
 *   ttf?, woff2?, glyphs?, pairs?, check? } (all optional; the sizes come
 *   from ttf and woff2 byte lengths when given as numbers).
 * filesFor(font, bytes, info) -> [{ name, data }] for FontCraftZip.buildZip:
 *   every file sits in a folder named packageBase(font). bytes: { ttf,
 *   woff2 } (woff2 may be null when the browser has no Brotli encoder).
 *
 * Browser: window.FontCraftSend. Node: require('./js/send.js').
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftSend = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const STORES = {
    mac: '~/Library/Application Support/Craft Fonts',
    win: '%LOCALAPPDATA%\\Craft Fonts',
    linux: '$XDG_DATA_HOME/craft-fonts'
  };

  const STORE_NOTES = {
    mac: 'The Craft Fonts folder in your home Library (Application Support). Finder: press Cmd+Shift+G in Go to Folder and paste the path.',
    win: 'The Craft Fonts folder in your local app data. Explorer: paste the path in the address bar and press Enter.',
    linux: 'The craft-fonts folder under XDG_DATA_HOME (usually ~/.local/share/craft-fonts).'
  };

  function platformFrom(text) {
    const s = String(text || '').toLowerCase();
    if (/mac|darwin|iphone|ipad|macintosh/.test(s)) return 'mac';
    if (/win/.test(s)) return 'win';
    return 'linux';
  }

  function storePath(platform) {
    return STORES[platform] || STORES.linux;
  }

  function storeNote(platform) {
    return STORE_NOTES[platform] || STORE_NOTES.linux;
  }

  function slug(text) {
    return String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  }

  function packageBase(font) {
    const base = slug(font && font.family) || 'font';
    const style = slug(font && font.style);
    return base + (style && style !== 'regular' ? '-' + style : '');
  }

  function cssString(text) {
    return String(text === null || text === undefined ? '' : text).replace(/\\/g, '\\\\').replace(/"/g, '\\"');
  }

  function cssFor(font, options) {
    const opt = options || {};
    const wantTtf = opt.ttf !== false;
    const wantWoff2 = opt.woff2 !== false;
    const base = packageBase(font);
    const src = [];
    if (wantTtf) src.push('url("./' + base + '.ttf") format("truetype")');
    if (wantWoff2) src.push('url("./' + base + '.woff2") format("woff2")');
    if (!src.length) src.push('url("./' + base + '.ttf") format("truetype")');
    const family = cssString(font && font.family ? font.family : 'Untitled font');
    const style = cssString(font && font.style ? font.style : 'Regular');
    const weight = /\bbold\b/i.test(style) ? 700 : 400;
    const slant = /italic|oblique/i.test(style) ? 'italic' : 'normal';
    return '/* ' + family + ' ' + style + ' — @font-face rules written by FontCraft. */\n' +
      '@font-face {\n' +
      '  font-family: "' + family + '";\n' +
      '  font-style: ' + slant + ';\n' +
      '  font-weight: ' + weight + ';\n' +
      '  src: ' + src.join(',\n       ') + ';\n' +
      '}\n';
  }

  function bytesText(n) {
    return typeof n === 'number' && n >= 0 ? n.toLocaleString('en-US') + ' bytes' : '';
  }

  function readmeFor(font, info) {
    const i = info || {};
    const base = packageBase(font);
    const family = font && font.family ? font.family : 'Untitled font';
    const style = font && font.style ? font.style : 'Regular';
    const lines = [];
    lines.push(family + ' — ' + style);
    lines.push('FontCraft font package · FontCraft v' + (i.version || 1) + ' · Build ' + (i.build || 7) + (i.date ? ' · ' + i.date : ''));
    lines.push('');
    lines.push('Files');
    lines.push('  ' + base + '.ttf' + (bytesText(i.ttf) ? '      TrueType font (' + bytesText(i.ttf) + ')' : '      TrueType font'));
    if (i.woff2 !== null && i.woff2 !== undefined) {
      lines.push('  ' + base + '.woff2' + (bytesText(i.woff2) ? '    Web font, WOFF2 (' + bytesText(i.woff2) + ')' : '    Web font, WOFF2'));
    }
    lines.push('  fonts.css' + '             @font-face rule for web pages');
    lines.push('  README.txt            this file');
    lines.push('');
    if (i.glyphs !== undefined || i.pairs !== undefined || i.check) {
      lines.push('Font');
      if (i.glyphs !== undefined) lines.push('  Glyphs in the project: ' + i.glyphs);
      if (i.pairs !== undefined) lines.push('  Kerning pairs: ' + i.pairs);
      if (i.check) lines.push('  Browser check: ' + i.check);
      lines.push('');
    }
    lines.push('1. Use the font in the Craft apps on this computer');
    lines.push('   The Craft apps read the Craft Fonts store:');
    lines.push('     macOS    ' + STORES.mac);
    lines.push('     Windows  ' + STORES.win);
    lines.push('     Linux    ' + STORES.linux + '   (default ~/.local/share/craft-fonts)');
    lines.push('   Copy the .ttf (and the .woff2) into that folder.');
    lines.push('');
    lines.push('2. Add the font to the craft-fonts repository');
    lines.push('   Put this folder in https://github.com/xoxide101/craft-fonts with a');
    lines.push('   new pull request, and add the @font-face rule from fonts.css to the');
    lines.push('   catalog page.');
    lines.push('');
    lines.push('Made with FontCraft — https://xoxide101.github.io/fontcraft/');
    return lines.join('\n') + '\n';
  }

  function filesFor(font, bytes, info) {
    const b = bytes || {};
    const base = packageBase(font);
    const hasWoff2 = !!(b.woff2 && b.woff2.length);
    const text = Object.assign({
      ttf: b.ttf ? b.ttf.length : undefined,
      woff2: hasWoff2 ? b.woff2.length : null
    }, info || {});
    const files = [{ name: base + '/' + base + '.ttf', data: b.ttf }];
    if (hasWoff2) files.push({ name: base + '/' + base + '.woff2', data: b.woff2 });
    files.push({ name: base + '/fonts.css', data: cssFor(font, { ttf: true, woff2: hasWoff2 }) });
    files.push({ name: base + '/README.txt', data: readmeFor(font, text) });
    return files;
  }

  return {
    STORES: STORES,
    platformFrom: platformFrom,
    storePath: storePath,
    storeNote: storeNote,
    packageBase: packageBase,
    cssFor: cssFor,
    readmeFor: readmeFor,
    filesFor: filesFor
  };
});
