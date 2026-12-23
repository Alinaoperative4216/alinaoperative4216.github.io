const test = require('node:test');
const assert = require('node:assert/strict');
const Model = require('../js/model.js');
const Send = require('../js/send.js');

const enc = (s) => new TextEncoder().encode(s);

test('platformFrom reads Mac, Windows and treats the rest as Linux', () => {
  assert.equal(Send.platformFrom('MacIntel'), 'mac');
  assert.equal(Send.platformFrom('Darwin'), 'mac');
  assert.equal(Send.platformFrom('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15'), 'mac');
  assert.equal(Send.platformFrom('Win32'), 'win');
  assert.equal(Send.platformFrom('Windows'), 'win');
  assert.equal(Send.platformFrom('Mozilla/5.0 (Windows NT 10.0; Win64; x64)'), 'win');
  assert.equal(Send.platformFrom('Linux x86_64'), 'linux');
  assert.equal(Send.platformFrom('Mozilla/5.0 (X11; Linux x86_64)'), 'linux');
  assert.equal(Send.platformFrom(''), 'linux');
  assert.equal(Send.platformFrom(undefined), 'linux');
});

test('store paths and notes match the Craft Fonts store of the Craft apps', () => {
  assert.equal(Send.storePath('mac'), '~/Library/Application Support/Craft Fonts');
  assert.equal(Send.storePath('win'), '%LOCALAPPDATA%\\Craft Fonts');
  assert.equal(Send.storePath('linux'), '$XDG_DATA_HOME/craft-fonts');
  assert.equal(Send.storePath('beos'), '$XDG_DATA_HOME/craft-fonts');
  for (const p of ['mac', 'win', 'linux']) {
    assert.ok(typeof Send.storeNote(p) === 'string' && Send.storeNote(p).length > 20, p + ' note');
  }
  assert.match(Send.storeNote('mac'), /Craft Fonts/);
  assert.match(Send.storeNote('linux'), /craft-fonts/);
});

test('packageBase follows the export file name rule', () => {
  const font = (family, style) => ({ family: family, style: style || 'Regular' });
  assert.equal(Send.packageBase(font('Untitled font')), 'untitled-font');
  assert.equal(Send.packageBase(font('Untitled font', 'Bold')), 'untitled-font-bold');
  assert.equal(Send.packageBase(font('BIZ UDPGothic', 'Bold')), 'biz-udpgothic-bold');
  assert.equal(Send.packageBase(font('  My_Font!! 2026 ', 'Regular')), 'my-font-2026');
  assert.equal(Send.packageBase(font('', 'Regular')), 'font');
  assert.equal(Send.packageBase(null), 'font');
});

test('cssFor writes a @font-face rule with TTF and WOFF2 sources', () => {
  const font = Model.createFont({ family: 'Space Sample' });
  const css = Send.cssFor(font);
  assert.match(css, /@font-face \{/);
  assert.match(css, /font-family: "Space Sample";/);
  assert.match(css, /font-style: normal;/);
  assert.match(css, /font-weight: 400;/);
  assert.match(css, /url\("\.\/space-sample\.ttf"\) format\("truetype"\)/);
  assert.match(css, /url\("\.\/space-sample\.woff2"\) format\("woff2"\)/);
  assert.ok(css.indexOf('.ttf') < css.indexOf('.woff2'), 'TTF comes first');
  const bold = Send.cssFor({ family: 'Demo', style: 'Bold Italic' });
  assert.match(bold, /font-weight: 700;/);
  assert.match(bold, /font-style: italic;/);
  assert.match(bold, /url\("\.\/demo-bold-italic\.ttf"\)/);
  const noWoff2 = Send.cssFor(font, { woff2: false });
  assert.match(noWoff2, /space-sample\.ttf/);
  assert.ok(!/woff2/.test(noWoff2), 'no WOFF2 line without a WOFF2 file');
  const quoted = Send.cssFor({ family: 'A "B" \\ C', style: 'Regular' });
  assert.ok(quoted.includes('font-family: "A \\"B\\" \\\\ C";'), 'quotes and backslashes are escaped');
});

test('readmeFor names the files, the store paths and the craft-fonts repository', () => {
  const font = { family: 'Space Sample', style: 'Regular' };
  const text = Send.readmeFor(font, { version: 1, build: 7, date: '2026-12-23', ttf: 1572, woff2: 368, glyphs: 95, pairs: 2, check: 'pass' });
  assert.match(text, /^Space Sample — Regular/);
  assert.match(text, /FontCraft v1 · Build 7 · 2026-12-23/);
  assert.match(text, /space-sample\.ttf/);
  assert.match(text, /TrueType font \(1,572 bytes\)/);
  assert.match(text, /space-sample\.woff2/);
  assert.match(text, /Web font, WOFF2 \(368 bytes\)/);
  assert.match(text, /fonts\.css/);
  assert.match(text, /README\.txt/);
  assert.match(text, /Glyphs in the project: 95/);
  assert.match(text, /Kerning pairs: 2/);
  assert.match(text, /Browser check: pass/);
  assert.ok(text.includes('~/Library/Application Support/Craft Fonts'));
  assert.ok(text.includes('%LOCALAPPDATA%\\Craft Fonts'));
  assert.ok(text.includes('$XDG_DATA_HOME/craft-fonts'));
  assert.match(text, /xoxide101\/craft-fonts/);
  assert.match(text, /https:\/\/xoxide101\.github\.io\/fontcraft\//);
  const noWoff2 = Send.readmeFor(font, { woff2: null });
  assert.ok(!/space-sample\.woff2/.test(noWoff2), 'no WOFF2 file line when there is no WOFF2 file');
  assert.match(noWoff2, /FontCraft v1 · Build 7/);
});

test('filesFor puts the font files, fonts.css and README.txt in one folder', () => {
  const font = { family: 'Demo Font', style: 'Bold', unitsPerEm: 1000 };
  const ttf = new Uint8Array(1000);
  const woff2 = new Uint8Array(400);
  const files = Send.filesFor(font, { ttf: ttf, woff2: woff2 }, { glyphs: 12, pairs: 1, check: 'pass' });
  assert.deepEqual(files.map((f) => f.name), [
    'demo-font-bold/demo-font-bold.ttf',
    'demo-font-bold/demo-font-bold.woff2',
    'demo-font-bold/fonts.css',
    'demo-font-bold/README.txt'
  ]);
  assert.equal(files[0].data, ttf);
  assert.equal(files[1].data, woff2);
  const css = typeof files[2].data === 'string' ? files[2].data : new TextDecoder().decode(files[2].data);
  const readme = typeof files[3].data === 'string' ? files[3].data : new TextDecoder().decode(files[3].data);
  assert.match(css, /url\("\.\/demo-font-bold\.ttf"\)/);
  assert.match(css, /url\("\.\/demo-font-bold\.woff2"\)/);
  assert.match(readme, /demo-font-bold\.ttf/);
  assert.match(readme, /1,000 bytes/);
  assert.match(readme, /400 bytes/);
  assert.match(readme, /Glyphs in the project: 12/);
  assert.match(readme, /Kerning pairs: 1/);
  // Without WOFF2 (no Brotli encoder in the browser) the package has three files.
  const plain = Send.filesFor(font, { ttf: ttf, woff2: null }, { check: 'pass' });
  assert.deepEqual(plain.map((f) => f.name), [
    'demo-font-bold/demo-font-bold.ttf',
    'demo-font-bold/fonts.css',
    'demo-font-bold/README.txt'
  ]);
  const plainCss = plain[1].data;
  assert.ok(!plainCss.includes('woff2'));
  assert.ok(enc(plainCss).length > 40, 'fonts.css is a real byte string');
});
