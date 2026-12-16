// Shared utility functions — cache I/O, text processing, scoring helpers.
// Exported as source of truth; main.js declares these as plain functions for
// backward compatibility during the migration.

// ── HTML escaping ────────────────────────────────────────────────────────────

/**
 * Escape a string for safe insertion into innerHTML. Use this (not stripHtml,
 * which is for display-cleaning trusted-ish text) whenever untrusted data
 * from external ATS APIs or AI search results is interpolated into markup.
 */
export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ── AI cache TTL (14 days in ms) ─────────────────────────────────────────────
export const _AI_CACHE_TTL = 14 * 86400000;

// ── localStorage AI cache ─────────────────────────────────────────────────────

/**
 * Load and auto-prune a JSON cache from localStorage.
 * Entries older than _AI_CACHE_TTL are removed immediately.
 * Returns {} on any parse error.
 */
export function _loadAICache(key) {
  try {
    const raw = JSON.parse(localStorage.getItem(key) || '{}');
    const now = Date.now();
    let pruned = false;
    for (const k of Object.keys(raw)) {
      if (now - (raw[k]._ts || 0) > _AI_CACHE_TTL) { delete raw[k]; pruned = true; }
    }
    if (pruned) try { localStorage.setItem(key, JSON.stringify(raw)); } catch {}
    return raw;
  } catch { return {}; }
}

/**
 * Save a JSON cache to localStorage, keeping the most recent entries. A scan scores ~1,800 jobs, so the cap must sit above
 * that — at 800 every scan re-scored 1,000+ jobs, which cost money and moved scores 10-15 points run to run. If the browser
 * refuses the write (quota), retry with fewer entries rather than losing the whole cache.
 */
export function _saveAICache(key, obj, max = 4000) {
  let entries = Object.entries(obj);
  if (entries.length > max) entries = entries.sort((a, b) => (b[1]._ts || 0) - (a[1]._ts || 0)).slice(0, max);
  for (let n = entries.length; n > 0; n = n > 200 ? Math.floor(n * 0.75) : 0) {
    try { localStorage.setItem(key, JSON.stringify(Object.fromEntries(entries.slice(0, n)))); return; } catch { /* quota — shrink and retry */ }
  }
}

// ── Resume hashing ────────────────────────────────────────────────────────────

/**
 * Fast 32-bit djb2 hash of a string, returned as a base-36 string.
 * Used to detect resume text changes across page loads.
 */
export function resumeHashFn(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) {
    h = ((h << 5) - h) + str.charCodeAt(i);
    h |= 0;
  }
  return h.toString(36);
}

// ── HTML stripping ────────────────────────────────────────────────────────────

/**
 * Strip HTML tags and decode common entities from a string.
 *
 * Fast-paths plain text (no `<` or `&`) to avoid unnecessary regex work.
 * Handles truncated tags (e.g. `<div class="…` cut mid-attribute with no `>`)
 * that survive the normal `/<[^>]+>/g` pass, which would otherwise cause
 * adjacent template `</div>` tags to be consumed as attribute values and
 * break card rendering.
 *
 * Two-pass design:
 *   1. Strip full tags and decode entities.
 *   2. Strip any new full tags and truncated tags that entity-decoding revealed
 *      (e.g. `&lt;p&gt;` → `<p>` after pass 1).
 */
export function stripHtml(html) {
  if (!html) return '';
  const hasHtmlContent =
    /<[a-z\/!]/i.test(html) ||
    /&(?:lt|gt|amp|nbsp|#\d+|#x[0-9a-f]+);/i.test(html);
  if (!hasHtmlContent) return html.replace(/\s+/g, ' ').trim();

  return html
    .replace(/<[^>]+>/g, ' ')
    // Remove truncated tags that have no closing > (cut mid-attribute).
    // [a-z\/] after < prevents matching bare comparison operators like <50.
    .replace(/<[a-z\/][^>]*$/i, ' ')
    .replace(/&mdash;/gi, '—').replace(/&ndash;/gi, '–')
    .replace(/&#8212;/g, '—').replace(/&#8211;/g, '–')
    .replace(/&amp;/gi, '&').replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&nbsp;/gi, ' ').replace(/&quot;/gi, '"').replace(/&apos;/gi, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n)))
    // Second pass — strip tags and truncated tags revealed by entity-decoding
    .replace(/<[^>]+>/g, ' ')
    .replace(/<[a-z\/][^>]*$/i, ' ')
    .replace(/\s+/g, ' ').trim();
}

// ── Salary parsing ────────────────────────────────────────────────────────────

/**
 * Extract a salary range from free-form job posting text.
 *
 * Handles formats like:
 *   "$196,000 to $245,000"
 *   "$120k–$160k"
 *   "$150,000.00 and up to $200,000.00"
 *
 * Returns `{ salary_min, salary_max, salary_note }` or `{}` if no match.
 */
export function parseSalaryFromText(fullText) {
  if (!fullText) return {};
  // Decode HTML entities that survive tag-stripping (GH uses &mdash; between figures)
  const text = fullText
    .replace(/&mdash;/gi, '—').replace(/&ndash;/gi, '–')
    .replace(/&#8212;/g, '—').replace(/&#8211;/g, '–')
    .replace(/&amp;/gi, '&').replace(/&nbsp;/gi, ' ');
  const salRe = /\$\s*(\d{2,3}(?:,\d{3})?(?:\.\d+)?)\s*[kK]?\s*(?:[-–—\/]|(?:and\s+)?up\s+to|to)\s*\$?\s*(\d{2,3}(?:,\d{3})?(?:\.\d+)?)\s*[kK]?/gi;
  // A posting can list several ranges (pay bands by location tier, or one per level). Evaluate every one and report the range with
  // the highest maximum — the salary filter drops a job only when even its best band is under your floor, so a lowest-tier band that
  // happens to come first can no longer sink the job.
  const cands = [];
  for (const m of text.matchAll(salRe)) {
    // Text right after the range decides what the numbers are: "$50-$100 million" is funding, not pay, and
    // "$45.50-$60.25 per hour" is hourly (previously read as $45k-$60k, so a $70-80/hr role looked like $70k).
    const after = text.slice(m.index + m[0].length, m.index + m[0].length + 24);
    if (/^\s*(?:million|billion|mm\b|bn\b|m\b|b\b)/i.test(after)) continue;
    const hourly = /^\s*(?:\/\s*h(?:ou)?r|per\s+hour|an\s+hour|hourly|\/\s*hour|p\.?h\.?\b)/i.test(after);
    if (hourly) {
      const h1 = parseFloat(m[1].replace(/,/g, '')), h2 = parseFloat(m[2].replace(/,/g, ''));
      if (h1 < 8 || h2 < h1 || h2 > 500) continue;
      cands.push({ salary_min: Math.round(h1 * 2080), salary_max: Math.round(h2 * 2080), salary_note: 'listed in posting (hourly × 2080)' });
      continue;
    }
    // "$50-$150" (a fee, or a rate without "per hour") is not $50k-$150k: two small bare numbers need a k.
    const small = x => parseInt(x.replace(/,/g, ''), 10) < 1000;
    if (small(m[1]) && small(m[2]) && !/k/i.test(m[0] + after.slice(0, 2))) continue;
    const parseK = x => { const n = parseInt(x.replace(/,/g, '')); return n < 1000 ? n * 1000 : n; };
    const mn = parseK(m[1]), mx = parseK(m[2]);
    if (mn < 30000 || mx < mn || mx > 1500000) continue;
    cands.push({ salary_min: mn, salary_max: mx, salary_note: 'listed in posting' });
  }
  if (!cands.length) return {};
  return cands.reduce((best, c) => (c.salary_max > best.salary_max ? c : best));
}

// ── Description keyword scoring ───────────────────────────────────────────────

/**
 * Score a job description against a keyword set from the user's resume analysis.
 *
 * `keywords` has three tiers: `strong` (+3 each, cap 3), `good` (+1 each, cap 3),
 * `poor` (−2 each, cap 3). No amplification multiplier — the −2 per poor keyword
 * is already a sufficient misfit signal.
 *
 * A description that is substantive (>500 chars) but contains zero domain
 * vocabulary (no strong/good hits) receives an additional −3 penalty.
 *
 * Returns an integer in [−9, 9].
 */
export function getDescriptionScore(desc, keywords) {
  if (!desc || !keywords) return 0;
  const d = desc.toLowerCase();
  let strongHits = 0, goodHits = 0, poorHits = 0;
  for (const t of (keywords.strong || [])) { if (d.includes(t.toLowerCase())) strongHits++; }
  for (const t of (keywords.good   || [])) { if (d.includes(t.toLowerCase())) goodHits++;  }
  for (const t of (keywords.poor   || [])) { if (d.includes(t.toLowerCase())) poorHits++;  }
  const rawScore =
    Math.min(3, strongHits) * 3 +
    Math.min(3, goodHits)   * 1 -
    Math.min(3, poorHits)   * 2;
  const noDomainVocab =
    strongHits === 0 && goodHits === 0 &&
    desc.length > 500 && (keywords.poor || []).length > 0;
  return Math.round(Math.max(-9, Math.min(12, noDomainVocab ? rawScore - 3 : rawScore)));
}
