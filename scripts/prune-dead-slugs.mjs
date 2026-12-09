#!/usr/bin/env node
// Prune confirmed-404 slugs from src/slugs.js.
// Fetches all GH / Lever / Ashby slug URLs in parallel and removes any that
// return 404. Safe to re-run — idempotent, only touches dead entries.
//
// Usage:
//   node scripts/prune-dead-slugs.mjs          # dry run (shows what would be removed)
//   node scripts/prune-dead-slugs.mjs --write   # write changes to src/slugs.js

import { readFileSync, writeFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join } from 'path';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const slugsPath = join(root, 'src/slugs.js');
const DRY_RUN = !process.argv.includes('--write');
const CONCURRENCY = 40;

// ── Parse slug lists from source ─────────────────────────────────────────────

const src = readFileSync(slugsPath, 'utf8');

function extractSlugs(varName) {
  const m = src.match(new RegExp(`export let ${varName}\\s*=\\s*\\[([\\s\\S]*?)\\];`));
  if (!m) return [];
  const entries = [];
  const re = /\[\s*'([^']+)'\s*,\s*'([^']+)'(?:\s*,\s*'([^']*)')?\s*\]/g;
  let match;
  while ((match = re.exec(m[1])) !== null) {
    entries.push({ name: match[1], slug: match[2], ind: match[3] || null });
  }
  return entries;
}

const ghSlugs    = extractSlugs('ghSlugs');
const levSlugs   = extractSlugs('levSlugs');
const ashbySlugs = extractSlugs('ashbySlugs');

console.log(`\nChecking ${ghSlugs.length} GH · ${levSlugs.length} Lever · ${ashbySlugs.length} Ashby slugs…`);

// ── Fetch with bounded concurrency ───────────────────────────────────────────

async function checkAll(items, urlFn) {
  const dead = new Set();
  let i = 0;
  async function worker() {
    while (i < items.length) {
      const { slug } = items[i++];
      try {
        const r = await fetch(urlFn(slug), { signal: AbortSignal.timeout(8000) });
        if (r.status === 404) dead.add(slug);
      } catch { /* network error — don't blacklist */ }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  return dead;
}

const [deadGh, deadLev, deadAshby] = await Promise.all([
  checkAll(ghSlugs,    s => `https://boards-api.greenhouse.io/v1/boards/${s}/jobs`),
  checkAll(levSlugs,   s => `https://api.lever.co/v0/postings/${s}?mode=json`),
  checkAll(ashbySlugs, s => `https://api.ashbyhq.com/posting-api/job-board/${s}`),
]);

console.log(`\nDead: GH ${deadGh.size} · Lever ${deadLev.size} · Ashby ${deadAshby.size}`);

if (deadGh.size) console.log('  GH:    ', [...deadGh].join(', '));
if (deadLev.size) console.log('  Lever: ', [...deadLev].join(', '));
if (deadAshby.size) console.log('  Ashby: ', [...deadAshby].join(', '));

const totalDead = deadGh.size + deadLev.size + deadAshby.size;
if (!totalDead) { console.log('\n✓ All slugs alive — nothing to prune.\n'); process.exit(0); }

// ── Remove dead entries from source ──────────────────────────────────────────

function pruneArray(source, varName, deadSet) {
  if (!deadSet.size) return source;
  // Match each entry line and remove if slug is in deadSet
  return source.replace(
    new RegExp(`(export let ${varName}\\s*=\\s*\\[)([\\s\\S]*?)(\\];)`, 'm'),
    (_, open, body, close) => {
      const pruned = body.replace(
        /\[\s*'([^']+)'\s*,\s*'([^']+)'(?:\s*,\s*'[^']*')?\s*\][ \t]*,?[ \t]*(\/\/[^\n]*)?\n?/g,
        (full, _name, slug) => deadSet.has(slug) ? '' : full
      );
      return open + pruned + close;
    }
  );
}

let updated = src;
updated = pruneArray(updated, 'ghSlugs',    deadGh);
updated = pruneArray(updated, 'levSlugs',   deadLev);
updated = pruneArray(updated, 'ashbySlugs', deadAshby);

if (DRY_RUN) {
  console.log(`\nDry run — ${totalDead} slugs would be removed. Pass --write to apply.\n`);
} else {
  writeFileSync(slugsPath, updated);
  console.log(`\n✓ Pruned ${totalDead} dead slugs from src/slugs.js.\n`);
}
