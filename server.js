// Local backend for job-finder
// - Proxies Workday API requests (bypasses CORS entirely, server-to-server)
// - Persists large storage keys to ~/.job-finder/store.json (no localStorage quota issues)
// - In-memory + disk cache for Workday responses (6hr TTL, survives server restart)

import http from 'http';
import fs from 'fs';
import path from 'path';
import os from 'os';
import zlib from 'zlib';

// Every outbound request gets a time limit unless the caller set its own, so one hung upstream can't stall a scan for minutes.
const _fetch = globalThis.fetch;
globalThis.fetch = (url, opts = {}) => opts.signal ? _fetch(url, opts) : _fetch(url, { ...opts, signal: AbortSignal.timeout(45000) });

const PORT = Number(process.env.JF_PORT) || 4174;

const VERSION_URL = 'https://raw.githubusercontent.com/benjamin-cooper/jobfinder/main/version.json';
let _versionCheck = { until: 0, outdated: false };
async function isOutdated() {
  let mine;
  try { mine = JSON.parse(fs.readFileSync(new URL('./version.json', import.meta.url), 'utf8')).version; } catch { return false; }
  if (Date.now() < _versionCheck.until) return _versionCheck.outdated;
  try {
    const r = await fetch(VERSION_URL, { signal: AbortSignal.timeout(5000) });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const latest = (await r.json()).version;
    _versionCheck = { until: Date.now() + 86400000, outdated: !!latest && latest !== mine };
  } catch { _versionCheck = { until: Date.now() + 3600000, outdated: false }; }
  return _versionCheck.outdated;
}
const UI_PORT = Number(process.env.JF_UI_PORT) || PORT - 1;
const STORE_DIR = process.env.JF_STORE_DIR || path.join(os.homedir(), '.job-finder');
const STORE_FILE = path.join(STORE_DIR, 'store.json');
const CACHE_FILE = path.join(STORE_DIR, 'proxy-cache.json');
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

// Ensure storage directory exists
if (!fs.existsSync(STORE_DIR)) fs.mkdirSync(STORE_DIR, { recursive: true });

// ── Proxy cache (in-memory + disk) ─────────────────────────────────────────
const proxyCache = new Map(); // key → { data, ts }

function loadProxyCache() {
  try {
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
    const now = Date.now();
    for (const [k, v] of Object.entries(raw)) {
      if (now - v.ts < CACHE_TTL_MS) proxyCache.set(k, v);
    }
    console.log(`  ➜  Proxy cache: ${proxyCache.size} entries loaded`);
  } catch { /* no cache yet */ }
}

// The cache used to be rewritten to disk in full after nearly every proxy request, and expired entries were never deleted:
// it grew to 213 MB (1,606 of 1,626 entries long expired), so each save blocked the server for seconds and scans made hundreds
// of them. Now: expired entries are dropped, total size is capped (oldest first), and saves are batched to one per 15 seconds.
const CACHE_MAX_BYTES = 100 * 1024 * 1024;
let _saveTimer = null;
function _pruneProxyCache() {
  const now = Date.now();
  let total = 0;
  for (const [k, v] of proxyCache) {
    if (now - v.ts >= CACHE_TTL_MS) proxyCache.delete(k);
    else total += (v.data || '').length;
  }
  if (total > CACHE_MAX_BYTES) {
    for (const [k, v] of [...proxyCache.entries()].sort((a, b) => a[1].ts - b[1].ts)) {
      if (total <= CACHE_MAX_BYTES) break;
      proxyCache.delete(k);
      total -= (v.data || '').length;
    }
  }
}
function saveProxyCacheNow() {
  try {
    _pruneProxyCache();
    const obj = {};
    for (const [k, v] of proxyCache) obj[k] = v;
    const tmp = CACHE_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj));
    fs.renameSync(tmp, CACHE_FILE);
  } catch {}
}
function saveProxyCache() {
  if (_saveTimer) return;
  _saveTimer = setTimeout(() => { _saveTimer = null; saveProxyCacheNow(); }, 15000);
}
// ── Last-good fallback ──────────────────────────────────────────────────────
// Each scan REPLACES the previous results, so one transient 5xx/429 from a board used to drop that whole
// company from the results until the next scan (Netflix twice). The proxy cache above can't help: it expires
// after 6h. This keeps the last successful response per board request for 14 days (separate file, survives
// restarts) and serves it when the upstream fails with a 5xx or 429. 404s are NOT masked, so dead boards still
// show up as dead.
const LG_FILE = path.join(STORE_DIR, 'last-good.json');
const LG_MAX_AGE_MS = 14 * 24 * 60 * 60 * 1000;
const LG_MAX_BYTES = 60 * 1024 * 1024;
const LG_ENTRY_MAX = 2 * 1024 * 1024;
const lastGood = new Map(); // key → { body, ts }
try {
  const raw = JSON.parse(fs.readFileSync(LG_FILE, 'utf8'));
  const now = Date.now();
  // Entries are stored compressed ({ z, ts }); older files hold { body, ts }, which are still read.
  for (const [k, v] of Object.entries(raw)) {
    if (now - v.ts >= LG_MAX_AGE_MS) continue;
    try { lastGood.set(k, { body: v.z ? zlib.gunzipSync(Buffer.from(v.z, 'base64')).toString() : v.body, ts: v.ts }); } catch {}
  }
  console.log(`  ➜  Last-good fallback: ${lastGood.size} entries loaded`);
} catch { /* none yet */ }
let _lgTimer = null;
function saveLastGoodNow() {
  try {
    const now = Date.now();
    for (const [k, v] of lastGood) {
      if (now - v.ts >= LG_MAX_AGE_MS) lastGood.delete(k);
      else if (!v.z) v.z = zlib.gzipSync(v.body).toString('base64'); // compressed once per entry, not on every save
    }
    // The cap counts compressed size. If it is ever exceeded, copies that were refreshed most recently go first:
    // those boards just answered, while an old copy belongs to a board that has stopped answering and is the one
    // the fallback is for.
    let total = 0;
    for (const v of lastGood.values()) total += v.z.length;
    if (total > LG_MAX_BYTES) {
      for (const [k, v] of [...lastGood.entries()].sort((a, b) => b[1].ts - a[1].ts)) {
        if (total <= LG_MAX_BYTES) break;
        lastGood.delete(k); total -= v.z.length;
      }
    }
    const obj = {};
    for (const [k, v] of lastGood) obj[k] = { z: v.z, ts: v.ts };
    const tmp = LG_FILE + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(obj));
    fs.renameSync(tmp, LG_FILE);
  } catch {}
}
function saveLastGood() {
  if (_lgTimer) return;
  _lgTimer = setTimeout(() => { _lgTimer = null; saveLastGoodNow(); }, 30000);
}
// Workday: every board is its own host but they share one rate limiter, and a scan used to send all ~100 boards'
// requests at once (thousands of HTTP 429s). Requests now go through a small queue: a few at a time, a short gap
// between starts, and when Workday answers 429 everything pauses for as long as it asks (Retry-After) before one retry.
// If it keeps refusing (several 429s in a row with no success between), it is clearly blocking this connection, so
// Workday is left alone for a while instead of waiting out every board in turn; the last good copies are served.
const WD_CONCURRENCY = 3, WD_GAP_MS = 300, WD_PAUSE_DEFAULT_S = 20, WD_PAUSE_MAX_S = 120;
const WD_STRIKES_MAX = 6, WD_REST_MS = 20 * 60 * 1000;
let _wdStrikes = 0, _wdRestUntil = 0;
const _wdQueue = [];
let _wdActive = 0, _wdPausedUntil = 0, _wdNextStart = 0;
function _wdPump() {
  if (_wdActive >= WD_CONCURRENCY || !_wdQueue.length) return;
  const now = Date.now(), at = Math.max(now, _wdPausedUntil, _wdNextStart);
  if (at > now) { setTimeout(_wdPump, at - now); return; }
  _wdNextStart = now + WD_GAP_MS; _wdActive++;
  _wdQueue.shift()(() => { _wdActive--; _wdPump(); });
  _wdPump();
}
const _wdSlot = () => new Promise(resolve => { _wdQueue.push(resolve); _wdPump(); });
async function _wdFetch(url, opts) {
  for (let attempt = 0; ; attempt++) {
    if (Date.now() < _wdRestUntil) return new Response('', { status: 429 });
    const release = await _wdSlot();
    if (Date.now() < _wdRestUntil) { release(); return new Response('', { status: 429 }); }
    let r;
    try { r = await fetch(url, opts); } finally { release(); }
    if (r.status !== 429) _wdStrikes = 0;
    else if (++_wdStrikes >= WD_STRIKES_MAX) {
      _wdRestUntil = Date.now() + WD_REST_MS; _wdStrikes = 0;
      console.log(`[workday] ${WD_STRIKES_MAX} refusals in a row — leaving Workday alone for ${WD_REST_MS / 60000} minutes`);
    }
    if (r.status !== 429 || attempt >= 1) return r;
    const wait = Math.min(Math.max(+r.headers.get('retry-after') || WD_PAUSE_DEFAULT_S, 1), WD_PAUSE_MAX_S);
    _wdPausedUntil = Math.max(_wdPausedUntil, Date.now() + wait * 1000);
    console.log(`[workday] 429 — pausing all Workday requests for ${wait}s`);
  }
}
const LG_ROUTES = new Set(['workday', 'gh', 'lever', 'ashby', 'workable', 'breezy', 'bamboohr', 'eightfold', 'icims', 'jibe',
  'successfactors', 'oracle', 'rippling', 'gem', 'pinpoint', 'jazzhr', 'ukg', 'rostr', 'himalayas']);

// Persist whatever is pending when the service is stopped or restarted
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => { saveProxyCacheNow(); saveLastGoodNow(); process.exit(0); });

function getCacheKey(tenant, board, wdNum, offset, searchText = '') {
  // searchText is part of the key: keyword searches of a big board must not collide with (and
  // return) the cached plain first page for the same offset.
  return `${tenant}/${board}/${wdNum}/${offset}` + (searchText ? `|q:${searchText.toLowerCase().slice(0, 80)}` : '');
}

loadProxyCache();

// ── Store (disk) ────────────────────────────────────────────────────────────
function readStore() {
  try { return JSON.parse(fs.readFileSync(STORE_FILE, 'utf8')); }
  catch { return {}; }
}

function writeStore(data) {
  const tmp = STORE_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, STORE_FILE);
}

// ── Daily backup of what can't be rebuilt by a scan ──────────────────────────
// Statuses, applied/saved/dismissed lists and the browser-only settings are small and exist nowhere else. Once a day
// they are copied to backups/tracking-YYYY-MM-DD.json (the newest 14 are kept). A day's file is never overwritten by a
// later, possibly emptied, store, except to add the browser settings when they arrive after the first copy.
const BACKUP_DIR = path.join(STORE_DIR, 'backups');
const BACKUP_KEYS = ['jf_favs', 'jf_dismissed', 'jf_applied', 'jf_status', 'jf_saved_details', 'jf_dismiss_reasons',
  'jf_posting_watch', 'jf_dismiss_signals', 'jf_browser_settings'];
function backupTracking() {
  try {
    const store = readStore();
    const out = {};
    for (const k of BACKUP_KEYS) if (store[k] !== undefined && store[k] !== null) out[k] = store[k];
    if (!Object.keys(out).length) return;
    fs.mkdirSync(BACKUP_DIR, { recursive: true });
    const f = path.join(BACKUP_DIR, `tracking-${new Date().toLocaleDateString('en-CA')}.json`);
    if (fs.existsSync(f)) {
      let old = {}; try { old = JSON.parse(fs.readFileSync(f, 'utf8')); } catch { /* rewrite a damaged file */ }
      if (!(out.jf_browser_settings && !old.jf_browser_settings)) return;
    }
    const tmp = f + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(out));
    fs.renameSync(tmp, f);
    const old = fs.readdirSync(BACKUP_DIR).filter(n => /^tracking-\d{4}-\d{2}-\d{2}\.json$/.test(n)).sort().slice(0, -14);
    for (const n of old) fs.unlinkSync(path.join(BACKUP_DIR, n));
  } catch (e) { console.warn('[backup] failed:', e.message); }
}

// Read body from request stream
const MAX_BODY_BYTES = 200 * 1024 * 1024;
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0, done = false;
    const fail = e => { if (!done) { done = true; reject(e); } };
    req.on('data', c => { size += c.length; if (size > MAX_BODY_BYTES) { fail(new Error('Body too large')); req.destroy(); } else chunks.push(c); });
    req.on('end', () => { if (done) return; done = true; const b = Buffer.concat(chunks).toString(); req._rawBody = b; resolve(b); });
    req.on('error', fail);
    req.on('aborted', () => fail(new Error('Upload interrupted')));
    req.on('close', () => { if (!req.complete) fail(new Error('Upload interrupted')); });
  });
}

// This server holds your saved data and fetches pages on request, so only this computer may use it. It listens
// on the loopback addresses only, and refuses requests made by other websites open in your browser (Origin), or
// that arrive under another host name (Host, which is how a DNS-rebinding page would reach it).
const _LOCAL_HOSTS = new Set([`localhost:${PORT}`, `127.0.0.1:${PORT}`, `[::1]:${PORT}`]);
const _UI_ORIGINS = new Set([`http://localhost:${UI_PORT}`, `http://127.0.0.1:${UI_PORT}`]);

async function handle(req, res) {
  if (!_LOCAL_HOSTS.has(req.headers.host) || (req.headers.origin && !_UI_ORIGINS.has(req.headers.origin))) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  res.setHeader('Access-Control-Allow-Origin', `http://localhost:${UI_PORT}`);
  res.setHeader('Access-Control-Expose-Headers', 'X-Cache'); // lets the scanner tell a fresh board read from a last-good copy
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  const url = new URL(req.url, `http://localhost:${PORT}`);

  // Last-good wrapper: defer the response so a 5xx/429 from the upstream can be swapped for the last good copy.
  const _lgName = url.pathname.startsWith('/proxy/') ? url.pathname.slice(7) : '';
  if (LG_ROUTES.has(_lgName) && (req.method === 'GET' || (req.method === 'POST' && _lgName === 'workday'))) {
    const origWriteHead = res.writeHead.bind(res), origEnd = res.end.bind(res);
    let wStatus = null, wHeaders;
    res.writeHead = (s, h) => { wStatus = s; wHeaders = h; return res; };
    res.end = (chunk, ...rest) => {
      res.writeHead = origWriteHead; res.end = origEnd;
      const status = wStatus ?? res.statusCode ?? 200;
      const body = chunk == null ? '' : Buffer.isBuffer(chunk) ? chunk.toString() : String(chunk);
      const sp = new URLSearchParams(url.search); sp.delete('bust'); sp.sort();
      const key = `${req.method} ${url.pathname}?${sp}` + (req.method === 'POST' ? ' ' + (req._rawBody || '') : '');
      const isStale = wHeaders && typeof wHeaders === 'object' && /STALE/.test(String(wHeaders['X-Cache'] || ''));
      if (status === 200 && !isStale && body.length > 2 && body.length <= LG_ENTRY_MAX
          && !/^\s*(\{"(jobs|results)":\s*\[\][^}]*\}|\[\])\s*$/.test(body)) {
        lastGood.set(key, { body, ts: Date.now() }); saveLastGood();
      } else if (status >= 500 || status === 429) {
        const lg = lastGood.get(key);
        if (lg && Date.now() - lg.ts < LG_MAX_AGE_MS) {
          console.log(`[last-good] upstream ${status} for ${key.slice(0, 110)} — serving copy from ${new Date(lg.ts).toISOString()}`);
          origWriteHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'STALE-LASTGOOD' });
          return origEnd(lg.body);
        }
      }
      origWriteHead(status, wHeaders);
      return origEnd(chunk, ...rest);
    };
  }

  // ── Workday proxy ──────────────────────────────────────────────────────────
  // POST /proxy/workday?tenant=disney&board=disneycareer&wdNum=5&offset=0
  // POST /proxy/workday?tenant=disney&board=disneycareer&wdNum=5&bust=1  (cache-bust)
  if (url.pathname === '/proxy/workday' && req.method === 'POST') {
    const tenant = url.searchParams.get('tenant');
    const board  = url.searchParams.get('board');
    const wdNum  = url.searchParams.get('wdNum') || '5';
    const bust   = url.searchParams.get('bust') === '1';
    if (!tenant || !board) { res.writeHead(400); res.end('Missing tenant or board'); return; }
    // tenant/board/wdNum get interpolated unescaped into the fetch URL and headers below (unlike
    // the other /proxy/* endpoints, which correctly encodeURIComponent their slug param) -- a
    // tenant value containing "/" could break out of the intended host entirely (Node's fetch
    // would parse "evil.com/x" as host "evil.com" with everything after as path), letting a
    // crafted request redirect this server's fetch to an arbitrary attacker-controlled URL.
    // Workday tenant/board slugs are always simple identifiers, so a strict allowlist pattern is
    // both correct and sufficient here.
    const _slugRe = /^[a-zA-Z0-9_-]+$/;
    if (!_slugRe.test(tenant) || !_slugRe.test(board) || !/^\d+$/.test(wdNum)) {
      res.writeHead(400); res.end('Invalid tenant, board, or wdNum'); return;
    }

    const body = await readBody(req);
    let offset = 0, searchText = '';
    try { const b = JSON.parse(body); offset = b.offset || 0; searchText = typeof b.searchText === 'string' ? b.searchText : ''; } catch {}
    const cacheKey = getCacheKey(tenant, board, wdNum, offset, searchText);

    // Serve from cache if fresh
    if (!bust) {
      const cached = proxyCache.get(cacheKey);
      if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
        console.log(`[workday] CACHE HIT ${tenant}/${board} offset=${offset}`);
        res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' });
        res.end(cached.data);
        return;
      }
    }

    console.log(`[workday] FETCH ${tenant}/${board} offset=${offset}`);
    try {
      const wdUrl = `https://${tenant}.wd${wdNum}.myworkdayjobs.com/wday/cxs/${tenant}/${board}/jobs`;
      const r = await _wdFetch(wdUrl, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Origin': `https://${tenant}.wd${wdNum}.myworkdayjobs.com`,
          'Referer': `https://${tenant}.wd${wdNum}.myworkdayjobs.com/${board}/jobs`,
        },
        body,
      });
      const text = await r.text();
      console.log(`[workday] → ${r.status} ${tenant}/${board} (${text.length} bytes)`);
      if (r.ok) {
        proxyCache.set(cacheKey, { data: text, ts: Date.now() });
        saveProxyCache();
      }
      res.writeHead(r.status, { 'Content-Type': 'application/json' });
      res.end(text);
    } catch (e) {
      console.log(`[workday] → ERROR ${tenant}/${board}: ${e.message}`);
      res.writeHead(502);
      res.end(JSON.stringify({ error: e.message }));
    }
    return;
  }

  // Generic job-page text for career sites whose list view has no description (SuccessFactors, iCIMS).
  // GET /proxy/job-page?url=https://... — reads the posting's structured data (JSON-LD) when present, else the
  // platform's description container. Only public https hosts; private/loopback addresses are refused.
  if (url.pathname === '/proxy/job-page' && req.method === 'GET') {
    const target = url.searchParams.get('url') || '';
    let u; try { u = new URL(target); } catch { res.writeHead(400); res.end('Bad url'); return; }
    if (u.protocol !== 'https:' || /^(localhost|127\.|10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|169\.254\.|0\.|\[)/i.test(u.hostname) || /\.(local|internal|lan)$/i.test(u.hostname) || !/\./.test(u.hostname)) { res.writeHead(400); res.end('Host not allowed'); return; }
    if (/\.icims\.com$/i.test(u.hostname) && !u.searchParams.has('in_iframe')) u.searchParams.set('in_iframe', '1'); // iCIMS only exposes the posting's structured data in iframe mode
    const cacheKey = `job-page:${u.href}`;
    const cached = url.searchParams.get('bust') === '1' ? null : proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) { res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return; }
    try {
      const r = await fetch(u.href, { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36', 'Accept': 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(20000) });
      if (!r.ok) { res.writeHead(r.status === 404 ? 404 : 502); res.end(JSON.stringify({ error: `HTTP ${r.status}` })); return; }
      const html = await r.text();
      const strip = h => String(h || '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|h\d|br|tr)>/gi, '$& ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
      let desc = '';
      for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
        try { const o = [].concat(JSON.parse(m[1])).flat().find(x => x && x['@type'] === 'JobPosting'); if (o && o.description) { desc = strip(o.description.includes('&lt;') ? o.description.replace(/&lt;/g, '<').replace(/&gt;/g, '>') : o.description); break; } } catch {}
      }
      if (!desc) {
        const mk = html.search(/class="[^"]*\bjobdescription\b[^"]*"|class="[^"]*iCIMS_JobContent[^"]*"|class="[^"]*iCIMS_InfoMsg_Job[^"]*"/i);
        if (mk >= 0) { let chunk = html.slice(html.indexOf('>', mk) + 1, mk + 40000); const end = chunk.search(/class="[^"]*(joblayouttoolbar|iCIMS_JobOptions|footer)[^"]*"|<footer/i); if (end > 200) chunk = chunk.slice(0, end); desc = strip(chunk); }
      }
      const out = JSON.stringify({ description: desc.slice(0, 9000) });
      if (desc) { proxyCache.set(cacheKey, { data: out, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(out);
    } catch (e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // Workday job detail: the list endpoint has no description, so fetch each posting's CXS detail page.
  // GET /proxy/workday-detail?tenant=..&board=..&wdNum=5&path=/job/City/Title_R123
  if (url.pathname === '/proxy/workday-detail' && req.method === 'GET') {
    const tenant = url.searchParams.get('tenant'), board = url.searchParams.get('board');
    const wdNum = url.searchParams.get('wdNum') || '5', path = url.searchParams.get('path') || '';
    const _re = /^[a-zA-Z0-9_-]+$/;
    if (!_re.test(tenant || '') || !_re.test(board || '') || !/^\d+$/.test(wdNum) || !/^\/job\/[A-Za-z0-9%._~()-]+(\/[A-Za-z0-9%._~()-]+)*$/.test(path)) { res.writeHead(400); res.end('Invalid parameters'); return; }
    const cacheKey = `workday-detail:${tenant}:${board}:${path}`;
    const cached = url.searchParams.get('bust') === '1' ? null : proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) { res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return; }
    try {
      const r = await _wdFetch(`https://${tenant}.wd${wdNum}.myworkdayjobs.com/wday/cxs/${tenant}/${board}${path}`, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36' }
      });
      if (!r.ok) { res.writeHead(r.status === 404 ? 404 : 502); res.end(JSON.stringify({ error: `Workday ${r.status}` })); return; }
      const d = ((await r.json()).jobPostingInfo) || {};
      const plain = String(d.jobDescription || '').replace(/<\/(p|div|li|h\d|br)>/gi, '$& ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
      const text = JSON.stringify({ description: plain.slice(0, 9000), location: d.location || '', additionalLocations: d.additionalLocations || [], remoteType: d.remoteType || '', timeType: d.timeType || '', startDate: d.startDate || '' });
      if (plain) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text);
    } catch (e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── ATS proxy (GH / Lever / Ashby) — server-side fetch + 6hr cache ─────────
  if (url.pathname === '/proxy/gh' && req.method === 'GET') {
    const slug = url.searchParams.get('slug');
    if (!slug) { res.writeHead(400); res.end('Missing slug'); return; }
    const cacheKey = `gh:${slug}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    try {
      const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(slug)}/jobs`);
      const text = await r.text();
      if (r.ok) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  if (url.pathname === '/proxy/lever' && req.method === 'GET') {
    const slug = url.searchParams.get('slug');
    if (!slug) { res.writeHead(400); res.end('Missing slug'); return; }
    const cacheKey = `lever:${slug}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    try {
      const r = await fetch(`https://api.lever.co/v0/postings/${encodeURIComponent(slug)}?mode=json`);
      const text = await r.text();
      if (r.ok) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // Recent news headlines about a company (Google News RSS). Cached a day so a repeat never asks Google again.
  if (url.pathname === '/proxy/news' && req.method === 'GET') {
    const q = (url.searchParams.get('q') || '').trim().slice(0, 120);
    if (!q) { res.writeHead(400); res.end('Missing q'); return; }
    const cacheKey = 'news:' + q.toLowerCase();
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 24 * 60 * 60 * 1000) { res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return; }
    try {
      const r = await fetch('https://news.google.com/rss/search?hl=en-US&gl=US&ceid=US:en&q=' + encodeURIComponent(q), { headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36' }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) { res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end('{"items":[]}'); return; }
      const xml = await r.text();
      const dec = t => t.replace(/<!\[CDATA\[|\]\]>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").trim();
      const tag = (blk, n) => { const m = blk.match(new RegExp('<' + n + '[^>]*>([\\s\\S]*?)</' + n + '>')); return m ? dec(m[1]) : ''; };
      const items = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 25).map(m => ({ title: tag(m[1], 'title'), link: tag(m[1], 'link'), date: tag(m[1], 'pubDate'), source: tag(m[1], 'source') }));
      const data = JSON.stringify({ items });
      proxyCache.set(cacheKey, { data, ts: Date.now() }); saveProxyCache();
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(data);
    } catch (e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  if (url.pathname === '/proxy/ashby' && req.method === 'GET') {
    const slug = url.searchParams.get('slug');
    if (!slug) { res.writeHead(400); res.end('Missing slug'); return; }
    const cacheKey = `ashby2:${slug}`; // ashby2: responses carry pay (includeCompensation)
    // A board whose address is an ID (not a company word) has no name in its slug. The board page's title says it
    // ("Spring Health Jobs"), so that name rides along with the jobs.
    const nameIt = async text => {
      if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(slug)) return text;
      try {
        globalThis._ashbyNames = globalThis._ashbyNames || new Map();
        if (!globalThis._ashbyNames.has(slug)) {
          const pr = await fetch(`https://jobs.ashbyhq.com/${encodeURIComponent(slug)}`, { signal: AbortSignal.timeout(15000) });
          const m = (await pr.text()).match(/<title>\s*(?:Jobs at\s+)?([^<]{2,80}?)(?:\s+Jobs)?\s*<\/title>/i);
          globalThis._ashbyNames.set(slug, m ? m[1].trim() : '');
        }
        const nm = globalThis._ashbyNames.get(slug);
        if (!nm) return text;
        const o = JSON.parse(text); o.boardName = nm; return JSON.stringify(o);
      } catch (e) { return text; }
    };
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(await nameIt(cached.data)); return;
    }
    try {
      const r = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(slug)}?includeCompensation=true`);
      const text = await r.text();
      if (r.ok) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(r.ok ? await nameIt(text) : text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── Workable proxy — apply.workable.com blocks cross-origin browser fetches
  // (confirmed live: all direct client-side requests failed with "Failed to fetch"/CORS,
  // 0/33 boards responding, even though the API itself works fine server-to-server) ──
  if (url.pathname === '/proxy/workable' && req.method === 'GET') {
    const slug = url.searchParams.get('slug');
    if (!slug) { res.writeHead(400); res.end('Missing slug'); return; }
    const cacheKey = `workable:${slug}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    // Cloudflare rate-limits the whole apply.workable.com host per IP (retry-after can be hours). Keep requests off the wire
    // while blocked — every extra hit risks extending the block.
    if ((globalThis._workableBlockedUntil || 0) > Date.now()) { const w = Math.ceil((globalThis._workableBlockedUntil - Date.now()) / 1000); res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(w) }); res.end(JSON.stringify({ error: 'Workable rate limit — paused', retryAfterSec: w })); return; }
    // Pace upstream calls (~3/s): the scanner asks for every board at once, and a 59-request burst is what Cloudflare rate-limits.
    await (globalThis._wkChain = (globalThis._wkChain || Promise.resolve()).then(() => new Promise(r => setTimeout(r, 350))));
    if ((globalThis._workableBlockedUntil || 0) > Date.now()) { const w = Math.ceil((globalThis._workableBlockedUntil - Date.now()) / 1000); res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(w) }); res.end(JSON.stringify({ error: 'Workable rate limit — paused', retryAfterSec: w })); return; }
    try {
      // The public WIDGET API (api/v1/widget/accounts/{slug}?details=true) is not behind the Cloudflare
      // block that killed the v3 list endpoint below — all 33 tracked boards answered it (532 jobs, incl.
      // Keywords Studios 280) while the scanner had been skipping Workable entirely. It also returns full
      // descriptions, so the blocked detail endpoint isn't needed. Translated to the v3 shape the scanner
      // already parses; v3 stays as a fallback.
      const wr = await fetch(`https://apply.workable.com/api/v1/widget/accounts/${encodeURIComponent(slug)}?details=true`, {
        headers: { 'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36' }
      });
      if (wr.status === 404) { res.writeHead(404, { 'Content-Type': 'application/json' }); res.end('{"error":"no such Workable account"}'); return; }
      if (wr.status === 429) { const ra = Math.min(+wr.headers.get('retry-after') || 900, 86400); globalThis._workableBlockedUntil = Date.now() + ra * 1000; console.log(`[workable] 429 — pausing Workable requests for ${ra}s`); res.writeHead(429, { 'Content-Type': 'application/json', 'Retry-After': String(ra) }); res.end(JSON.stringify({ error: 'Workable rate limit', retryAfterSec: ra })); return; }
      if (wr.ok) {
        const wd = await wr.json();
        const results = (wd.jobs || []).map(j => ({
          title: j.title, shortcode: j.shortcode, employment_type: j.employment_type || '',
          department: j.department ? [j.department] : [],
          location: { location: [j.city, j.state, j.country].filter(Boolean).join(', '), city: j.city || '', region: j.state || '', country: j.country || '', location_type: j.telecommuting ? 'remote' : 'on_site' },
          description: j.description || '',
          published_on: j.published_on || j.created_at || null,
        }));
        const wtext = JSON.stringify({ results, total: results.length, via: 'widget' });
        proxyCache.set(cacheKey, { data: wtext, ts: Date.now() }); saveProxyCache();
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(wtext); return;
      }
      const r = await fetch(`https://apply.workable.com/api/v3/jobs?slug=${encodeURIComponent(slug)}`, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        }
      });
      const text = await r.text();
      if (r.ok) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── Workable job-detail proxy — same CORS block as /proxy/workable above, different
  // endpoint (list API omits the job body, so the client needs this detail call per job) ──
  if (url.pathname === '/proxy/workable-detail' && req.method === 'GET') {
    const slug = url.searchParams.get('slug');
    const shortcode = url.searchParams.get('shortcode');
    if (!slug || !shortcode) { res.writeHead(400); res.end('Missing slug or shortcode'); return; }
    const cacheKey = `workable-detail:${slug}:${shortcode}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    try {
      const r = await fetch(`https://apply.workable.com/api/v2/accounts/${encodeURIComponent(slug)}/jobs/${encodeURIComponent(shortcode)}`, {
        headers: {
          'Accept': 'application/json',
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
        }
      });
      const text = await r.text();
      if (r.ok) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── Breezy HR proxy — parse public job board HTML into JSON ──────────────
  if (url.pathname === '/proxy/breezy' && req.method === 'GET') {
    const slug = url.searchParams.get('slug');
    if (!slug) { res.writeHead(400); res.end('Missing slug'); return; }
    const cacheKey = `breezy:${slug}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    try {
      const r = await fetch(`https://${encodeURIComponent(slug)}.breezy.hr/p`, {
        redirect: 'manual',  // detect redirect-to-root (means board doesn't exist)
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
        }
      });
      // Any redirect from /p means the board doesn't exist — treat as 404
      if (r.status >= 300 && r.status < 400) { res.writeHead(404); res.end('Board not found'); return; }
      if (!r.ok) { res.writeHead(r.status); res.end(`Upstream ${r.status}`); return; }
      const html = await r.text();
      // Parse <li class="position ..."> blocks from Breezy HR public job board HTML
      // Format: <li class="position opening ..."><a class="title" href="/{slug}/p/{id}/{name}">Title</a>
      //         <ul class="tags"><li class="location">Loc</li><li class="type">Full-Time</li></ul></li>
      const jobs = [];
      const liRe = /<li[^>]*class="[^"]*position[^"]*opening[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
      let m;
      while ((m = liRe.exec(html)) !== null) {
        const block = m[1];
        const titleM = block.match(/<a[^>]+class="[^"]*title[^"]*"[^>]+href="([^"]*)"[^>]*>([^<]+)<\/a>/i);
        if (!titleM) continue;
        const href = titleM[1];
        const title = titleM[2].trim();
        const locM = block.match(/class="[^"]*location[^"]*"[^>]*>([^<]*)<\/li>/i);
        const typeM = block.match(/class="[^"]*type[^"]*"[^>]*>([^<]*)<\/li>/i);
        const fullUrl = href.startsWith('http') ? href : `https://${slug}.breezy.hr${href}`;
        jobs.push({ title, url: fullUrl, location: locM ? locM[1].trim() : '', type: typeM ? typeM[1].trim() : 'Full-Time' });
      }
      const text = JSON.stringify({ jobs });
      if (jobs.length > 0) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── BambooHR proxy — parse public embed HTML into JSON ────────────────────
  if (url.pathname === '/proxy/bamboohr' && req.method === 'GET') {
    const slug = url.searchParams.get('slug');
    if (!slug) { res.writeHead(400); res.end('Missing slug'); return; }
    const cacheKey = `bamboohr:${slug}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    try {
      // The old embed2.php page now returns no jobs; /careers/list (+ /careers/ID/detail) is the working JSON API.
      const H = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36', 'Accept': 'application/json' };
      const base = `https://${encodeURIComponent(slug)}.bamboohr.com`;
      const lr = await fetch(`${base}/careers/list`, { headers: H, signal: AbortSignal.timeout(20000) });
      if (lr.ok) {
        const list = ((await lr.json().catch(() => null))?.result) || [];
        const strip = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (m, x) => String.fromCodePoint(parseInt(x, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
        const jobs = list.map(j => {
          const a = j.atsLocation || {}, l = j.location || {};
          const loc = [a.city || l.city, a.state || a.province || l.state, a.country].filter(Boolean).join(', ');
          const mode = j.isRemote || String(j.locationType) === '1' ? 'Remote' : String(j.locationType) === '2' ? 'Hybrid' : '';
          return { id: j.id, title: j.jobOpeningName || '', url: `${base}/careers/${j.id}`, location: [mode, loc].filter(Boolean).join(' · '), department: j.departmentLabel || '', type: j.employmentStatusLabel || '', description: '' };
        }).filter(j => j.title);
        let i = 0;
        await Promise.all(Array.from({ length: 6 }, async () => { while (i < jobs.length) { const j = jobs[i++]; try {
          const dr = await fetch(`${base}/careers/${j.id}/detail`, { headers: H, signal: AbortSignal.timeout(15000) });
          const o = (await dr.json())?.result?.jobOpening || {};
          j.description = strip(o.description).slice(0, 9000);
          if (o.compensation) j.description += ' Compensation: ' + strip(typeof o.compensation === 'string' ? o.compensation : JSON.stringify(o.compensation));
        } catch {} } }));
        jobs.forEach(j => delete j.id);
        const text = JSON.stringify({ jobs });
        if (jobs.length > 0) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
        res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text); return;
      }
    } catch (e) { /* fall through to the legacy embed page */ }
    try {
      const r = await fetch(`https://${encodeURIComponent(slug)}.bamboohr.com/jobs/embed2.php`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml',
        }
      });
      if (!r.ok) { res.writeHead(r.status); res.end(`Upstream ${r.status}`); return; }
      const html = await r.text();
      // Parse <li class="BambooHR-ATS-Jobs-Item"> blocks from BambooHR embed HTML.
      // Actual format: <li ...><a href="//slug.bamboohr.com/careers/N">Title</a><span class="BambooHR-ATS-Location">Loc</span></li>
      // Note: hrefs are protocol-relative (//host/path), not absolute — handle both.
      const jobs = [];
      const liRe = /<li[^>]*class="[^"]*BambooHR-ATS-Jobs-Item[^"]*"[^>]*>([\s\S]*?)<\/li>/gi;
      let m;
      while ((m = liRe.exec(html)) !== null) {
        const block = m[1];
        const titleM = block.match(/<a[^>]+href="([^"]*)"[^>]*>([^<]+)<\/a>/i);
        if (!titleM) continue;
        const href = titleM[1];
        const title = titleM[2].trim();
        const locM = block.match(/BambooHR-ATS-Location[^>]*>([^<]*)<\/(?:span|p)>/i);
        const deptM = block.match(/BambooHR-ATS-Department[^>]*>([^<]*)<\/(?:span|p)>/i);
        const fullUrl = href.startsWith('http') ? href : href.startsWith('//') ? `https:${href}` : `https://${slug}.bamboohr.com${href}`;
        jobs.push({ title, url: fullUrl, location: locM ? locM[1].trim() : '', department: deptM ? deptM[1].trim() : '' });
      }
      const text = JSON.stringify({ jobs });
      if (jobs.length > 0) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── Eightfold proxy — career sites hosted on Eightfold (e.g. Netflix) ─────────────────────────
  // slug = "careers-host|domain", e.g. "explore.jobs.netflix.net|netflix.com". The public JSON API
  // returns 10 positions per page and is searchable, so (like the Workday keyword pass) we run
  // short role-term queries plus the newest postings, merge by id, then fetch full descriptions for
  // the merged set (capped) so the AI scoring has real text to read.
  if (url.pathname === '/proxy/eightfold' && req.method === 'GET') {
    const slug = url.searchParams.get('slug') || '';
    const [host, domain] = slug.split('|');
    if (!host || !domain || !/^[a-z0-9.-]+$/i.test(host) || !/^[a-z0-9.-]+$/i.test(domain)) { res.writeHead(400); res.end('Expected slug "host|domain"'); return; }
    const cacheKey = `eightfold:${slug}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    const UA = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36', 'Accept': 'application/json' };
    const TERMS = ['', 'quality', 'content', 'data analyst', 'insights', 'trust safety', 'evaluation', 'taxonomy', 'curation', 'personalization', 'product analyst', 'analytics', 'program manager', 'research', 'editorial', 'localization', 'music'];
    const PAGES = 2; // 2 x 10 per term
    try {
      const byId = new Map();
      const fetchPage = async (term, page) => {
        const u = `https://${host}/api/apply/v2/jobs?domain=${encodeURIComponent(domain)}&start=${page * 10}&num=10&query=${encodeURIComponent(term)}&sort_by=${term ? 'relevance' : 'timestamp'}`;
        // Retry transient failures (5xx / 429 / network) with backoff before giving up — a single
        // Netflix 502 during a scan used to drop every Netflix role from the results.
        for (let attempt = 0; attempt < 3; attempt++) {
          try {
            const r = await fetch(u, { headers: UA });
            if (r.ok) return (await r.json()).positions || [];
            if (r.status < 500 && r.status !== 429) return null;
          } catch { /* network error: retry */ }
          await new Promise(r => setTimeout(r, 800 * (attempt + 1)));
        }
        return null;
      };
      let firstOk = false;
      let idx = 0;
      await Promise.all(Array.from({ length: 4 }, async () => {
        while (idx < TERMS.length) {
          const term = TERMS[idx++];
          for (let page = 0; page < PAGES; page++) {
            let pos;
            try { pos = await fetchPage(term, page); } catch { pos = null; }
            if (pos === null) break;
            firstOk = true;
            for (const p of pos) if (p && p.id && !p.isPrivate && !byId.has(p.id)) byId.set(p.id, p);
            if (pos.length < 10) break;
          }
        }
      }));
      if (!firstOk) {
        // Stale-if-error: serve the last good copy (any age) instead of dropping the whole board.
        if (cached && cached.data) { res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'STALE' }); res.end(cached.data); return; }
        res.writeHead(502); res.end(JSON.stringify({ error: 'Eightfold API unreachable or domain invalid' })); return;
      }
      const positions = [...byId.values()];
      const descs = new Map();
      const toDescribe = positions.slice(0, 250);
      let di = 0;
      await Promise.all(Array.from({ length: 8 }, async () => {
        while (di < toDescribe.length) {
          const p = toDescribe[di++];
          try {
            const r = await fetch(`https://${host}/api/apply/v2/jobs/${p.id}?domain=${encodeURIComponent(domain)}`, { headers: UA });
            if (!r.ok) continue;
            const d = await r.json();
            const text = String(d.job_description || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').replace(/&#39;|&rsquo;/g, "'").replace(/\s+/g, ' ').trim();
            if (text) descs.set(p.id, text.slice(0, 9000));
          } catch { /* description is optional */ }
        }
      }));
      const jobs = positions.map(p => ({
        title: (p.name || p.posting_name || '').trim(),
        url: p.canonicalPositionUrl || `https://${host}/careers/job/${p.id}`,
        location: (p.location || (p.locations || [])[0] || '').trim(),
        type: 'Full-time',
        department: p.department || '',
        posted_at: p.t_create ? new Date(p.t_create * 1000).toISOString() : null,
        description: descs.get(p.id) || '',
      })).filter(j => j.title);
      const text = JSON.stringify({ jobs });
      if (jobs.length > 0) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text);
    } catch (e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── Career-site platforms without a standard public job feed: iCIMS, Jibe, SuccessFactors, Oracle HCM ──
  // Each route returns the generic shape { jobs: [{ title, url, location, type, department, description }] }
  // so main.js's GENERIC_ATS loop can scan it like any other board. Cached 6h like the others.
  const _ATS_UA = { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36' };
  const _ATS_TERMS = ['quality', 'content', 'data analyst', 'insights', 'trust safety', 'evaluation', 'taxonomy', 'curation', 'personalization', 'product analyst', 'analytics', 'program manager', 'research', 'editorial', 'localization', 'music'];
  const _hostOk = h => /^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(h || '') && h.length < 120;
  const _plain = html => String(html || '').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').replace(/&#39;|&rsquo;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
  const _decode = s => String(s || '').replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ').trim();
  async function _atsRoute(req, res, kind, build) {
    const qp = new URL(req.url, 'http://x').searchParams;
    const slug = qp.get('slug') || '';
    const cacheKey = `${kind}:${slug}`;
    const cached = qp.get('bust') === '1' ? null : proxyCache.get(cacheKey); // ?bust=1 skips the cache
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) { res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return; }
    try {
      const jobs = await build(slug);
      if (jobs === null) { res.writeHead(400); res.end(`Invalid slug for ${kind}`); return; }
      const text = JSON.stringify({ jobs });
      if (jobs.length > 0) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(text);
    } catch (e) { res.writeHead(e.status || 502); res.end(JSON.stringify({ error: e.message })); }
  }
  async function _pool(items, n, fn) { let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const it = items[i++]; try { await fn(it); } catch {} } })); }

  // iCIMS — slug = portal host, e.g. "careershub-shure.icims.com". HTML search pages, 20 jobs per page (pr=0,1,2…).
  if (url.pathname === '/proxy/icims' && req.method === 'GET') {
    await _atsRoute(req, res, 'icims', async host => {
      if (!_hostOk(host)) return null;
      const byId = new Map();
      let pages = 1;
      for (let pr = 0; pr < Math.min(pages, 15); pr++) {
        const r = await fetch(`https://${host}/jobs/search?ss=1&in_iframe=1&pr=${pr}`, { headers: _ATS_UA });
        if (!r.ok) { if (pr === 0) { const e = new Error(`iCIMS ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; } break; }
        const html = await r.text();
        const pm = html.match(/Page\s+\d+\s+of\s+(\d+)/i); if (pm) pages = parseInt(pm[1], 10);
        const cards = html.split(/<li[^>]*class="[^"]*iCIMS_JobCardItem[^"]*"/).slice(1);
        if (!cards.length) break;
        for (const c of cards) {
          const a = c.match(/<a[^>]*href="([^"]*\/jobs\/(\d+)\/[^"]*)"[^>]*>/);
          const title = _decode((c.match(/<h3[^>]*>\s*([^<]+?)\s*<\/h3>/) || [])[1]);
          if (!a || !title || byId.has(a[2])) continue;
          // Portals differ: a header line "…Location…" then <span>value</span> (Harvard, PowerSchool), or a <dt>…Location…</dt><dd><span>value</span> row (Shure); some cards show none.
          const loc = _decode((c.match(/field-label">\s*[^<]*Location[^<]*<\/span>\s*(?:<\/dt>\s*<dd[^>]*>)?\s*<span[^>]*>\s*([^<]+?)\s*<\/span>/i) || [])[1]);
          const arr = _decode((c.match(/Workplace Arrangement<\/dt>\s*<dd[^>]*>\s*(?:<span[^>]*>)?\s*([^<]+)/i) || [])[1]);
          const teaser = _decode((c.match(/<div class="col-xs-12 description">([\s\S]*?)<\/div>/) || [])[1]);
          // Some portals (Liberty Mutual) put the pay range in the card and no location at all.
          const pay = k => (c.match(new RegExp(k + ' Salary</dt>\\s*<dd[^>]*>\\s*<span[^>]*>\\s*(?:[A-Z]{3}\\s*)?\\$([\\d,]+)')) || [])[1];
          const range = pay('Minimum') && pay('Maximum') ? ` Salary range: $${pay('Minimum')} - $${pay('Maximum')}` : '';
          let href = _decode(a[1]).replace(/([?&])in_iframe=1&?/, '$1').replace(/[?&]$/, '');
          byId.set(a[2], { title, url: href, location: /remote/i.test(arr) && !/remote/i.test(loc) ? `Remote - ${loc}` : loc, type: 'Full-time', department: '', description: teaser + range });
        }
      }
      return [...byId.values()];
    });
    return;
  }

  // Jibe (iCIMS-owned career-site front end; JSON API) — slug = host, e.g. "jobs.statefarm.com".
  if (url.pathname === '/proxy/jibe' && req.method === 'GET') {
    await _atsRoute(req, res, 'jibe', async host => {
      if (!_hostOk(host)) return null;
      const byId = new Map();
      const add = list => { for (const j of list) { const d = j.data || j; if (!d.title || byId.has(d.slug || d.req_id)) continue;
        const remote = /remote/i.test(d.location_type || '') ;
        const loc = d.full_location || d.location_name || d.short_location || '';
        const et = String(d.employment_type || '');
        byId.set(d.slug || d.req_id, { title: d.title, url: `https://${host}/main/jobs/${d.slug || d.req_id}?lang=${d.language || 'en-us'}`, location: remote && !/remote/i.test(loc) ? `Remote - ${loc}` : loc,
          type: /part/i.test(et) ? 'Part-time' : /contract|temp/i.test(et) ? 'Contract' : 'Full-time', department: (d.categories && d.categories[0] && d.categories[0].name) || '', posted_at: d.posted_date || d.create_date || null, description: _plain(d.description).slice(0, 4000) }); } };
      const page = async (extra) => { const r = await fetch(`https://${host}/api/jobs?${extra}`, { headers: { ..._ATS_UA, Accept: 'application/json' } }); if (!r.ok) { const e = new Error(`Jibe ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; } return r.json(); };
      const first = await page('page=1&limit=100'); add(first.jobs || []);
      const total = first.totalCount || (first.jobs || []).length;
      for (let p = 2; p <= 6 && (p - 1) * 100 < total; p++) add((await page(`page=${p}&limit=100`)).jobs || []);
      if (total > 600) await _pool(_ATS_TERMS, 5, async t => add((await page(`page=1&limit=100&keywords=${encodeURIComponent(t)}`)).jobs || []));
      return [...byId.values()];
    });
    return;
  }

  // SuccessFactors career sites (RMK) — slug = host, e.g. "careers.dolby.com". HTML search, 25 per page (startrow).
  if (url.pathname === '/proxy/successfactors' && req.method === 'GET') {
    await _atsRoute(req, res, 'successfactors', async host => {
      if (!_hostOk(host)) return null;
      const byId = new Map();
      const parse = html => { let n = 0;
        // Each job is usually linked twice (desktop + phone variants) with the location AFTER the second link, so a
        // job's segment must run to the next DIFFERENT job's first link, not just the next anchor.
        const all = [...html.matchAll(/<a\b[^>]*jobTitle-link[^>]*>\s*([^<]+?)\s*<\/a>/g)];
        const idOf = m => { const h = (m[0].match(/href="([^"]+)"/) || [])[1]; return h && (h.match(/\/(\d+)\/?$/) || [])[1]; };
        const anchors = all.filter((m, i) => i === 0 || idOf(m) !== idOf(all[i - 1]));
        anchors.forEach((m, k) => {
          const href = (m[0].match(/href="([^"]+)"/) || [])[1]; const id = href && (href.match(/\/(\d+)\/?$/) || [])[1];
          if (!href || !id || byId.has(id)) return;
          const seg = html.slice(m.index, anchors[k + 1] ? anchors[k + 1].index : m.index + 4000);
          const tile = seg.match(new RegExp('id="job-' + id + '-desktop-section-location-value"[^>]*>\\s*([^<]+)'));
          const row = seg.match(/class="jobLocation"[^>]*>\s*([^<]+?)\s*</);
          const loc = _decode((tile && tile[1]) || (row && row[1]) || '');
          const remote = /jobShifttype[^>]*>\s*Remote/i.test(seg);
          byId.set(id, { title: _decode(m[1]), url: `https://${host}${href}`, location: remote && !/remote/i.test(loc) ? `Remote - ${loc}` : loc, type: 'Full-time', department: '', description: '' }); n++;
        }); return n; };
      const get = async q => { const r = await fetch(`https://${host}/search/?${q}`, { headers: _ATS_UA }); if (!r.ok) { const e = new Error(`SuccessFactors ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; } return r.text(); };
      const h0 = await get('q=&startrow=0'); parse(h0);
      // Portals word the total differently; when it can't be read, keep paging until a page adds nothing new.
      const tm = h0.match(/(?:Showing|Results?)\s+\d+\s*(?:to|–|-|&ndash;)\s*\d+\s+(?:of|von)\s+(\d+)/i); const total = tm ? parseInt(tm[1], 10) : 300;
      for (let s = 25; s < Math.min(total, 300); s += 25) { if (!parse(await get(`q=&startrow=${s}`))) break; }
      if (total > 300) await _pool(_ATS_TERMS, 5, async t => { parse(await get(`q=${encodeURIComponent(t)}&startrow=0`)); });
      return [...byId.values()];
    });
    return;
  }

  // Oracle HCM Candidate Experience (public REST) — slug = "host|siteCode", e.g. "fa-ewgu-saasfaprod1.fa.ocs.oraclecloud.com|CX_2001".
  if (url.pathname === '/proxy/oracle' && req.method === 'GET') {
    await _atsRoute(req, res, 'oracle', async slug => {
      const [host, site] = slug.split('|');
      if (!_hostOk(host) || !/^[A-Za-z0-9_]+$/.test(site || '')) return null;
      const byId = new Map();
      const q = (limit, offset, keyword) => `https://${host}/hcmRestApi/resources/latest/recruitingCEJobRequisitions?onlyData=true&expand=requisitionList.secondaryLocations&finder=findReqs;siteNumber=${site},facetsList=LOCATIONS%3BWORKPLACE_TYPES,limit=${limit},sortBy=POSTING_DATES_DESC,offset=${offset}${keyword ? ',keyword=' + encodeURIComponent(keyword) : ''}`;
      const fetchList = async (limit, offset, keyword) => { const r = await fetch(q(limit, offset, keyword), { headers: { ..._ATS_UA, Accept: 'application/json' } }); if (!r.ok) { const e = new Error(`Oracle ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; } const it = (await r.json()).items?.[0]; return { total: it?.TotalJobsCount || 0, reqs: it?.requisitionList || [] }; };
      const add = reqs => { for (const j of reqs) { if (!j.Id || byId.has(j.Id) || !j.Title) continue;
        const loc = j.PrimaryLocation || ''; const wt = String(j.WorkplaceType || j.WorkplaceTypeCode || '');
        byId.set(j.Id, { title: j.Title, url: `https://${host}/hcmUI/CandidateExperience/en/sites/${site}/job/${j.Id}`, location: /remote/i.test(wt) && !/remote/i.test(loc) ? `Remote - ${loc}` : loc, type: /part/i.test(j.ContractType || '') ? 'Part-time' : /contract|temp/i.test(j.ContractType || '') ? 'Contract' : 'Full-time', department: j.JobFamily || j.Organization || '',
          description: _plain([j.ShortDescriptionStr, j.ExternalResponsibilitiesStr, j.ExternalQualificationsStr].filter(Boolean).join(' ')).slice(0, 3000) }); } };
      const first = await fetchList(50, 0); add(first.reqs);
      for (let off = 50; off < Math.min(first.total, 300); off += 50) add((await fetchList(50, off)).reqs);
      if (first.total > 300) await _pool(_ATS_TERMS, 5, async t => add((await fetchList(25, 0, t)).reqs));
      return [...byId.values()];
    });
    return;
  }

  // ── Rostr proxy — dedicated music-industry job board (Niceboard-powered public API) ──
  // Rippling ATS — slug = board name, e.g. "join-the-hipcamp-team". The list endpoint has no
  // descriptions, so fetch each posting's detail (small boards, pooled).
  if (url.pathname === '/proxy/rippling' && req.method === 'GET') {
    await _atsRoute(req, res, 'rippling', async slug => {
      if (!/^[a-z0-9][a-z0-9-]{0,80}$/i.test(slug || '')) return null;
      const base = `https://api.rippling.com/platform/api/ats/v1/board/${slug}/jobs`;
      const r = await fetch(base, { headers: { ..._ATS_UA, Accept: 'application/json' } });
      if (!r.ok) { const e = new Error(`Rippling ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; }
      // Each posting needs its own request, so at most 150 are read. On a bigger board, titles that look like the
      // searched kinds of work go first instead of whatever happens to be listed first.
      const wanted = new RegExp(_ATS_TERMS.join('|').replace(/ /g, '.?'), 'i');
      const list = (await r.json()).filter(j => j && j.uuid && !/talent pool/i.test(j.name || ''))
        .sort((a, b) => wanted.test(b.name || '') - wanted.test(a.name || '')).slice(0, 150);
      const out = [];
      await _pool(list, 6, async j => {
        const d = await (await fetch(`${base}/${j.uuid}`, { headers: { ..._ATS_UA, Accept: 'application/json' } })).json();
        const locs = (d.workLocations && d.workLocations.length ? d.workLocations : [j.workLocation && j.workLocation.label]).filter(Boolean).join(' / ');
        const et = String((d.employmentType && (d.employmentType.label || d.employmentType.id)) || '');
        const pay = d.payRangeDetails ? ' Compensation: ' + JSON.stringify(d.payRangeDetails).replace(/["{}\[\]]/g, ' ') : '';
        out.push({ title: d.name || j.name, url: d.url || j.url, location: locs,
          type: /part/i.test(et) ? 'Part-time' : /contract|intern|temp/i.test(et) ? 'Contract' : 'Full-time',
          department: (d.department && d.department.name) || (j.department && j.department.label) || '', posted_at: d.createdOn ? new Date(d.createdOn).toISOString() : null,
          description: _plain(((d.description && d.description.role) || '') + ' ' + ((d.description && d.description.company) || '')).slice(0, 9000) + pay });
      });
      return out;
    });
    return;
  }

  // Gem job boards — slug = board id, e.g. "littlebird". One call returns every posting with its text.
  if (url.pathname === '/proxy/gem' && req.method === 'GET') {
    await _atsRoute(req, res, 'gem', async slug => {
      if (!/^[a-z0-9][a-z0-9_-]{0,80}$/i.test(slug || '')) return null;
      const r = await fetch(`https://api.gem.com/job_board/v0/${slug}/job_posts/`, { headers: { ..._ATS_UA, Accept: 'application/json' } });
      if (!r.ok) { const e = new Error(`Gem ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; }
      return (await r.json()).filter(j => j && j.title && j.absolute_url).map(j => {
        const loc = (j.location && j.location.name) || '';
        const remote = /remote/i.test(j.location_type || '') && !/remote/i.test(loc);
        const et = String(j.employment_type || '');
        return { title: j.title, url: j.absolute_url, location: remote ? (loc ? `Remote - ${loc}` : 'Remote') : loc,
          type: /part/i.test(et) ? 'Part-time' : /contract|temp|intern/i.test(et) ? 'Contract' : 'Full-time',
          department: (j.departments && j.departments[0] && j.departments[0].name) || '', posted_at: j.first_published_at || j.created_at || null,
          description: String(j.content_plain || _plain(j.content)).replace(/\s+/g, ' ').slice(0, 9000) };
      });
    });
    return;
  }

  // Pinpoint — slug = subdomain, e.g. "arkatechture" (https://arkatechture.pinpointhq.com/postings.json).
  if (url.pathname === '/proxy/pinpoint' && req.method === 'GET') {
    await _atsRoute(req, res, 'pinpoint', async slug => {
      if (!/^[a-z0-9][a-z0-9-]{0,60}$/i.test(slug || '')) return null;
      const r = await fetch(`https://${slug}.pinpointhq.com/postings.json`, { headers: { ..._ATS_UA, Accept: 'application/json' } });
      if (!r.ok) { const e = new Error(`Pinpoint ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; }
      return ((await r.json()).data || []).filter(j => j && j.title && j.path).map(j => {
        const l = j.location || {};
        const remote = /remote/i.test(j.workplace_type || '') || /remote/i.test(l.name || '');
        const place = [l.city, l.province].filter(Boolean).join(', ');
        const et = String(j.employment_type || '');
        return { title: j.title, url: `https://${slug}.pinpointhq.com${j.path}`,
          location: remote ? (place ? `Remote - ${place}` : 'Remote') : (place || l.name || ''),
          type: /part/i.test(et) ? 'Part-time' : /contract|temp|intern|casual/i.test(et) ? 'Contract' : 'Full-time',
          department: (j.job && j.job.department && j.job.department.name) || '',
          description: _plain([j.description, j.key_responsibilities, j.skills_knowledge_expertise, j.benefits].join(' ')).slice(0, 9000) + (j.compensation_visible && j.compensation ? ' Compensation: ' + j.compensation : '') };
      });
    });
    return;
  }

  // JazzHR — slug = subdomain, e.g. "storyteller" (https://storyteller.applytojob.com/apply). The list page has title, link
  // and place; each posting's own page has the text, so the likeliest ones (by title) are read, at most 100.
  if (url.pathname === '/proxy/jazzhr' && req.method === 'GET') {
    await _atsRoute(req, res, 'jazzhr', async slug => {
      if (!/^[a-z0-9][a-z0-9-]{0,60}$/i.test(slug || '')) return null;
      const base = `https://${slug}.applytojob.com`;
      const r = await fetch(`${base}/apply`, { redirect: 'manual', headers: { ..._ATS_UA, Accept: 'text/html' } });
      if (r.status >= 300 && r.status < 400) { const e = new Error('JazzHR board not found'); e.status = 404; throw e; }
      if (!r.ok) { const e = new Error(`JazzHR ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; }
      const html = await r.text(), list = [], seen = new Set();
      for (const chunk of html.split(/<li class="list-group-item"/).slice(1)) {
        const a = chunk.match(/<a[^>]+href="(https:\/\/[a-z0-9-]+\.applytojob\.com\/apply\/[^"]+)"[^>]*>\s*([^<]+?)\s*<\/a>/i);
        if (!a || seen.has(a[1])) continue;
        seen.add(a[1]);
        const loc = chunk.match(/fa-map-marker'><\/i>\s*([^<]*)/i), dept = chunk.match(/fa-(?:sitemap|building)'><\/i>\s*([^<]*)/i);
        list.push({ url: a[1], title: _decode(a[2]), location: loc ? _decode(loc[1]) : '', department: dept ? _decode(dept[1]) : '' });
      }
      const wanted = new RegExp(_ATS_TERMS.join('|').replace(/ /g, '.?'), 'i');
      list.sort((a, b) => wanted.test(b.title) - wanted.test(a.title));
      await _pool(list.slice(0, 100), 6, async j => {
        const d = await fetch(j.url, { headers: { ..._ATS_UA, Accept: 'text/html' } });
        if (!d.ok) return;
        const page = await d.text(), at = page.indexOf('id="job-description"');
        if (at > 0) j.description = _plain(page.slice(at, at + 30000)).slice(0, 9000);
      });
      return list.map(j => ({ title: j.title, url: j.url, location: j.location, type: /part.?time/i.test(j.title + ' ' + j.location) ? 'Part-time' : /contract|intern|temp/i.test(j.title) ? 'Contract' : 'Full-time',
        department: j.department, posted_at: null, description: j.description || '' }));
    });
    return;
  }

  // UKG Pro Recruiting — slug = "TENANT/BOARD-GUID" from the board address, e.g.
  // "GRA1017GRYT/ae441110-89bd-444d-8ad2-b76c7b9db7a9" (https://recruiting.ultipro.com/GRA1017GRYT/JobBoard/ae441110-…).
  if (url.pathname === '/proxy/ukg' && req.method === 'GET') {
    await _atsRoute(req, res, 'ukg', async slug => {
      const m = /^([A-Za-z0-9]{3,24})\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.exec(slug || '');
      if (!m) return null;
      const base = `https://recruiting.ultipro.com/${m[1]}/JobBoard/${m[2]}`;
      const search = async (q, skip) => {
        const r = await fetch(`${base}/JobBoardView/LoadSearchResults`, { method: 'POST', headers: { ..._ATS_UA, 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ opportunitySearch: { Top: 50, Skip: skip, QueryString: q, OrderBy: [{ Value: 'postedDateDesc', PropertyName: 'PostedDate', Ascending: false }],
            Filters: [4, 5, 6].map(f => ({ t: 'TermsSearchFilterDto', fieldName: f, extra: null, values: [] })) },
            matchCriteria: { PreferredJobs: [], Educations: [], LicenseAndCertifications: [], Skills: [], hasNoLicenses: false, SkippedSkills: [] } }) });
        if (!r.ok) { const e = new Error(`UKG ${r.status}`); e.status = r.status === 404 ? 404 : 502; throw e; }
        return r.json();
      };
      const byId = new Map(), add = list => (list || []).forEach(o => o && o.Id && o.Title && byId.set(o.Id, o));
      const first = await search('', 0); add(first.opportunities);
      const total = first.totalCount || 0;
      for (let skip = 50; skip < Math.min(total, 300); skip += 50) add((await search('', skip)).opportunities);
      // A big board is read through the searched kinds of work instead of its first 300 postings.
      if (total > 300) await _pool(_ATS_TERMS, 5, async t => add((await search(t, 0)).opportunities));
      const wanted = new RegExp(_ATS_TERMS.join('|').replace(/ /g, '.?'), 'i');
      const list = [...byId.values()].sort((a, b) => wanted.test(b.Title) - wanted.test(a.Title));
      const text = new Map();
      await _pool(list.slice(0, 80), 6, async o => {
        const d = await fetch(`${base}/OpportunityDetail?opportunityId=${o.Id}`, { headers: { ..._ATS_UA, Accept: 'text/html' } });
        if (!d.ok) return;
        const hit = /"Description":"((?:[^"\\]|\\.)*)"/.exec(await d.text());
        if (hit) text.set(o.Id, _plain(JSON.parse('"' + hit[1] + '"')).slice(0, 9000));
      });
      return list.map(o => {
        const l = (o.Locations && o.Locations[0]) || {}, a = l.Address || {};
        const place = [a.City, a.State && (a.State.Code || a.State.Name)].filter(Boolean).join(', ');
        return { title: o.Title, url: `${base}/OpportunityDetail?opportunityId=${o.Id}`,
          location: o.JobLocationType === 2 ? (place ? `Remote - ${place}` : 'Remote') : o.JobLocationType === 3 ? `Hybrid - ${place}` : place,
          type: o.FullTime === false || /part.?time/i.test(o.Title) ? 'Part-time' : 'Full-time', department: o.JobCategoryName || '',
          posted_at: o.PostedDate || null, description: text.get(o.Id) || String(o.BriefDescription || '').slice(0, 2000) };
      });
    });
    return;
  }

  if (url.pathname === '/proxy/rostr' && req.method === 'GET') {
    const cacheKey = 'rostr:latest';
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    try {
      const rostrUrl = 'https://jobs.rostr.cc/api/jobs?company=all&jobtype=%5B%5D&category=%5B%5D&secondary_category=%5B%5D&tags=%5B%5D&city=%5B%5D&state=%5B%5D&country=%5B%5D&remote_ok=false&remote_only=false&salary_timeframe=&salary_min=&salary_max=&keyword=&custom_fields=%7B%7D&limit=100&page=1&sortby=newest';
      const r = await fetch(rostrUrl, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept': 'application/json',
        }
      });
      const text = await r.text();
      if (r.ok) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── Himalayas proxy — large remote-job aggregator (public API, no auth, no CORS header) ──
  // GET /proxy/himalayas?offset=0  (API caps at 20 results/request regardless of `limit`)
  if (url.pathname === '/proxy/himalayas' && req.method === 'GET') {
    const offset = url.searchParams.get('offset') || '0';
    const cacheKey = `himalayas:${offset}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    try {
      const r = await fetch(`https://himalayas.app/jobs/api?limit=20&offset=${encodeURIComponent(offset)}`, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
          'Accept': 'application/json',
        }
      });
      const text = await r.text();
      if (r.ok) { proxyCache.set(cacheKey, { data: text, ts: Date.now() }); saveProxyCache(); }
      res.writeHead(r.status, { 'Content-Type': 'application/json' }); res.end(text);
    } catch(e) { res.writeHead(502); res.end(JSON.stringify({ error: e.message })); }
    return;
  }

  // ── URL liveness check proxy — HEAD request done server-side so CORS never blocks it ──
  // GET /proxy/check-url?url=<encoded job posting URL>
  if (url.pathname === '/proxy/check-url' && req.method === 'GET') {
    const target = url.searchParams.get('url');
    if (!target) { res.writeHead(400); res.end('Missing url'); return; }
    let targetProtocol;
    try { targetProtocol = new URL(target).protocol; } catch(e) { res.writeHead(400); res.end('Invalid url'); return; }
    if (targetProtocol !== 'http:' && targetProtocol !== 'https:') { res.writeHead(400); res.end('Only http/https urls allowed'); return; }
    const cacheKey = `checkurl:${target}`;
    const cached = proxyCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < 30 * 60 * 1000) { // 30min — status can change fast, shorter than the 6hr default
      res.writeHead(200, { 'Content-Type': 'application/json', 'X-Cache': 'HIT' }); res.end(cached.data); return;
    }
    // Rippling's posting pages answer 403 to any script, so the page can't say whether a job is live. Its board API can:
    // the posting's own record exists (200) or it doesn't (404 = taken down).
    const rp = target.match(/^https:\/\/ats\.rippling\.com\/([a-z0-9][a-z0-9-]{0,80})\/jobs\/([0-9a-f-]{36})(?:[/?#]|$)/i);
    if (rp) {
      try {
        const r = await fetch(`https://api.rippling.com/platform/api/ats/v1/board/${rp[1]}/jobs/${rp[2]}`, { headers: { ..._ATS_UA, Accept: 'application/json' } });
        if (r.status === 404 || r.ok) {
          const data = JSON.stringify({ status: r.ok ? 200 : 404, bodyText: '' });
          proxyCache.set(cacheKey, { data, ts: Date.now() });
          res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(data); return;
        }
      } catch { /* fall through to the page check */ }
    }
    try {
      // GET (not HEAD) so the client can content-check the body — e.g. AI-search-sourced jobs
      // often carry a self-reported "Remote" location that Claude got wrong (no structured API
      // to cross-check against, unlike direct-fetch ATS sources), and "closed" postings often
      // return 200 with a "no longer accepting applications" banner rather than a 404/410.
      // Capped and tag-stripped server-side so the client only gets a small plain-text payload.
      const r = await fetch(target, {
        method: 'GET', redirect: 'follow',
        headers: { 'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36' },
      });
      let bodyText = '';
      if (r.ok) {
        const html = await r.text();
        bodyText = html
          .replace(/<script[\s\S]*?<\/script>/gi, ' ')
          .replace(/<style[\s\S]*?<\/style>/gi, ' ')
          .replace(/<[^>]+>/g, ' ')
          .replace(/&nbsp;/g, ' ').replace(/&#x([0-9a-f]+);/gi, (m, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (m, d) => String.fromCodePoint(+d)).replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
          .replace(/\s+/g, ' ')
          .trim()
          // 6000 was too small in practice -- RemoteOK's page structure puts a huge country-filter
          // dropdown widget (250+ country names) before the real job description in the raw HTML,
          // which consumed the entire 6000-char cap on a real listing tested while building this,
          // truncating mid-word right as the actual content started. 20000 gives real page content
          // a fighting chance on pages with large boilerplate before the useful part.
          .slice(0, 20000);
      }
      // A closed posting on many career sites (Pinpoint, Gem, ...) redirects to the board's home page with a normal 200,
      // which status-only checking reads as "live" (YNAB's closed Pinpoint posting scored 80). Treat a redirect from a
      // specific posting URL to the site root / bare listing page as gone.
      let effStatus = r.status;
      try {
        const fu = new URL(r.url), ou = new URL(target);
        if (r.redirected && ou.pathname.replace(/\/+$/, '') !== '' && /^\/(?:[a-z]{2}(?:-[a-z]{2})?\/?|jobs\/?|careers\/?|opportunities\/?|openings\/?)?$/i.test(fu.pathname)) effStatus = 404;
        // Redirected up to its own board (ats.rippling.com/co/jobs/<id> -> /co/jobs?rr_message=job_not_found), or the
        // new address says the job wasn't found: the posting is gone even though the board page answers 200.
        const op = ou.pathname.replace(/\/+$/, ''), fp = fu.pathname.replace(/\/+$/, '');
        if (r.redirected && fu.host === ou.host && fp.length < op.length && op.startsWith(fp + '/')) effStatus = 404;
        if (r.redirected && /not.?found|no.?longer|expired|closed|error=true/i.test(fu.search)) effStatus = 404;
      } catch { /* keep the real status */ }
      const data = JSON.stringify({ status: effStatus, bodyText });
      proxyCache.set(cacheKey, { data, ts: Date.now() });
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(data);
    } catch(e) {
      // Network-level failure (DNS, timeout, refused) — treat as unknown, not necessarily dead
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ status: null, error: e.message }));
    }
    return;
  }

  // ── Is this copy out of date? ────────────────────────────────────────────
  // Published copies carry version.json (written by the publish step). Compare it with the one on GitHub,
  // at most once a day. No version.json (a development copy) or no network means no notice.
  if (url.pathname === '/api/version' && req.method === 'GET') {
    const outdated = await isOutdated();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ outdated }));
    return;
  }

  // ── Cache management ───────────────────────────────────────────────────────
  // GET    /api/proxy-cache         → stats (size, oldest entry)
  // DELETE /api/proxy-cache         → clear all cached Workday responses
  if (url.pathname === '/api/proxy-cache') {
    if (req.method === 'GET') {
      const now = Date.now();
      const entries = [...proxyCache.entries()].map(([k, v]) => ({
        key: k, ageMin: Math.round((now - v.ts) / 60000),
      }));
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ size: proxyCache.size, ttlHours: CACHE_TTL_MS / 3600000, entries }));
      return;
    }
    if (req.method === 'DELETE') {
      proxyCache.clear();
      saveProxyCache();
      console.log('[proxy-cache] cleared');
      res.writeHead(204); res.end();
      return;
    }
  }

  // ── Storage API ────────────────────────────────────────────────────────────
  // GET  /api/store          → full store object
  // POST /api/store/:key     → write one key
  // DELETE /api/store/:key   → delete one key

  // Open-tab signal: the app POSTs every minute; scripts/morning.mjs GETs it to avoid opening a second tab.
  if (url.pathname === '/api/heartbeat') {
    if (req.method === 'POST') globalThis._lastHeartbeat = Date.now();
    const age = globalThis._lastHeartbeat ? Math.round((Date.now() - globalThis._lastHeartbeat) / 1000) : null;
    res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ ageSec: age })); return;
  }

  if (url.pathname === '/api/store' && req.method === 'GET') {
    const store = readStore();
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify(store));
    return;
  }

  const storeKeyMatch = url.pathname.match(/^\/api\/store\/(.+)$/);
  if (storeKeyMatch) {
    let key;
    try { key = decodeURIComponent(storeKeyMatch[1]); } catch { res.writeHead(400); res.end('Bad key'); return; }
    if (req.method === 'POST') {
      // The body is read first, and the store is read, changed and written back with nothing awaited in between.
      // Reading the store before the body arrived let two overlapping saves start from the same copy, so the
      // second one silently erased the first.
      let body;
      try { body = await readBody(req); } catch { if (!res.writableEnded) { res.writeHead(400); res.end('Upload interrupted'); } return; }
      try {
        const value = JSON.parse(body);
        const store = readStore();
        store[key] = value;
        writeStore(store);
        res.writeHead(204); res.end();
      } catch {
        res.writeHead(400); res.end('Invalid JSON');
      }
      return;
    }

    const store = readStore();

    if (req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(store[key] ?? null)); return;
    }

    if (req.method === 'DELETE') {
      delete store[key];
      writeStore(store);
      res.writeHead(204); res.end();
      return;
    }
  }

  res.writeHead(404); res.end('Not found');
}

setTimeout(backupTracking, 20000).unref();
setInterval(backupTracking, 3600000).unref();

// A request that throws answers 500; it must never take the whole backend down.
const safeHandle = (req, res) => handle(req, res).catch(e => {
  console.warn('[server] request failed:', req.method, req.url?.slice(0, 80), e?.message);
  try { if (!res.headersSent) res.writeHead(500); if (!res.writableEnded) res.end(); } catch {}
});
process.on('unhandledRejection', e => console.warn('[server] unhandled rejection:', e?.message || e));
process.on('uncaughtException', e => console.warn('[server] uncaught exception:', e?.message || e));
http.createServer(safeHandle).listen(PORT, '127.0.0.1', () => {
  console.log(`  ➜  Backend: http://localhost:${PORT}`);
});
http.createServer(safeHandle).on('error', () => {}).listen(PORT, '::1'); // "localhost" may resolve to either

