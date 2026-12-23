/* FontCraft — font and emoji library (js/fontlib.js).
 *
 * Build 9. The web side of the library of the FontCraft app for Android
 * (github.com/RipperHybrid/FontCraft, by AshBorn): github.com/RipperHybrid/
 * FontLib lists font and emoji packs in one JSON file (fonts.json). Each item
 * has a preview image and files with a URL, a size and a SHA-256. This module
 * reads that JSON, tries the FontLib source and then the mirrors listed at
 * fontcraft.pages.dev/mirrors.json, takes a custom JSON URL, and downloads a
 * file with progress, cancel, a stall timer and a size and SHA-256 check.
 *
 * The Android app flashes the files into the system with root. This page
 * cannot do that. A font from the library opens in the studio for editing; an
 * emoji pack is a colour font and can only be saved.
 *
 * Browser and Node: root.FontCraftLibrary = { ... }.
 */
(function (root, factory) {
  const api = factory(root);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.FontCraftLibrary = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function (root) {
  'use strict';

  const DEFAULT_URL = 'https://raw.githubusercontent.com/RipperHybrid/FontLib/Master/fonts.json';
  const DEFAULT_REPO = 'RipperHybrid/FontLib';
  const MIRRORS_URL = 'https://fontcraft.pages.dev/mirrors.json';
  const CATEGORIES = ['Fonts', 'Emoji'];
  const STALL_MS = 25000; // no data for this long: stop the download
  const CONNECT_MS = 15000; // no answer to the request: stop
  const JSON_MS = 15000; // time limit for a library JSON file
  const MIRRORS_MS = 8000; // time limit for the mirror list

  function fail(code, message, extra) {
    const e = new Error(message || code);
    e.code = code;
    if (extra) {
      Object.keys(extra).forEach(function (k) { e[k] = extra[k]; });
    }
    return e;
  }

  function isHttpUrl(url) {
    return typeof url === 'string' && /^https?:\/\/[^\s]+$/i.test(url.trim());
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.replace(/^www\./i, '');
    } catch (e) {
      return '';
    }
  }

  /* A custom library URL: a full http(s) address, or '' when it is not one. */
  function customUrl(text) {
    const s = String(text || '').trim();
    return isHttpUrl(s) ? s : '';
  }

  function sizeText(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n <= 0) return '0 KB';
    if (n >= 1048576) return (n / 1048576).toFixed(1) + ' MB';
    return Math.max(1, Math.round(n / 1024)) + ' KB';
  }

  function cleanFile(f) {
    if (!f || typeof f !== 'object') return null;
    const filename = typeof f.filename === 'string' ? f.filename.trim() : '';
    const url = typeof f.download_url === 'string' ? f.download_url.trim() : '';
    if (!filename || !isHttpUrl(url)) return null;
    const bytes = Number(f.size_bytes);
    const sha = typeof f.sha256 === 'string' ? f.sha256.trim().toLowerCase() : '';
    return {
      filename: filename,
      url: url,
      bytes: Number.isFinite(bytes) && bytes > 0 ? Math.round(bytes) : 0,
      sha256: /^[0-9a-f]{64}$/.test(sha) ? sha : ''
    };
  }

  /* Read fonts.json (or any library JSON of the same shape) into
   * { Fonts: [item], Emoji: [item] }. An item is
   * { id, name, category, preview, files: [{ filename, url, bytes, sha256 }] }.
   * Items without a usable file, and files without an http(s) URL, are left
   * out. Items are sorted by name. */
  function parse(data) {
    const out = { Fonts: [], Emoji: [] };
    if (!data || typeof data !== 'object' || Array.isArray(data)) return out;
    CATEGORIES.forEach(function (cat) {
      const group = data[cat];
      if (!group || typeof group !== 'object' || Array.isArray(group)) return;
      Object.keys(group).forEach(function (name) {
        const entry = group[name];
        if (!entry || typeof entry !== 'object') return;
        const files = (Array.isArray(entry.files) ? entry.files : []).map(cleanFile).filter(Boolean);
        if (!files.length) return;
        const preview = typeof entry.preview === 'string' && isHttpUrl(entry.preview) ? entry.preview.trim() : '';
        out[cat].push({ id: name, name: name, category: cat, preview: preview, files: files });
      });
      out[cat].sort(function (a, b) { return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }); });
    });
    return out;
  }

  function totalBytes(item) {
    return (item && Array.isArray(item.files) ? item.files : []).reduce(function (sum, f) { return sum + (f.bytes || 0); }, 0);
  }

  /* mirrors.json → [{ url, repo, priority }], lowest priority number first. */
  function mirrorList(data) {
    const list = [];
    if (!data || !Array.isArray(data.mirrors)) return list;
    data.mirrors.forEach(function (m) {
      if (!m || !isHttpUrl(m.url)) return;
      const priority = Number(m.priority);
      list.push({
        url: m.url.trim(),
        repo: typeof m.repo === 'string' && m.repo.trim() ? m.repo.trim() : hostOf(m.url),
        priority: Number.isFinite(priority) ? priority : 999
      });
    });
    list.sort(function (a, b) { return a.priority - b.priority; });
    return list;
  }

  /* Saved library source: { source: 'auto' | 'custom', url }. */
  function prefsFrom(raw) {
    let o = null;
    if (raw && typeof raw === 'object') {
      o = raw;
    } else {
      try { o = JSON.parse(String(raw || 'null')); } catch (e) { o = null; }
    }
    const url = o && customUrl(o.url);
    return o && o.source === 'custom' && url ? { source: 'custom', url: url } : { source: 'auto', url: '' };
  }

  function prefsTo(prefs) {
    return JSON.stringify(prefsFrom(prefs));
  }

  /* SHA-256 of bytes as lowercase hex, or null when this browser has no
   * Web Crypto (then the check is skipped, not failed). */
  async function sha256Hex(bytes, subtle) {
    const web = subtle === undefined ? (root.crypto && root.crypto.subtle) : subtle;
    if (!web || typeof web.digest !== 'function') return null;
    try {
      const digest = new Uint8Array(await web.digest('SHA-256', bytes));
      let hex = '';
      for (let i = 0; i < digest.length; i++) hex += digest[i].toString(16).padStart(2, '0');
      return hex;
    } catch (e) {
      return null;
    }
  }

  /* Fetch a JSON file with a time limit. Throws errors with .code:
   * 'network', 'timeout', 'http', 'json' or 'url'. */
  async function fetchJson(url, opts) {
    const o = opts || {};
    const f = o.fetchImpl || root.fetch;
    if (typeof f !== 'function') throw fail('network', 'No fetch in this browser');
    if (!isHttpUrl(url)) throw fail('url', 'Not a web address: ' + url);
    const ctrl = new AbortController();
    let timedOut = false;
    const timer = setTimeout(function () { timedOut = true; ctrl.abort(); }, o.timeoutMs || JSON_MS);
    try {
      let res;
      try {
        res = await f(url, { signal: ctrl.signal, cache: 'no-store', headers: { Accept: 'application/json' } });
      } catch (e) {
        throw fail(timedOut ? 'timeout' : 'network', timedOut ? 'timeout' : 'network error');
      }
      if (!res || !res.ok) throw fail('http', 'HTTP ' + (res ? res.status : '?'), { status: res ? res.status : 0 });
      let data;
      try {
        data = await res.json();
      } catch (e) {
        throw fail(timedOut ? 'timeout' : 'json', timedOut ? 'timeout' : 'not valid JSON');
      }
      if (!data || typeof data !== 'object') throw fail('json', 'not valid JSON');
      return data;
    } finally {
      clearTimeout(timer);
    }
  }

  /* Load the library. With { source: 'auto' } it asks FontLib first, then
   * the mirrors in priority order and returns the first that answers with
   * at least one font or emoji pack. With { source: 'custom', url } it asks
   * only that URL. Returns { data, url, repo, tried }. */
  async function loadLibrary(prefs, opts) {
    const o = opts || {};
    const p = prefsFrom(prefs);
    const tried = [];
    if (p.source === 'custom') {
      tried.push(p.url);
      let data;
      try {
        data = await fetchJson(p.url, o);
      } catch (e) {
        throw fail('library', 'Cannot load the library from ' + hostOf(p.url) + ' (' + e.message + ')', { tried: tried, cause: e });
      }
      const parsed = parse(data);
      if (!parsed.Fonts.length && !parsed.Emoji.length) {
        throw fail('library', 'The library at ' + hostOf(p.url) + ' has no fonts or emoji packs', { tried: tried });
      }
      return { data: parsed, url: p.url, repo: hostOf(p.url), tried: tried };
    }
    tried.push(DEFAULT_URL);
    try {
      const parsed = parse(await fetchJson(DEFAULT_URL, o));
      if (parsed.Fonts.length || parsed.Emoji.length) return { data: parsed, url: DEFAULT_URL, repo: DEFAULT_REPO, tried: tried };
    } catch (e) {
      /* the default source is down: try the mirrors */
    }
    let mirrors = [];
    try {
      mirrors = mirrorList(await fetchJson(MIRRORS_URL, { fetchImpl: o.fetchImpl, timeoutMs: o.mirrorsMs || MIRRORS_MS }));
    } catch (e) {
      mirrors = [];
    }
    for (let i = 0; i < mirrors.length; i++) {
      const m = mirrors[i];
      if (m.url === DEFAULT_URL || tried.indexOf(m.url) >= 0) continue;
      tried.push(m.url);
      try {
        const parsed = parse(await fetchJson(m.url, o));
        if (parsed.Fonts.length || parsed.Emoji.length) return { data: parsed, url: m.url, repo: m.repo, tried: tried };
      } catch (e) {
        /* try the next mirror */
      }
    }
    throw fail('library', 'Cannot load the font library. Check the network link and try again.', { tried: tried });
  }

  /* Download one file. Options: { expectedBytes, sha256, onProgress(got, total,
   * pct), signal, fetchImpl, stallMs, connectMs, subtle }. onProgress gets pct
   * null when the size is not known. A download stops when the user cancels
   * (signal), when the server does not answer in connectMs, when no data
   * comes for stallMs, or when the size or SHA-256 does not match the
   * library. Returns the bytes; throws errors with .code: 'cancelled',
   * 'stalled', 'timeout', 'http', 'size', 'sha', 'url' or 'network'. */
  async function download(url, opts) {
    const o = opts || {};
    const f = o.fetchImpl || root.fetch;
    if (typeof f !== 'function') throw fail('network', 'No fetch in this browser');
    if (!isHttpUrl(url)) throw fail('url', 'Not a web address');
    const ext = o.signal;
    if (ext && ext.aborted) throw fail('cancelled', 'cancelled');
    const ctrl = new AbortController();
    const onAbort = function () { ctrl.abort(); };
    if (ext) ext.addEventListener('abort', onAbort, { once: true });
    let why = '';
    let timer = 0;
    function arm(ms, reason) {
      clearTimeout(timer);
      timer = setTimeout(function () { why = reason; ctrl.abort(); }, ms);
    }
    function stopped() {
      if (why === 'stalled') return fail('stalled', 'stalled');
      if (why === 'timeout') return fail('timeout', 'timeout');
      if (ext && ext.aborted) return fail('cancelled', 'cancelled');
      return null;
    }
    const stallMs = o.stallMs || STALL_MS;
    const connectMs = o.connectMs || CONNECT_MS;
    const expected = Number(o.expectedBytes) > 0 ? Math.round(Number(o.expectedBytes)) : 0;
    try {
      arm(connectMs, 'timeout');
      let res;
      try {
        res = await f(url, { signal: ctrl.signal, cache: 'no-store' });
      } catch (e) {
        const stop = stopped();
        throw stop || fail('network', 'network error');
      }
      if (!res || !res.ok) throw fail('http', 'HTTP ' + (res ? res.status : '?'), { status: res ? res.status : 0 });
      let total = expected;
      if (!total && res.headers && typeof res.headers.get === 'function') {
        const len = Number(res.headers.get('content-length'));
        if (Number.isFinite(len) && len > 0) total = len;
      }
      const chunks = [];
      let got = 0;
      let lastGot = -1;
      let lastPct = null;
      const report = function () {
        if (typeof o.onProgress !== 'function') return;
        const pct = total > 0 ? Math.min(100, Math.floor((got * 100) / total)) : null;
        if (got === lastGot && pct === lastPct) return;
        lastGot = got;
        lastPct = pct;
        try { o.onProgress(got, total, pct); } catch (e) { /* the view must not stop a download */ }
      };
      if (res.body && typeof res.body.getReader === 'function') {
        const reader = res.body.getReader();
        arm(stallMs, 'stalled');
        for (;;) {
          let step;
          try {
            step = await reader.read();
          } catch (e) {
            const stop = stopped();
            throw stop || fail('network', 'network error');
          }
          if (step.done) break;
          const raw = step.value;
          const chunk = raw instanceof Uint8Array ? raw : new Uint8Array(raw.buffer || raw, raw.byteOffset || 0, raw.byteLength);
          chunks.push(chunk);
          got += chunk.length;
          if (expected && got > expected) {
            try { await reader.cancel(); } catch (e) { /* already stopped */ }
            throw fail('size', 'wrong size', { got: got, expected: expected });
          }
          arm(stallMs, 'stalled');
          report();
        }
      } else {
        let buf;
        try {
          buf = await res.arrayBuffer();
        } catch (e) {
          const stop = stopped();
          throw stop || fail('network', 'network error');
        }
        const chunk = new Uint8Array(buf);
        chunks.push(chunk);
        got = chunk.length;
      }
      clearTimeout(timer);
      const bytes = new Uint8Array(got);
      let off = 0;
      for (let i = 0; i < chunks.length; i++) {
        bytes.set(chunks[i], off);
        off += chunks[i].length;
      }
      if (expected && got !== expected) throw fail('size', 'wrong size', { got: got, expected: expected });
      if (o.sha256) {
        const hex = await sha256Hex(bytes, o.subtle);
        if (hex !== null && hex !== String(o.sha256).toLowerCase()) {
          throw fail('sha', 'SHA-256 does not match', { got: hex, expected: String(o.sha256).toLowerCase() });
        }
      }
      report();
      return bytes;
    } finally {
      clearTimeout(timer);
      if (ext) ext.removeEventListener('abort', onAbort);
    }
  }

  /* A short reason for the dialog, from an error of this module. */
  function errorText(err) {
    const code = err && err.code;
    if (code === 'cancelled') return 'cancelled';
    if (code === 'stalled') return 'no data for ' + Math.round(STALL_MS / 1000) + ' seconds';
    if (code === 'timeout') return 'the server did not answer in time';
    if (code === 'http') return 'the server said ' + (err.message || 'no');
    if (code === 'size') return 'the file size does not match the library';
    if (code === 'sha') return 'the file content does not match the library (SHA-256)';
    if (code === 'url') return 'that is not a web address';
    if (code === 'json') return 'the answer is not library JSON';
    if (code === 'library') return err.message || 'cannot load the library';
    return 'network error';
  }

  return {
    DEFAULT_URL: DEFAULT_URL, DEFAULT_REPO: DEFAULT_REPO, MIRRORS_URL: MIRRORS_URL, CATEGORIES: CATEGORIES,
    STALL_MS: STALL_MS, CONNECT_MS: CONNECT_MS, JSON_MS: JSON_MS, MIRRORS_MS: MIRRORS_MS,
    isHttpUrl: isHttpUrl, hostOf: hostOf, customUrl: customUrl, sizeText: sizeText,
    parse: parse, totalBytes: totalBytes, mirrorList: mirrorList,
    prefsFrom: prefsFrom, prefsTo: prefsTo, sha256Hex: sha256Hex,
    fetchJson: fetchJson, loadLibrary: loadLibrary, download: download, errorText: errorText
  };
});
