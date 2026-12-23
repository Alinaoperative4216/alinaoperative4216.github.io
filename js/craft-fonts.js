/* FontCraft — the Craft Fonts catalogue (js/craft-fonts.js).
 *
 * The fonts the other Craft apps get from the shared fonts repo
 * xoxide101/craft-fonts (fonts/manifest.txt, pinned at the commit below).
 * The Craft Fonts tab lists them; Import downloads one (raw GitHub URL, same
 * commit) or the user picks the file from a local checkout / the Craft Fonts
 * store. Each entry keeps the repo's family, style, file, scripts, licence,
 * licence file, sha256 and source; `bytes` is the file size and `used` is
 * the "For" column of the repo README.
 *
 * Browser and Node: root.FontCraftCatalog = { repo, commit, rawBase, fonts }.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftCatalog = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const REPO = 'xoxide101/craft-fonts';
  const COMMIT = '3d9ab3a132ed0eff457e424226a435a901da30d3';
  const RAW_BASE = 'https://raw.githubusercontent.com/' + REPO + '/' + COMMIT + '/';

  const FONTS = [
    {
      family: 'Shippori Mincho',
      style: 'Regular',
      file: 'fonts/shippori-mincho/ShipporiMincho-Regular.ttf',
      bytes: 8677284,
      scripts: ['Jpan', 'Latn'],
      licence: 'OFL-1.1',
      licenceFile: 'fonts/shippori-mincho/OFL.txt',
      sha256: '769b5269f0f9bc6534b352c0e6bd856a566e03ff788f107191c2d835863570b2',
      source: 'https://github.com/google/fonts/tree/9710da1eacb3be272583c3224dcb70f9da6eadbb/ofl/shipporimincho',
      used: 'Japanese document text (serif)'
    },
    {
      family: 'BIZ UDPGothic',
      style: 'Regular',
      file: 'fonts/biz-ud-pgothic/BIZUDPGothic-Regular.ttf',
      bytes: 4669688,
      scripts: ['Jpan', 'Latn'],
      licence: 'OFL-1.1',
      licenceFile: 'fonts/biz-ud-pgothic/OFL.txt',
      sha256: '258d7156c165f2ff774b6efee637c22c3b950de0d8a10e501137061bc8085d01',
      source: 'https://github.com/googlefonts/morisawa-biz-ud-gothic/tree/18934af56b9c003ca58c54bffbf226848cb11032',
      used: 'Japanese UI text (sans)'
    },
    {
      family: 'BIZ UDPGothic',
      style: 'Bold',
      file: 'fonts/biz-ud-pgothic/BIZUDPGothic-Bold.ttf',
      bytes: 4640596,
      scripts: ['Jpan', 'Latn'],
      licence: 'OFL-1.1',
      licenceFile: 'fonts/biz-ud-pgothic/OFL.txt',
      sha256: '30eba52fc837e8b62c97d4b82e6706583149fb7294e3712dd71a655eaea80a90',
      source: 'https://github.com/googlefonts/morisawa-biz-ud-gothic/tree/18934af56b9c003ca58c54bffbf226848cb11032',
      used: 'Japanese UI text (sans)'
    },
    {
      family: 'BIZ UDMincho',
      style: 'Regular',
      file: 'fonts/biz-ud-mincho/BIZUDMincho-Regular.ttf',
      bytes: 6153932,
      scripts: ['Jpan', 'Latn'],
      licence: 'OFL-1.1',
      licenceFile: 'fonts/biz-ud-mincho/OFL.txt',
      sha256: '468ee6d9b149ca144809e03841bf18740ecf014e055a00da6ecaf1aaf4165af2',
      source: 'https://github.com/google/fonts/tree/63833b7d10bb1f86a8f0b91cba2d3ae1f68d1aa3/ofl/bizudmincho',
      used: 'Japanese document text (serif)'
    },
    {
      family: 'Noto Sans CJK SC',
      style: 'Regular',
      file: 'fonts/noto-sans-cjk-sc/NotoSansCJKsc-Regular.otf',
      bytes: 16437364,
      scripts: ['Hans', 'Latn'],
      licence: 'OFL-1.1',
      licenceFile: 'fonts/noto-sans-cjk-sc/OFL.txt',
      sha256: '2c76254f6fc379fddfce0a7e84fb5385bb135d3e399294f6eeb6680d0365b74b',
      source: 'https://github.com/notofonts/noto-cjk/tree/f8d157532fbfaeda587e826d4cd5b21a49186f7c/Sans/OTF/SimplifiedChinese',
      used: 'Simplified Chinese UI and document text (sans)'
    },
    {
      family: 'Noto Sans Arabic',
      style: 'Regular',
      file: 'fonts/noto-sans-arabic/NotoSansArabic.ttf',
      bytes: 844676,
      scripts: ['Arab'],
      licence: 'OFL-1.1',
      licenceFile: 'fonts/noto-sans-arabic/OFL.txt',
      sha256: '63111b5b2e074dd48cc67692e0a2726d86ee94c1c37fe8598257b7b4e87e869e',
      source: 'https://github.com/google/fonts/tree/7085eb89a950e85db5b166b7a58d414544b4140c/ofl/notosansarabic',
      used: 'Arabic UI and document text (sans)'
    },
    {
      family: 'Noto Sans Thai',
      style: 'Regular',
      file: 'fonts/noto-sans-thai/NotoSansThai.ttf',
      bytes: 218652,
      scripts: ['Thai'],
      licence: 'OFL-1.1',
      licenceFile: 'fonts/noto-sans-thai/OFL.txt',
      sha256: '5a1c559bb539583c8a1fd99d1c5b9491e5e14478c9cd2bd0970d5c3096cc9ef8',
      source: 'https://github.com/google/fonts/tree/8b0a1d0f5983c89bc2b93f1b5fb55f9e252744b5/ofl/notosansthai',
      used: 'Thai UI and document text (sans)'
    }
  ];

  function urlFor(entry) {
    return RAW_BASE + entry.file;
  }

  function licenceUrlFor(entry) {
    return RAW_BASE + entry.licenceFile;
  }

  function labelFor(entry) {
    return entry.family + ' ' + entry.style;
  }

  return { repo: REPO, commit: COMMIT, rawBase: RAW_BASE, fonts: FONTS, urlFor: urlFor, licenceUrlFor: licenceUrlFor, labelFor: labelFor };
});
