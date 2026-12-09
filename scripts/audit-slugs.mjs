#!/usr/bin/env node
// Audit all slug lists against industry regexes.
// Run: node scripts/audit-slugs.mjs
// Reports companies that fall to Tech-fallback(8) — the unclassified bucket.

import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

// ── Load industry patterns (inline to avoid browser-module import issues) ──────
const industryData = readFileSync(join(root, 'src/industry-data.js'), 'utf8');

function extractRegex(src, name) {
  const m = src.match(new RegExp(`export const ${name}\\s*=\\s*(/(?:[^/\\\\]|\\\\[\\s\\S])*?/[gimsuy]*);`));
  if (!m) throw new Error(`Could not extract ${name}`);
  const [, re] = m[1].match(/^(.*?)\/([gimsuy]*)$/s);
  return new RegExp(re.slice(1), m[1].split('/').pop());
}

const _musicCos           = extractRegex(industryData, '_musicCos');
const _gamingCos          = extractRegex(industryData, '_gamingCos');
const _sportsCos          = extractRegex(industryData, '_sportsCos');
const _entertainmentCos   = extractRegex(industryData, '_entertainmentCos');
const _aiMlCos            = extractRegex(industryData, '_aiMlCos');
const _searchDiscoveryCos = extractRegex(industryData, '_searchDiscoveryCos');
const _publishingCos      = extractRegex(industryData, '_publishingCos');
const _civicNonprofitCos  = extractRegex(industryData, '_civicNonprofitCos');
const _languageCos        = extractRegex(industryData, '_languageCos');
const _edTechCos          = extractRegex(industryData, '_edTechCos');
const _legalTechCos       = extractRegex(industryData, '_legalTechCos');
const _financialDataCos   = extractRegex(industryData, '_financialDataCos');
const _foodCos            = extractRegex(industryData, '_foodCos');
const _universityCos      = extractRegex(industryData, '_universityCos');
const _tier1Cos           = extractRegex(industryData, '_tier1Cos');
const _musicKeywords      = extractRegex(industryData, '_musicKeywords');
const _gamingKeywords     = extractRegex(industryData, '_gamingKeywords');
const _sportsKeywords     = extractRegex(industryData, '_sportsKeywords');
const _entertainmentKeywords = extractRegex(industryData, '_entertainmentKeywords');

const IND_RANK_SCORES = [20, 17, 15, 13, 12, 11, 10, 9];
const scoreByRank = r => IND_RANK_SCORES[Math.min(r, IND_RANK_SCORES.length - 1)];

const classifiers = [
  ['Music',             co => _musicCos.test(co)           || _musicKeywords.test(co)],
  ['Gaming',            co => _gamingCos.test(co)          || _gamingKeywords.test(co)],
  ['Sports',            co => _sportsCos.test(co)          || _sportsKeywords.test(co)],
  ['Entertainment',     co => _entertainmentCos.test(co)   || _entertainmentKeywords.test(co)],
  ['AI / ML',           co => _aiMlCos.test(co)],
  ['Search & Discovery',co => _searchDiscoveryCos.test(co)],
  ['Publishing',        co => _publishingCos.test(co)],
  ['Nonprofit',         co => _civicNonprofitCos.test(co)],
  ['Language',          co => _languageCos.test(co)],
  ['EdTech',            co => _edTechCos.test(co)],
  ['Legal Tech',        co => _legalTechCos.test(co)],
  ['Financial Data',    co => _financialDataCos.test(co)],
  ['Food/Media',        co => _foodCos.test(co)],
  ['University',        co => _universityCos.test(co)],
];

function classify(name) {
  for (let i = 0; i < classifiers.length; i++) {
    const [label, fn] = classifiers[i];
    if (fn(name)) return { label, score: scoreByRank(i), tier: _tier1Cos.test(name) ? 'tier1' : scoreByRank(i) >= 14 ? 'tier2' : 'tier3' };
  }
  if (_tier1Cos.test(name)) return { label: 'Tech', score: 12, tier: 'tier1' };
  return { label: 'Tech', score: 8, tier: 'tier3' };
}

// ── Parse slug lists ──────────────────────────────────────────────────────────
const slugSrc = readFileSync(join(root, 'src/slugs.js'), 'utf8');

function extractSlugs(src, varName) {
  const m = src.match(new RegExp(`export let ${varName}\\s*=\\s*\\[([\\s\\S]*?)\\];`));
  if (!m) return [];
  const entries = [];
  const re = /\[\s*'([^']+)'\s*,\s*'([^']+)'(?:\s*,\s*'([^']*)')?\s*\]/g;
  let match;
  while ((match = re.exec(m[1])) !== null) {
    entries.push({ name: match[1], slug: match[2], annotated: match[3] || null });
  }
  return entries;
}

const lists = {
  GH:    extractSlugs(slugSrc, 'ghSlugs'),
  Lever: extractSlugs(slugSrc, 'levSlugs'),
  Ashby: extractSlugs(slugSrc, 'ashbySlugs'),
};

// ── Run audit ─────────────────────────────────────────────────────────────────
const results = { fallthrough: [], classified: [], tier1: [] };
const seen = new Set();

for (const [ats, entries] of Object.entries(lists)) {
  for (const { name, slug, annotated } of entries) {
    if (seen.has(name)) continue;
    seen.add(name);
    // Annotation wins over regex; only fall through to regex when no annotation
    const reClass = classify(name);
    const effectiveLabel = annotated || reClass.label;
    const effectiveScore = annotated
      ? scoreByRank(classifiers.findIndex(([l]) => l === annotated))
      : reClass.score;
    if (!annotated && reClass.label === 'Tech' && reClass.tier === 'tier3') {
      results.fallthrough.push({ name, slug, ats });
    } else if (!annotated && reClass.tier === 'tier1') {
      results.tier1.push({ name, label: effectiveLabel, score: effectiveScore, ats });
    } else {
      const via = annotated && reClass.label !== annotated ? ` [annotation; regex→${reClass.label}]` : '';
      results.classified.push({ name, label: effectiveLabel, score: effectiveScore, ats, via });
    }
  }
}

// Sort fallthrough by name for readability
results.fallthrough.sort((a, b) => a.name.localeCompare(b.name));

// ── Report ────────────────────────────────────────────────────────────────────
const total = seen.size;
console.log(`\n${'='.repeat(70)}`);
console.log(`SLUG INDUSTRY AUDIT — ${total} unique companies across GH/Lever/Ashby`);
console.log('='.repeat(70));

console.log(`\n✓ CLASSIFIED (${results.classified.length + results.tier1.length}/${total}):`);
const byLabel = {};
for (const { label } of [...results.classified, ...results.tier1]) {
  byLabel[label] = (byLabel[label] || 0) + 1;
}
for (const [label, count] of Object.entries(byLabel).sort((a,b) => b[1]-a[1])) {
  console.log(`  ${label.padEnd(20)} ${count}`);
}

console.log(`\n✗ TECH FALLBACK — 8/100 industry score (${results.fallthrough.length}/${total}):`);
console.log('  These companies need either a regex entry in industry-data.js or a');
console.log('  slug annotation [name, slug, industry] in slugs.js.\n');
for (const { name, slug, ats } of results.fallthrough) {
  console.log(`  ${name.padEnd(35)} (${ats}, ${slug})`);
}

console.log(`\n${'='.repeat(70)}\n`);
