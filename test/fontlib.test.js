/* FontCraft — tests for the font and emoji library (js/fontlib.js, Build 9). */
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');
const Library = require('../js/fontlib.js');

const SHA = 'b15dde21ad0db02187c688ff7e36f667155e6c0dff3536400e0083ed19871044';

function sampleLibrary() {
  return {
    Emoji: {
      BlobEmoji: {
        preview: 'https://raw.githubusercontent.com/RipperHybrid/FontLib/Master/Emoji/BlobEmoji/Blobmoji_17r1.png',
        files: [{ filename: 'Blobmoji_17r1.ttf', download_url: 'https://raw.githubusercontent.com/RipperHybrid/FontLib/Master/Emoji/BlobEmoji/Blobmoji_17r1.ttf', size_bytes: 9733936, sha256: SHA }]
      },
      Bad: { preview: 'https://example.com/p.png', files: [{ filename: 'bad.ttf', download_url: 'javascript:alert(1)', size_bytes: 10, sha256: '' }] },
      Empty: { preview: 'https://example.com/p.png', files: [] }
    },
    Fonts: {
      Ubuntu: {
        preview: 'https://raw.githubusercontent.com/RipperHybrid/FontLib/Master/Fonts/Ubuntu/Ubuntu.png',
        files: [{ filename: 'Ubuntu.ttf', download_url: 'https://raw.githubusercontent.com/RipperHybrid/FontLib/Master/Fonts/Ubuntu/Ubuntu.ttf', size_bytes: 543740, sha256: 'abc' }]
      },
      ablax: {
        files: [{ filename: 'Ablax.ttf', download_url: 'https://raw.githubusercontent.com/RipperHybrid/FontLib/Master/Fonts/Ablax/Ablax.ttf', size_bytes: 660000 }]
      },
      Bigger: {
        preview: 'ftp://example.com/nope.png',
        files: [
          { filename: 'B.ttf', download_url: 'https://example.com/B.ttf', size_bytes: 2000, sha256: SHA.toUpperCase() },
          { filename: 'C.ttf', download_url: 'https://example.com/C.ttf', size_bytes: 1000 }
        ]
      }
    },
    Other: { Ignored: { files: [{ filename: 'x.ttf', download_url: 'https://example.com/x.ttf' }] } }
  };
}

function bytesOf(n) {
  const out = new Uint8Array(n);
  for (let i = 0; i < n; i++) out[i] = (i * 7 + 3) & 255;
  return out;
}

function shaOf(bytes) {
  return crypto.createHash('sha256').update(bytes).digest('hex');
}

function jsonRes(obj, status) {
  return { ok: !status || status < 400, status: status || 200, json: async () => obj };
}

function streamRes(chunks) {
  let i = 0;
  return {
    ok: true, status: 200, headers: { get: () => null },
    body: {
      getReader: () => ({
        read: async () => (i < chunks.length ? { done: false, value: chunks[i++] } : { done: true, value: undefined }),
        cancel: async () => {}
      })
    }
  };
}

test('parse: reads Fonts and Emoji, sorts by name, drops bad files and other groups', () => {
  const lib = Library.parse(sampleLibrary());
  assert.deepEqual(lib.Fonts.map(function (i) { return i.name; }), ['ablax', 'Bigger', 'Ubuntu']);
  assert.deepEqual(lib.Emoji.map(function (i) { return i.name; }), ['BlobEmoji']);
  const ablax = lib.Fonts[0];
  assert.equal(ablax.category, 'Fonts');
  assert.equal(ablax.preview, '');
  assert.equal(ablax.files[0].bytes, 660000);
  assert.equal(ablax.files[0].sha256, '');
  const bigger = lib.Fonts[1];
  assert.equal(bigger.preview, '', 'a preview that is not http(s) is dropped');
  assert.equal(bigger.files.length, 2);
  assert.equal(bigger.files[0].sha256, SHA, 'the SHA-256 is kept in lowercase');
  assert.equal(Library.totalBytes(bigger), 3000);
  const ubuntu = lib.Fonts[2];
  assert.equal(ubuntu.files[0].sha256, '', 'a SHA-256 that is not 64 hex digits is dropped');
  assert.equal(lib.Emoji[0].files[0].sha256, SHA);
});

test('parse: junk input gives an empty library', () => {
  [null, undefined, 7, 'text', [], {}].forEach(function (v) {
    const lib = Library.parse(v);
    assert.deepEqual(lib, { Fonts: [], Emoji: [] });
  });
});

test('sizeText', () => {
  assert.equal(Library.sizeText(0), '0 KB');
  assert.equal(Library.sizeText(512), '1 KB');
  assert.equal(Library.sizeText(660000), '645 KB');
  assert.equal(Library.sizeText(543740), '531 KB');
  assert.equal(Library.sizeText(9733936), '9.3 MB');
  assert.equal(Library.sizeText(660 * 1024), '660 KB');
  assert.equal(Library.sizeText(NaN), '0 KB');
});

test('mirrorList: sorted by priority, bad entries skipped', () => {
  const list = Library.mirrorList({ mirrors: [
    { priority: 3, url: 'https://gitlab.com/RipperHybrid/FontLib/-/raw/Master/fonts.json', repo: 'GL/RipperHybrid/FontLib' },
    { priority: 1, url: Library.DEFAULT_URL, repo: 'GH/RipperHybrid/FontLib' },
    { priority: 'x', url: 'https://example.com/fonts.json' },
    { priority: 2, url: 'not a url', repo: 'bad' },
    { priority: 2, url: 'https://raw.githubusercontent.com/ThawneRises/FontDist/Master/fonts.json', repo: 'GH/ThawneRises/FontDist' }
  ] });
  assert.deepEqual(list.map(function (m) { return m.url; }), [
    Library.DEFAULT_URL,
    'https://raw.githubusercontent.com/ThawneRises/FontDist/Master/fonts.json',
    'https://gitlab.com/RipperHybrid/FontLib/-/raw/Master/fonts.json',
    'https://example.com/fonts.json'
  ]);
  assert.equal(list[3].repo, 'example.com');
  assert.equal(list[3].priority, 999);
  assert.deepEqual(Library.mirrorList(null), []);
});

test('prefs, custom URL and host', () => {
  assert.equal(Library.customUrl(' https://example.com/fonts.json '), 'https://example.com/fonts.json');
  assert.equal(Library.customUrl('ftp://example.com/fonts.json'), '');
  assert.equal(Library.customUrl('example.com/fonts.json'), '');
  assert.equal(Library.customUrl(''), '');
  assert.equal(Library.hostOf('https://www.example.com/a/fonts.json'), 'example.com');
  assert.equal(Library.hostOf('nope'), '');
  assert.deepEqual(Library.prefsFrom('{"source":"custom","url":"https://example.com/fonts.json"}'), { source: 'custom', url: 'https://example.com/fonts.json' });
  assert.deepEqual(Library.prefsFrom('{"source":"custom","url":"ftp://x"}'), { source: 'auto', url: '' });
  assert.deepEqual(Library.prefsFrom('{"source":"auto","url":"https://example.com/x.json"}'), { source: 'auto', url: '' });
  assert.deepEqual(Library.prefsFrom('not json'), { source: 'auto', url: '' });
  assert.deepEqual(Library.prefsFrom(null), { source: 'auto', url: '' });
  assert.equal(Library.prefsTo({ source: 'custom', url: 'https://example.com/fonts.json' }), '{"source":"custom","url":"https://example.com/fonts.json"}');
  assert.equal(Library.prefsTo({ source: 'auto', url: 'https://example.com/fonts.json' }), '{"source":"auto","url":""}');
});

test('sha256Hex: matches Node crypto; no Web Crypto gives null', async () => {
  const bytes = bytesOf(500);
  assert.equal(await Library.sha256Hex(bytes), shaOf(bytes));
  assert.equal(await Library.sha256Hex(bytes, null), null);
  assert.equal(await Library.sha256Hex(bytes, {}), null);
});

test('loadLibrary: auto uses FontLib when it answers', async () => {
  const asked = [];
  const res = await Library.loadLibrary({ source: 'auto' }, {
    fetchImpl: async function (url) { asked.push(url); return jsonRes(sampleLibrary()); }
  });
  assert.deepEqual(asked, [Library.DEFAULT_URL]);
  assert.equal(res.url, Library.DEFAULT_URL);
  assert.equal(res.repo, 'RipperHybrid/FontLib');
  assert.equal(res.data.Fonts.length, 3);
  assert.equal(res.data.Emoji.length, 1);
  assert.deepEqual(res.tried, [Library.DEFAULT_URL]);
});

test('loadLibrary: auto falls back to the mirrors in priority order', async () => {
  const mirror2 = 'https://raw.githubusercontent.com/ThawneRises/FontDist/Master/fonts.json';
  const mirror3 = 'https://gitlab.com/RipperHybrid/FontLib/-/raw/Master/fonts.json';
  const asked = [];
  const res = await Library.loadLibrary({ source: 'auto' }, {
    fetchImpl: async function (url) {
      asked.push(url);
      if (url === Library.DEFAULT_URL) return jsonRes(null, 503);
      if (url === Library.MIRRORS_URL) return jsonRes({ mirrors: [
        { priority: 3, url: mirror3, repo: 'GL/RipperHybrid/FontLib' },
        { priority: 1, url: Library.DEFAULT_URL, repo: 'GH/RipperHybrid/FontLib' },
        { priority: 2, url: mirror2, repo: 'GH/ThawneRises/FontDist' }
      ] });
      if (url === mirror2) return jsonRes(null, 404);
      if (url === mirror3) return jsonRes({ Fonts: { One: { files: [{ filename: 'One.ttf', download_url: 'https://example.com/One.ttf', size_bytes: 10 }] } } });
      return jsonRes(null, 500);
    }
  });
  assert.equal(res.url, mirror3);
  assert.equal(res.repo, 'GL/RipperHybrid/FontLib');
  assert.equal(res.data.Fonts[0].name, 'One');
  assert.deepEqual(asked, [Library.DEFAULT_URL, Library.MIRRORS_URL, mirror2, mirror3]);
  assert.deepEqual(res.tried, [Library.DEFAULT_URL, mirror2, mirror3], 'the default source is not tried twice');
});

test('loadLibrary: auto fails with a clear message when all sources fail', async () => {
  await assert.rejects(
    Library.loadLibrary({ source: 'auto' }, { fetchImpl: async () => jsonRes(null, 500) }),
    function (err) {
      assert.equal(err.code, 'library');
      assert.match(err.message, /Cannot load the font library/);
      assert.deepEqual(err.tried, [Library.DEFAULT_URL]);
      return true;
    }
  );
});

test('loadLibrary: a custom URL is used alone', async () => {
  const asked = [];
  const custom = 'https://example.com/fonts.json';
  const res = await Library.loadLibrary({ source: 'custom', url: custom }, {
    fetchImpl: async function (url) { asked.push(url); return jsonRes(sampleLibrary()); }
  });
  assert.deepEqual(asked, [custom]);
  assert.equal(res.url, custom);
  assert.equal(res.repo, 'example.com');
  assert.equal(res.data.Fonts.length, 3);

  const badAsked = [];
  await assert.rejects(
    Library.loadLibrary({ source: 'custom', url: 'https://example.com/none.json' }, {
      fetchImpl: async function (url) { badAsked.push(url); return jsonRes(null, 404); }
    }),
    function (err) {
      assert.equal(err.code, 'library');
      assert.match(err.message, /Cannot load the library from example\.com \(HTTP 404\)/);
      return true;
    }
  );
  assert.deepEqual(badAsked, ['https://example.com/none.json']);

  await assert.rejects(
    Library.loadLibrary({ source: 'custom', url: 'https://example.com/empty.json' }, { fetchImpl: async () => jsonRes({ Fonts: {} }) }),
    function (err) {
      assert.equal(err.code, 'library');
      assert.match(err.message, /no fonts or emoji packs/);
      return true;
    }
  );
});

test('fetchJson: time limit and HTTP errors', async () => {
  await assert.rejects(
    Library.fetchJson('https://example.com/slow.json', {
      timeoutMs: 20,
      fetchImpl: (url, init) => new Promise((resolve, reject) => { init.signal.addEventListener('abort', () => reject(new Error('aborted'))); })
    }),
    function (err) { assert.equal(err.code, 'timeout'); return true; }
  );
  await assert.rejects(Library.fetchJson('https://example.com/x.json', { fetchImpl: async () => jsonRes(null, 502) }), function (err) { assert.equal(err.code, 'http'); return true; });
  await assert.rejects(Library.fetchJson('nope', { fetchImpl: async () => jsonRes({}) }), function (err) { assert.equal(err.code, 'url'); return true; });
  await assert.rejects(Library.fetchJson('https://example.com/x.json', { fetchImpl: async () => ({ ok: true, status: 200, json: async () => { throw new Error('bad'); } }) }), function (err) { assert.equal(err.code, 'json'); return true; });
});

test('download: streams chunks with progress, then checks size and SHA-256', async () => {
  const bytes = bytesOf(1000);
  const chunks = [bytes.slice(0, 250), bytes.slice(250, 600), bytes.slice(600)];
  const progress = [];
  let init = null;
  const got = await Library.download('https://example.com/File.ttf', {
    expectedBytes: 1000,
    sha256: shaOf(bytes).toUpperCase(),
    fetchImpl: async function (url, o) { init = o; return streamRes(chunks); },
    onProgress: function (at, total, pct) { progress.push([at, total, pct]); }
  });
  assert.deepEqual(Array.from(got), Array.from(bytes));
  assert.equal(init.cache, 'no-store');
  assert.ok(init.signal instanceof AbortSignal);
  assert.deepEqual(progress, [[250, 1000, 25], [600, 1000, 60], [1000, 1000, 100]]);
});

test('download: progress is null when the size is unknown; a non-stream body still works', async () => {
  const bytes = bytesOf(300);
  const progress = [];
  const got = await Library.download('https://example.com/File.ttf', {
    fetchImpl: async () => ({ ok: true, status: 200, headers: { get: () => null }, body: null, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }),
    onProgress: function (at, total, pct) { progress.push([at, total, pct]); }
  });
  assert.equal(got.length, 300);
  assert.deepEqual(progress, [[300, 0, null]]);

  const progress2 = [];
  const got2 = await Library.download('https://example.com/File.ttf', {
    fetchImpl: async () => ({ ok: true, status: 200, headers: { get: (h) => (h === 'content-length' ? '600' : null) }, body: { getReader: () => { let done = false; return { read: async () => (done ? { done: true } : (done = true, { done: false, value: bytes.slice(0, 200) })), cancel: async () => {} }; } } }),
    onProgress: function (at, total, pct) { progress2.push([at, total, pct]); }
  });
  assert.equal(got2.length, 200);
  assert.deepEqual(progress2, [[200, 600, 33]]);
});

test('download: size and SHA-256 checks, and no Web Crypto skips the hash check', async () => {
  const bytes = bytesOf(400);
  await assert.rejects(
    Library.download('https://example.com/File.ttf', { expectedBytes: 500, fetchImpl: async () => streamRes([bytes]) }),
    function (err) { assert.equal(err.code, 'size'); return true; }
  );
  await assert.rejects(
    Library.download('https://example.com/File.ttf', { expectedBytes: 400, sha256: '0'.repeat(64), fetchImpl: async () => streamRes([bytes]) }),
    function (err) { assert.equal(err.code, 'sha'); return true; }
  );
  const ok = await Library.download('https://example.com/File.ttf', { expectedBytes: 400, sha256: shaOf(bytes), subtle: null, fetchImpl: async () => streamRes([bytes]) });
  assert.equal(ok.length, 400, 'without Web Crypto the bytes are accepted after the size check');
});

test('download: too many bytes stops the stream', async () => {
  const bytes = bytesOf(400);
  let cancelled = false;
  const res = {
    ok: true, status: 200, headers: { get: () => null },
    body: { getReader: () => { let i = 0; return { read: async () => ({ done: false, value: bytes }), cancel: async () => { cancelled = true; } }; } }
  };
  await assert.rejects(
    Library.download('https://example.com/File.ttf', { expectedBytes: 600, fetchImpl: async () => res }),
    function (err) { assert.equal(err.code, 'size'); return true; }
  );
  assert.equal(cancelled, true);
});

test('download: HTTP error, bad URL and network error', async () => {
  await assert.rejects(Library.download('https://example.com/File.ttf', { fetchImpl: async () => jsonRes(null, 503) }), function (err) { assert.equal(err.code, 'http'); assert.equal(err.status, 503); return true; });
  await assert.rejects(Library.download('file:///x.ttf', { fetchImpl: async () => jsonRes({}) }), function (err) { assert.equal(err.code, 'url'); return true; });
  await assert.rejects(Library.download('https://example.com/File.ttf', { fetchImpl: async () => { throw new TypeError('Failed to fetch'); } }), function (err) { assert.equal(err.code, 'network'); return true; });
});

test('download: cancel from the caller', async () => {
  const ctrl = new AbortController();
  const p = Library.download('https://example.com/File.ttf', {
    signal: ctrl.signal,
    fetchImpl: (url, o) => new Promise((resolve, reject) => { o.signal.addEventListener('abort', () => reject(new Error('aborted'))); })
  });
  setTimeout(function () { ctrl.abort(); }, 10);
  await assert.rejects(p, function (err) { assert.equal(err.code, 'cancelled'); return true; });

  const already = new AbortController();
  already.abort();
  await assert.rejects(Library.download('https://example.com/File.ttf', { signal: already.signal, fetchImpl: async () => streamRes([]) }), function (err) { assert.equal(err.code, 'cancelled'); return true; });
});

test('download: connect timeout', async () => {
  await assert.rejects(
    Library.download('https://example.com/File.ttf', {
      connectMs: 20,
      fetchImpl: (url, o) => new Promise((resolve, reject) => { o.signal.addEventListener('abort', () => reject(new Error('aborted'))); })
    }),
    function (err) { assert.equal(err.code, 'timeout'); return true; }
  );
});

test('download: stall detection stops a download with no data', async () => {
  let sig = null;
  const hang = {
    ok: true, status: 200, headers: { get: () => null },
    body: { getReader: () => ({ read: () => new Promise((resolve, reject) => { sig.addEventListener('abort', () => reject(new Error('aborted'))); }), cancel: async () => {} }) }
  };
  const started = Date.now();
  await assert.rejects(
    Library.download('https://example.com/File.ttf', { stallMs: 25, expectedBytes: 0, fetchImpl: async (url, o) => { sig = o.signal; return hang; } }),
    function (err) { assert.equal(err.code, 'stalled'); return true; }
  );
  assert.ok(Date.now() - started < 350, 'the stall timer fired before a slow read could finish');
});

test('errorText: short reasons for the dialog', () => {
  assert.equal(Library.errorText({ code: 'stalled' }), 'no data for 25 seconds');
  assert.equal(Library.errorText({ code: 'timeout' }), 'the server did not answer in time');
  assert.equal(Library.errorText({ code: 'http', message: 'HTTP 404' }), 'the server said HTTP 404');
  assert.equal(Library.errorText({ code: 'size' }), 'the file size does not match the library');
  assert.equal(Library.errorText({ code: 'sha' }), 'the file content does not match the library (SHA-256)');
  assert.equal(Library.errorText({ code: 'cancelled' }), 'cancelled');
  assert.equal(Library.errorText({ code: 'library', message: 'Cannot load the font library.' }), 'Cannot load the font library.');
  assert.equal(Library.errorText(new Error('x')), 'network error');
});
