// main.js — Job Finder application entry point
//
// Data modules are the source of truth for all constants; this file re-declares
// them as plain globals so the existing code body continues to work without changes.
// HTML onclick= attributes call window.xxx — all public functions are exported
// to window at the bottom of this file.
//
// To build a single deployable HTML: npm run build
// To run in dev with hot-reload:      npm run dev

// Slug arrays — imported with aliases so we can spread into mutable let copies.
// The let copies are needed because loadCustomSlugs() mutates them with .push().
// To add/remove companies, edit slugs.js — the changes flow through automatically.
import {
  ghSlugs         as _ghSlugsBase,
  levSlugs        as _levSlugsBase,
  ashbySlugs      as _ashbySlugsBase,
  workableSlugs   as _workableSlugsBase,
  teamtailorSlugs as _teamtailorSlugsBase,
  eightfoldSlugs  as _eightfoldSlugsBase,
  icimsSlugs      as _icimsSlugsBase,
  jibeSlugs       as _jibeSlugsBase,
  successfactorsSlugs as _successfactorsSlugsBase,
  oracleSlugs     as _oracleSlugsBase,
  ripplingSlugs   as _ripplingSlugsBase,
  gemSlugs        as _gemSlugsBase,
  pinpointSlugs   as _pinpointSlugsBase,
  jazzhrSlugs     as _jazzhrSlugsBase,
  ukgSlugs        as _ukgSlugsBase,
  recruiteeSlugs  as _recruiteeSlugsBase,
  srSlugs         as _srSlugsBase,
  personiSlugs    as _personiSlugsBase,
  workdaySlugs    as _workdaySlugsBase,
  bamboohrSlugs   as _bamboohrSlugsBase,
  breezyhrSlugs   as _breezyhrSlugsBase,
  INDUSTRY_GROUPS,
} from './slugs.js';

import {
  _tier1Cos,
  _industryRegexMap,
  INDUSTRY_PRIORITY_DEFAULTS, _IND_RANK_SCORES, INDUSTRY_SUGGESTIONS
} from './industry-data.js';

import {
  _inOfficeRe, inOfficeRequired, _nonUsRe, descSaysNonUS, _LOC_NONUS, _LOC_UKEU, _expandLocCountryCode
} from './location-data.js';

import {
  _AI_CACHE_TTL,
  _loadAICache, _saveAICache,
  resumeHashFn, stripHtml, escapeHtml,
  parseSalaryFromText, getDescriptionScore
} from './utils.js';

// Backend proxy: the port after the UI's (4173 -> 4174 by default; JF_UI_PORT / JF_PORT can move both).
const BACKEND = `http://localhost:${location.port ? Number(location.port) + 1 : 4174}`;

// ── Owner build vs. general mode ──────────────────────────────────────────────
// The owner's copy carries rules hand-tuned to one person's job search (their career track, home metro, scoring
// guidance). A shared copy runs in general mode: everything comes from the user's own settings and profile instead.
// Regions between "#owner" / "#end-owner" markers are removed by scripts/export-public.mjs when publishing.
let OWNER_BUILD = false;
const _ownerMods = import.meta.glob('./owner.local.js', { eager: true });
const OWNER = Object.values(_ownerMods)[0]?.default || null;
// localStorage jf_general_mode=1 lets the owner preview general mode without editing code.
const TUNED = OWNER_BUILD && !!OWNER && localStorage.getItem('jf_general_mode') !== '1';

// Things the user never wants to see. In tuned mode every exclusion is on (the owner's rules); in general mode
// they come from the setup wizard / Search Preferences checkboxes.
const EXCLUSION_OPTIONS = [
  ['engineering', 'Software / ML / data engineering'],
  ['coding',      'Roles that require writing code (Python, R, etc.)'],
  ['design',      'Design (UX, product, visual)'],
  ['sales',       'Sales (quota-carrying)'],
  ['people-mgmt', 'Managing a team (people manager)'],
  ['pm',          'Product management, unless I have PM experience'],
  ['exec',        'Director / VP / executive'],
  ['intern',      'Internships'],
  ['hr-recruit',  'HR & recruiting'],
  ['finance',     'Finance & accounting'],
  ['hardware',    'Hardware, manufacturing & supply chain'],
  ['gov',         'Defense & government'],
  ['clinical',    'Clinical / healthcare delivery'],
  ['crypto',      'Crypto / web3 companies'],
  ['gambling',    'Sports betting & gambling companies'],
];
const _EXCL_DEFAULT = ['intern', 'exec'];
function getExclusions() {
  try { const s = JSON.parse(localStorage.getItem('jf_exclusions') || 'null'); if (Array.isArray(s)) return new Set(s); } catch {}
  return new Set(_EXCL_DEFAULT);
}
function excl(key) { return TUNED || getExclusions().has(key); }
// ATS title filter for general mode, assembled from the user's exclusions (tuned mode uses the owner's fixed list).
const _EXCL_TITLE_RE = {
  engineering: String.raw`software.eng|machine.learn.eng|ml.eng|data.eng|backend|frontend|full.?stack|platform.eng|infrastructure.eng|devops|site.reliab|research.eng|research.sci|applied.sci|swe\b|sde\b|mle\b|\bqa\b.{0,10}eng|test.{0,6}eng|automation.eng|systems.eng|reliability.eng|\b(staff|senior|principal|sr\.?|lead|associate)\s+engineer\b(?!.{0,20}quality)|\bsdet\b|firmware|embedded\s+(software|systems|linux|firmware|eng)`,
  design: String.raw`\b(product|ux|ui|visual|graphic|brand|interaction|industrial|motion)\s+designer\b|ux.res|user.res`,
  'people-mgmt': String.raw`\bengineering\s+manager\b|machine[\s-]?learning\s+manager|data[\s-]?science\s+manager`,
  exec: String.raw`\bvp\b|vice.president|\bchief\b.{0,20}officer|\bc[etof]o\b`,
  intern: String.raw`\bintern(?:ship)?\b|\bco-?op\b`,
  gov: String.raw`\bdefense\b|\bhomeland\b|\bpublic[\s-]sector\b|\bgovernment\b|\bclearance\b|\bdod\b`,
  clinical: String.raw`\bclinical\b|\bmedical\s+(record|cod|billing|terminol)|\behr\b|\bemr\b|\bpharmaco|\bnurse\b|\brn\b`,
  hardware: String.raw`supplier\s+quality|manufactur|\bmechanical\b|\belectrical\s+eng|\bsilicon\b|\basic\b|semiconductor|\bpcb\b|\brtl\b|supply\s+chain|procurement|\bwarehouse|\blogistics\b|\bfacilities\b`,
  finance: String.raw`financial\s+analyst|revenue\s+analyst|\bpayroll\b|\baccountant\b|\baccounting\b|\bcontroller\b|\btax\b`,
  'hr-recruit': String.raw`people\s+(operations|partner|business\s+partner|ops)|human\s+resources|\bhr\b|talent\s+(acquisition|partner|management)|\brecruit(er|ing|ment)\b`,
  sales: String.raw`\baccount\s+executive\b|\bsales\s+(rep|representative|development|executive)\b|\b[bs]dr\b`,
};
function buildExcludeRe() {
  const parts = [String.raw`(call|contact)\s+cent(er|re)`];
  if (!getEmpTypes().part) parts.push(String.raw`part.?time|\(part`);
  for (const [k, re] of Object.entries(_EXCL_TITLE_RE)) if (getExclusions().has(k)) parts.push(re);
  return new RegExp(parts.join('|'), 'i');
}
function toggleExclusion(key, on) {
  const s = getExclusions();
  if (on) s.add(key); else s.delete(key);
  localStorage.setItem('jf_exclusions', JSON.stringify([...s]));
}
function renderExclusionBoxes(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const s = getExclusions();
  el.innerHTML = EXCLUSION_OPTIONS.map(([k, label]) =>
    `<label class="wiz-ind"><input type="checkbox" ${s.has(k) ? 'checked' : ''} onchange="toggleExclusion('${k}', this.checked)"> ${escapeHtml(label)}</label>`).join('');
}

// Home area: where hybrid / on-site jobs are acceptable. Tuned mode uses the owner's metro list.
const _NEVER = /(?!)/;
let _homeReCache = null, _homeReKey = null;
function getHomeArea() { return (localStorage.getItem('jf_home_area') || '').trim(); }
function getHomeRe() {
  if (TUNED && OWNER?.homeRe) return OWNER.homeRe;
  const raw = getHomeArea();
  if (raw === _homeReKey && _homeReCache) return _homeReCache;
  // "Chicago, IL; Evanston, Oak Park" -> city names only (state codes like "IL" would match far too much)
  const parts = raw.split(/[;,\n]+/).map(s => s.trim()).filter(s => s.length >= 3 && !/^[A-Z]{2}$/.test(s));
  const esc = parts.map(p => p.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s*'));
  _homeReKey = raw;
  _homeReCache = esc.length ? new RegExp('\\b(?:' + esc.join('|') + ')\\b', 'i') : _NEVER;
  return _homeReCache;
}
function getHomeLabel() { return TUNED && OWNER?.homeLabel ? OWNER.homeLabel : (getHomeArea().split(/[;\n]/)[0].trim() || ''); }
// Home time zone for remote roles: 'eastern' | 'central' | 'mountain' | 'pacific' | 'any'
function getHomeTz() { return TUNED ? 'eastern' : (localStorage.getItem('jf_home_tz') || 'any'); }
const _TZ_WORDS = {
  eastern:  /\b(est|edt|et)\b|eastern(?!\s*europe)|east.?coast/,
  central:  /\b(cst|cdt|ct)\b|central(?!\s*(europe|america|asia))/,
  mountain: /\b(mst|mdt|mt)\b|mountain/,
  pacific:  /\b(pst|pdt|pt)\b|pacific|west.?coast/,
};
// True when a remote location string names a US time zone other than the user's own.
function remoteWrongTz(loc) {
  const tz = getHomeTz();
  if (tz === 'any') return false;
  return Object.entries(_TZ_WORDS).some(([k, re]) => k !== tz && re.test(loc)) && !_TZ_WORDS[tz].test(loc);
}
function remoteHomeTz(loc) { const tz = getHomeTz(); return tz !== 'any' && _TZ_WORDS[tz].test(loc); }
function describeLocationPref() {
  const v = (document.getElementById('location')?.value || '').trim();
  if (TUNED) return v;
  const home = getHomeLabel(), tz = getHomeTz();
  return v + (home ? ' — home area: ' + home : '') + (tz !== 'any' ? ' — time zone: ' + tz : '');
}
function saveHomePrefs() {
  const a = document.getElementById('homeArea'), z = document.getElementById('homeTz');
  if (a) localStorage.setItem('jf_home_area', a.value.trim());
  if (z) localStorage.setItem('jf_home_tz', z.value);
  _homeReCache = null;
  if (typeof renderFilterChips === 'function') renderFilterChips();
}
function loadHomePrefs() {
  const a = document.getElementById('homeArea'), z = document.getElementById('homeTz');
  if (a) a.value = getHomeArea();
  if (z) z.value = localStorage.getItem('jf_home_tz') || 'any';
  const box = document.getElementById('generalPrefs');
  if (box) box.style.display = TUNED ? 'none' : '';
  renderExclusionBoxes('exclusionBoxes');
}

// Target titles pulled from the user's search profile ("PERFECT titles: a, b ..." / "STRONG titles: ...").
// General mode uses these for the ATS title filter and role-fit scoring.
let _profTitlesCache = null, _profTitlesKey = null;
function getProfileTitles() {
  const s = localStorage.getItem('jf_profile_summary') || '';
  if (s === _profTitlesKey && _profTitlesCache) return _profTitlesCache;
  const grab = label => {
    const m = s.match(new RegExp(label + '[^:\\n]*:\\s*([^\\n]+)', 'i'));
    if (!m) return [];
    // stop at the next label or sentence ("... Lead. STRONG titles: ...")
    const seg = m[1].split(/\b(?:PERFECT|STRONG|ADJACENT|Non-fits?|NOT a fit|Skills?)\b|\.\s+(?=[A-Z])|\.\s*$/)[0];
    return seg.replace(/\(.*?\)/g, '').replace(/—.*$/, '').split(/[,;]|\bor\b/)
      .map(x => x.replace(/\b(senior|sr\.?|staff|principal|lead|junior|jr\.?|associate|including|levels?|at)\b/gi, '').replace(/[^a-z0-9&/+ -]/gi, ' ').replace(/\s+/g, ' ').trim().toLowerCase())
      .filter(x => x.length >= 3 && x.split(' ').length <= 5)
      // "data/content quality analyst" -> "data quality analyst", "content quality analyst"
      .flatMap(x => x.split(' ').reduce((acc, w) => acc.flatMap(a => w.split('/').filter(Boolean).map(o => (a ? a + ' ' : '') + o)), ['']))
      .filter((x, i, a) => a.indexOf(x) === i);
  };
  _profTitlesKey = s;
  _profTitlesCache = { perfect: grab('PERFECT'), strong: grab('STRONG'), adjacent: grab('ADJACENT') };
  return _profTitlesCache;
}
const _titleListRe = list => list.length
  ? new RegExp(list.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/[\s/-]+/g, '.{0,3}')).join('|'), 'i')
  : null;

// ── localStorage cache keys ───────────────────────────────────────────────────
const _HAIKU_KEY = 'jf_haiku_cache';
const _LOC_KEY   = 'jf_loc_cache';

// ── Industry scoring helper (uses _IND_RANK_SCORES from industry-data.js) ────
function industryScoreByRank(rank) { return _IND_RANK_SCORES[Math.min(rank, _IND_RANK_SCORES.length - 1)]; }

// ── Role presets — kwRe + label for each search persona ──────────────────────
const ROLE_PRESETS = {
  'content-ops': {
    label: 'Content Ops / Data Quality',
    kwRe: /safeguard|enforcement.{0,3}(anal|lead|spec)|model.policy|product.policy|\binsights?\b|(community|competitive|customer|market|narrative|client).intelligence|measurement.(succ|sci|anal)|\bai.{0,3}(programs?|operations?|ops|automation|analyst)\b|automation.anal|product.op(s|eration)|trust.{1,5}safety|data.op(s|eration)|analyst.{0,40}\b(analytics|insights)\b|analytics.{1,5}insights|quality|curation|curator\b|content.op|llm|ai.eval|personali|recommendation|metadata|annotat|labeling|ontology|trust.and.safety|catalog|data.anal|product.anal|product.qual|program.manag|operations.manag|ops.manag|search.qual|relevance.anal|relevance.spec|relevance.eng|search.relev|taxonomy|knowledge.graph|editorial|content.integr|content.policy|integrity.anal|eval.spec|insights.manag|insights.{1,20}anal|consumer.insight|product.insight|market.insight|audience.insight|search.engine|information.arch|discovery.qual|feed.qual|ranking.qual|experimentation.anal|ab.test|ai.train|ai.quality|ai.govern|responsible.ai|knowledge.manag|content.review|data.ops|digital.op|curatorial|eval.lead|rlhf|moderat|playlist|data.govern|data.steward|evaluat|classif|red.team|fact.check|quality.assur|rights.manag|locali|transcri|ground.truth|benchmark|product.manag|content.lead|content.spec|content.coord|search.spec|knowledge.base|data.catalog|content.audit|content.strat|model.eval|safety.eval|ai.safety|data.observ|content.mod|semantic.search|rerank|vector.search|intent.classif|data.valid|content.anal|dataset.manag|music.metadata|music.data|audio.metadata|media.metadata|music.catalog|audio.catalog|media.catalog|corpus|content.discover|search.operations|data.tagging|nlp.anal|nlp.spec|nlp.qual|product.ops|signal.qual|feature.qual|ml.qual|ai.content|human.eval|human.feedback|label.qual|label.manag|data.enrichment|data.integr|data.hygiene|content.classif|asset.manag|digital.asset|content.perform|performance.anal|performance.strateg|content.impact|copyright.anal|rights.anal|royalt|\ba\s*&\s*r\b|\bjudge\b|rubric|inter.annotator|analytics.engineer|\bevals?\s+(ops|operations|lead|manager|analyst|specialist|program)|human.data|ai.tutor/i,
  },
  'editorial': {
    label: 'Editorial / Writing',
    kwRe: /\beditor\b|editorial|staff.writer|copy.editor|senior.writer|associate.editor|content.writer|content.strateg|managing.editor|production.editor|acquisitions.editor|book.editor|manuscript|content.creator|journalist|reporter|author|content.coord|content.manag|content.lead|content.spec|content.prod|content.develop|blog|newsletter|communications.manag|copywrite|proofreading|brand.content|script|narrat|editorial.direct|creative.direct|creative.strateg|audience.develop|membership|subscriber|digital.content|web.content|multimedia|content.market|curation|curator|programming|playlist|features.editor|deputy.editor|cultural.editor|arts.editor|music.editor|podcast.produc|audio.produc/i,
  },
  'data-science': {
    label: 'Data Science / Analytics',
    kwRe: /safeguard|enforcement.{0,3}(anal|lead|spec)|model.policy|product.policy|\binsights?\b|(community|competitive|customer|market|narrative|client).intelligence|measurement.(succ|sci|anal)|\bai.{0,3}(programs?|operations?|ops|automation|analyst)\b|automation.anal|product.op(s|eration)|analyst.{0,40}\b(analytics|insights)\b|analytics.{1,5}insights|data.op(s|eration)|data.sci|data.anal|business.anal|product.anal|analytics.eng|bi.anal|intelligence.anal|insights.{1,20}anal|consumer.insight|market.insight|audience.insight|growth.anal|revenue.anal|financial.anal|ops.anal|customer.anal|experimentation.anal|ab.test|a\/b.test|statistical.anal|quant.anal|data.visual|analytics.manag|analytics.lead|head.of.data|data.manag|data.strateg|predictive.anal|behavioral.anal|performance.anal|measurement.anal|attribution.anal|research.anal|quantitative.res|risk.anal|fraud.anal|data.sci.manag|analytics.dir|data.platform.anal|data.report|reporting.anal|kpi|dashboard|sql.anal|python.anal|ml.anal|machine.learn.anal|data.model|feature.engineer|analytics.engineer|\bevals?\s+(ops|operations|lead|manager|analyst|specialist|program)|human.data|ai.tutor/i,
  },
  'product': {
    label: 'Product Management',
    kwRe: /product.manag|product.owner|program.manag|technical.program|product.ops|product.strateg|product.lead|product.direct|head.of.product|vp.product|product.market|product.partner|product.specialist|product.coord|product.anal|growth.product|platform.product|consumer.product|enterprise.product|b2b.product|mobile.product|api.product|data.product|product.design(?!er)|product.develop|product.delivery|product.enablement|product.operation|product.experience|product.insight|product.research|product.launch|product.roadmap|product.manag.manag/i,
  },
  'trust-safety': {
    label: 'Trust & Safety',
    kwRe: /trust.and.safety|trust.&.safety|t&s\b|content.mod|content.moderat|content.review|content.policy|content.integr|safety.anal|safety.spec|safety.eval|safety.reviewer|policy.anal|policy.spec|integrity.anal|harmful.content|misinformation|disinformat|counter.terrorism|cvei|hate.speech|spam.detect|abuse.detect|fraud.detect|risk.anal|risk.ops|platform.trust|community.health|community.safety|dsac\b|operations.manag|review.lead|review.qual|quality.rater|search.quality|ai.safety|responsible.ai|red.team|trust.ops|safety.ops|content.enforce|policy.enforce|moderation.lead/i,
  },
  'design': {
    label: 'Design / UX',
    kwRe: /designer|\bdesign\b|\bux\b|\bui\b|user.research|ux.research|content.design|interaction|visual|brand.design|design.system|prototyp/i,
  },
  'engineering': {
    label: 'Software Engineering',
    kwRe: /engineer|developer|\bswe\b|\bsde\b|software|backend|frontend|front.end|full.?stack|devops|\bsre\b|site.reliab|platform|infrastructure|mobile|\bios\b|android|machine.learn|\bml\b|data.eng/i,
  },
  'marketing': {
    label: 'Marketing / Growth',
    kwRe: /marketing|growth|brand|content.market|lifecycle|crm|seo|sem|social.media|communications|\bpr\b|public.relations|community|demand.gen|campaign|partnership/i,
  },
  'my-profile': {
    label: 'My profile titles',
    get kwRe() {
      const pt = getProfileTitles();
      return _titleListRe([...pt.perfect, ...pt.strong, ...pt.adjacent]) || /./;
    },
  },
};

function getActiveRolePresets() {
  try {
    const stored = JSON.parse(localStorage.getItem('jf_role_presets') || 'null');
    if (Array.isArray(stored) && stored.length) return stored;
  } catch {}
  // fallback: migrate legacy single-key
  const legacy = localStorage.getItem('jf_role_preset');
  return [legacy && ROLE_PRESETS[legacy] ? legacy : (TUNED ? 'content-ops' : 'my-profile')];
}

function getActiveRolePreset() {
  const keys = getActiveRolePresets();
  let base;
  if (keys.length === 1) base = { key: keys[0], ...ROLE_PRESETS[keys[0]] };
  else {
    // Union all selected kwRe sources into one pattern
    const combined = keys.map(k => (ROLE_PRESETS[k]?.kwRe || ROLE_PRESETS['content-ops'].kwRe).source).join('|');
    base = { key: keys.join('+'), kwRe: new RegExp(combined, 'i') };
  }
  // Titles added from "Find titles I'm missing" widen the filter whichever presets are on.
  const a = getAddedTitles(), extra = _titleListRe([...a.strong, ...a.good]);
  return extra ? { ...base, kwRe: new RegExp((base.kwRe || /./).source + '|' + extra.source, 'i') } : base;
}

// ── Titles you might be missing ─────────────────────────────────────────────
// Each scan counts the titles the role filter turned away; on request Claude reads the most
// common ones against the search profile and suggests groups to add. Nothing is added unticked.
let _addedRaw = null, _addedCache = null, _addedRe = {};
function getAddedTitles() {
  const raw = localStorage.getItem('jf_added_titles');
  if (raw === _addedRaw && _addedCache) return { strong: [..._addedCache.strong], good: [..._addedCache.good] };
  let a = null; try { a = JSON.parse(raw || 'null'); } catch {}
  _addedRaw = raw; _addedRe = {};
  _addedCache = (a && Array.isArray(a.strong) && Array.isArray(a.good)) ? a : { strong: [], good: [] };
  return { strong: [..._addedCache.strong], good: [..._addedCache.good] };
}
// Scoring runs per job, so the regexes are built once per change.
// True when a title contains a phrase the user added themselves (ticked or typed). Those override built-in exclusions.
const _isUserTitle = t => !!(t && (_addedTitleRe('strong')?.test(t) || _addedTitleRe('good')?.test(t)));
const _addedTitleRe = kind => { getAddedTitles(); return kind in _addedRe ? _addedRe[kind] : (_addedRe[kind] = _titleListRe(_addedCache[kind])); };
// A value placed inside quotes in an onclick="…('here')" attribute. HTML-escaping alone isn't enough: the browser turns
// &#39; back into ' before running the code, so quotes and backslashes are escaped for JavaScript first.
const _jsStr = v => _escH(String(v ?? '').replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/[\r\n\u2028\u2029]/g, ' '));
const _escH = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const _normSkipTitle = t => t.replace(/\(.*?\)|\[.*?\]/g, ' ').replace(/\s+[|–—]\s+.*$/, '')
  .replace(/\b(senior|sr\.?|junior|jr\.?|staff|principal|lead|associate|entry.level|i{1,3}|iv|[0-9]+)\b/gi, ' ')
  .replace(/[^\p{L}0-9&/,' -]/gu, ' ').replace(/\s+/g, ' ').replace(/^[\s,-]+|[\s,-]+$/g, '').toLowerCase();
let _skipped = null;
function _skipRecorder(re, excludeRe) {
  _skipped = new Map();
  return { source: re.source, flags: re.flags, test(str) {
    const ok = re.test(str);
    if (!ok && typeof str === 'string' && str.length < 120 && !(excludeRe && excludeRe.test(str))) {
      const k = _normSkipTitle(str); if (k.length >= 4) _skipped.set(k, (_skipped.get(k) || 0) + 1);
    }
    return ok;
  } };
}
function _saveSkippedTitles() {
  if (!_skipped || _skipped.size < 50) { _skipped = null; return; }
  const titles = [..._skipped.entries()].sort((a, b) => b[1] - a[1]);
  // Usually ~13k titles (~500 KB); keep fewer if the browser's storage is nearly full.
  for (const cap of [20000, 6000, 2000]) {
    try { localStorage.setItem('jf_skipped_titles', JSON.stringify({ at: Date.now(), titles: titles.slice(0, cap) })); break; } catch {}
  }
  _skipped = null;
}
const _GENERIC_PHRASE = /^(analyst|manager|specialist|lead|operations|ops|associate|coordinator|strategist|consultant|partner|director|program|product|data|ai|research|researcher)$/i;
let _titleSuggestions = [];

// Edits one labelled title list in the profile ("STRONG titles: a, b."), whether it sits on its own
// line or inline with the other labels; getProfileTitles reads the same segments.
function _profileTitleLine(summary, label, phrases, add) {
  const m = new RegExp('\\b' + label + '\\b[^:\\n.]*:[ \\t]*').exec(summary);
  if (!m) return add ? summary.replace(/\s*$/, '') + '\n' + label + ' titles: ' + phrases.join(', ') + '.' : summary;
  const start = m.index + m[0].length, rest = summary.slice(start);
  let stop = rest.search(/\b(?:PERFECT|STRONG|ADJACENT|Non-fits?|NOT a fit|Skills?)\b|\.\s+(?=[A-Z])|\.?[ \t]*\n|\.?\s*$/);
  if (stop < 0) stop = rest.length;
  const body = rest.slice(0, stop).trimEnd(), tail = rest.slice(body.length);
  let items = body.split(',').map(x => x.trim()).filter(Boolean);
  const low = new Set(items.map(x => x.toLowerCase()));
  if (add) items = [...items, ...phrases.filter(p => !low.has(p.toLowerCase()))];
  else { const drop = new Set(phrases.map(p => p.toLowerCase())); items = items.filter(x => !drop.has(x.toLowerCase())); }
  return summary.slice(0, start) + items.join(', ') + tail;
}
function _updateProfileTitles(strong, good, add) {
  let s = localStorage.getItem('jf_profile_summary') || '';
  if (!s) return;
  if (strong.length) s = _profileTitleLine(s, 'STRONG', strong, add);
  if (good.length) s = _profileTitleLine(s, 'ADJACENT', good, add);
  localStorage.setItem('jf_profile_summary', s);
  try { _saveProfileResumeHash(); } catch {}
  const ed = document.getElementById('profileSummaryEdit'); if (ed) ed.value = s;
  try { applyProfileToUI(s); } catch {}
}

function renderAddedTitles() {
  const el = document.getElementById('addedTitlesList'); if (!el) return;
  const a = getAddedTitles();
  const chip = (p, kind) => `<span class="added-title">${_escH(p)}<button title="Remove" aria-label="Remove ${_escH(p)}" onclick="removeAddedTitle('${kind}', ${_escH(JSON.stringify(p))})">×</button></span>`;
  const all = [...a.strong.map(p => chip(p, 'strong')), ...a.good.map(p => chip(p, 'good'))];
  el.innerHTML = all.length ? '<div class="opt-muted" style="margin:10px 0 6px;">Added so far:</div>' + all.join(' ') : '';
}
function removeAddedTitle(kind, phrase) {
  const a = getAddedTitles();
  a[kind] = a[kind].filter(p => p !== phrase);
  localStorage.setItem('jf_added_titles', JSON.stringify(a));
  _updateProfileTitles(kind === 'strong' ? [phrase] : [], kind === 'good' ? [phrase] : [], false);
  renderAddedTitles(); _rescoreAll();
}

// auto: the after-scan run. It says nothing in Settings if it can't run, and keeps what it finds for the note under the scan summary.
async function findMissingTitles(auto = false) {
  auto = auto === true;
  const out = document.getElementById('titleFinderResults');
  const btn = document.getElementById('titleFinderBtn');
  const say = html => { if (!auto) out.innerHTML = html; };
  let stored = null;
  try { stored = JSON.parse(localStorage.getItem('jf_skipped_titles') || 'null'); } catch {}
  if (!stored || !stored.titles?.length) { say('<span class="opt-muted">Run a scan first. The suggestions come from the job titles your last scan skipped.</span>'); return; }
  if (!getKey() && !getProxyUrl()) { say('<span class="opt-muted">Add your Anthropic API key in Settings first.</span>'); return; }
  const profile = (localStorage.getItem('jf_profile_summary') || '').trim() || (document.getElementById('resume')?.value || '').trim().slice(0, 4000);
  if (!profile) { say('<span class="opt-muted">Add your resume first, so Claude knows what fits you.</span>'); return; }
  // Drop anything the filter would now keep (titles added since that scan).
  const kw = getActiveRolePreset().kwRe;
  const pool = stored.titles.filter(([t]) => !kw.test(t));
  // Every skipped title is read, in parts of ~2,500 (a profile's own words miss too many good
  // titles to pre-rank locally), then one short request merges the parts' suggestions.
  const PART = 2500, parts = [];
  for (let i = 0; i < pool.length; i += PART) parts.push(pool.slice(i, i + PART));
  btn.disabled = true; btn.textContent = 'Asking Claude…';
  const status = msg => { if (!auto) out.innerHTML = '<span class="opt-muted">' + msg + '</span>'; };
  status('Reading ' + pool.length.toLocaleString() + ' skipped titles against your profile' + (parts.length > 1 ? ', in ' + parts.length + ' parts' : '') + '…');
  const JSON_SHAPE = '{"groups":[{"name":"","why":"","fit":"strong","phrases":[""]}]}';
  const RULES = `For each group give:
- "name": a short plain name for the kind of work
- "why": one sentence on why it fits, citing their profile. Address the seeker directly as "you" and "your": never "he", "she", "her", "his", "they", "this person" or "the candidate", and never guess anyone's gender
- "fit": "strong" if it's close to their core work, "maybe" if it's a reasonable stretch
- "phrases": 2 to 6 lowercase title phrases that catch these jobs. Each phrase must appear word for word inside at least one listed title, and be specific enough not to catch unrelated jobs: never a lone generic word like "analyst", "manager", "operations" or "specialist".

Leave out anything the profile lists as not a fit, roles clearly too junior or too senior for them, and work that needs skills the profile doesn't show. Fewer good groups beat many weak ones; return an empty list if nothing fits.`;
  const ask = async (prompt, maxTokens) => {
    const res = await anthroFetch({ model: HAIKU_DEFAULT, max_tokens: maxTokens, messages: [{ role: 'user', content: prompt }] });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message || ('HTTP ' + res.status));
    const m = _respText(data).match(/\{[\s\S]*\}/);
    if (!m) throw new Error('Claude did not return a list');
    return JSON.parse(m[0]).groups || [];
  };
  try {
    let done = 0, failed = 0, lastErr = null, groups = [];
    const queue = parts.map((p, i) => [p, i]);
    const worker = async () => {
      while (queue.length) {
        const [part, i] = queue.shift();
        const prompt = `A job seeker's search tool skipped the job titles below because they didn't match the seeker's role filter. Find the ones that are realistic fits for this person under names the filter doesn't know.${parts.length > 1 ? ' (This is part ' + (i + 1) + ' of ' + parts.length + ' of the list.)' : ''}

SEARCH PROFILE:
${profile}

SKIPPED TITLES (most common first, with how many openings had that title):
${part.map(([t, n]) => n > 1 ? t + ' (' + n + ')' : t).join('\n')}

Group the fitting titles into up to 6 groups of related work. ${RULES}

Reply with only JSON: ${JSON_SHAPE}`;
        try { groups.push(...await ask(prompt, 3000)); } catch (e) { failed++; lastErr = e; }
        done++;
        if (parts.length > 1) status('Read ' + done + ' of ' + parts.length + ' parts…');
      }
    };
    await Promise.all(Array.from({ length: Math.min(3, parts.length) }, worker));
    if (failed === parts.length) throw lastErr;
    if (parts.length > 1 && groups.length > 1) {
      status('Combining suggestions…');
      const prompt = `These are suggested groups of job titles for a job seeker, found by reading parts of one long list separately, so some overlap. Merge groups that describe the same kind of work, keeping every phrase from the merged groups exactly as written. Return at most 10 groups, best fits first, dropping any that don't fit this profile.

SEARCH PROFILE:
${profile}

GROUPS:
${JSON.stringify(groups.map(g => ({ name: g.name, why: g.why, fit: g.fit, phrases: g.phrases })))}

${RULES}

Reply with only JSON: ${JSON_SHAPE}`;
      try { groups = await ask(prompt, 4000); } catch { /* fall back to the unmerged groups */ }
    }
    if (failed) logLine(failed + ' of ' + parts.length + ' parts of the title check failed: ' + (lastErr?.message || ''), 'warn');
    // Keep only phrases that really catch skipped titles, and count what each group would add.
    const added = getAddedTitles(), have = new Set([...added.strong, ...added.good]);
    _titleSuggestions = groups.map(g => {
      // No commas: the profile's title lists are comma-separated, and a space still matches 'Analyst, Retention'.
      const phrases = [...new Set((g.phrases || []).map(p => String(p).toLowerCase().replace(/[,;]/g, ' ').replace(/\s+/g, ' ').trim()))]
        .filter(p => p.length >= 4 && !_GENERIC_PHRASE.test(p) && !have.has(p))
        .filter(p => { const re = _titleListRe([p]); return pool.some(([t]) => re.test(t)); });
      const re = phrases.length ? _titleListRe(phrases) : null;
      const hits = re ? pool.filter(([t]) => re.test(t)) : [];
      return { name: String(g.name || 'Other titles'), why: _toYou(String(g.why || '')), fit: g.fit === 'strong' ? 'strong' : 'maybe', phrases, openings: hits.reduce((n, [, c]) => n + c, 0), examples: hits.slice(0, 4).map(([t]) => t) };
    }).filter(g => g.phrases.length && g.openings);
    localStorage.setItem('jf_last_title_check', Date.now());
    if (auto) {
      if (_titleSuggestions.length) localStorage.setItem('jf_title_suggestions', JSON.stringify({ at: stored.at, groups: _titleSuggestions }));
      else localStorage.removeItem('jf_title_suggestions');
      renderTitleNote();
    }
    renderTitleSuggestions(stored.at);
  } catch (e) {
    if (!auto) out.innerHTML = `<span class="err">Couldn't get suggestions: ${_escH(e.message)}</span>`;
    else console.warn('[titles] after-scan check failed:', e?.message);
  } finally {
    btn.disabled = false; btn.textContent = 'Find titles I\'m missing';
  }
}
function renderTitleSuggestions(at) {
  const out = document.getElementById('titleFinderResults');
  if (!_titleSuggestions.length) { out.innerHTML = '<span class="opt-muted">Nothing new that fits. Your role filter already covers the titles in your last scan.</span>'; return; }
  const when = at ? new Date(at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
  out.innerHTML = _titleSuggestions.map((g, i) => `
    <label class="title-sugg">
      <input type="checkbox" data-i="${i}" ${g.fit === 'strong' ? 'checked' : ''}>
      <span>
        <span class="title-sugg-name">${_escH(g.name)}</span> <span class="opt-muted">${g.fit === 'strong' ? 'Strong fit' : 'Maybe'} · ${g.openings} opening${g.openings === 1 ? '' : 's'}${when ? ' in your ' + when + ' scan' : ''}</span>
        <span class="title-sugg-why">${_escH(g.why)}</span>
        <span class="opt-muted">For example: ${g.examples.map(_escH).join('; ')}</span>
        <span class="opt-muted">Adds: ${g.phrases.map(_escH).join(', ')}</span>
      </span>
    </label>`).join('') + '<button class="btn-primary" style="margin-top:10px;" onclick="addSuggestedTitles()">Add selected titles</button>';
}
// ── Self-healing boards ─────────────────────────────────────────────────────
// A company that moves to another job platform leaves its old board empty, and nothing in a scan says so. When
// switched on, a Greenhouse, Lever or Ashby board that has stayed empty for two scans (or is gone) is looked for on
// the other two platforms. A clear match is switched to; anything less clear is offered for approval.
function _healGet(k, d) { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch { return d; } }
function _healSet(k, v) { localStorage.setItem(k, JSON.stringify(v)); }
const _normCo = s => String(s || '').toLowerCase().replace(/\(.*?\)/g, ' ').replace(/&/g, ' and ')
  .replace(/\b(inc|llc|ltd|corp|corporation|co|company|the)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
const _healSleep = ms => new Promise(r => setTimeout(r, ms));
const _HEAL_LABEL = { gh: 'Greenhouse', lever: 'Lever', ashby: 'Ashby' };

function trackBoardHealth(sets) {
  const st = _healGet('jf_board_empty', {});
  const retired = new Set(_healGet('jf_retired_boards', []));
  const day = new Date().toDateString();
  for (const { ats, fetched, stats, gone } of sets) {
    const byName = new Map(stats.map(s => [s[0], s]));
    for (const [name, slug, ind] of fetched) {
      const key = ats + ':' + slug;
      if (retired.has(key)) continue;
      const s = byName.get(name), cur = st[key];
      if (gone.has(slug)) st[key] = { ...(cur || {}), name, slug, ats, ind: ind || null, n: Math.max(2, cur?.n || 0), day };
      else if (s && s[1] === 0) { if (cur?.day !== day) st[key] = { ...(cur || {}), name, slug, ats, ind: ind || null, n: (cur?.n || 0) + 1, day }; }
      else if (s && s[1] > 0) delete st[key];
    }
  }
  _healSet('jf_board_empty', st);
}

// Is this job board really that company's? A short or common name ("Ramp", "Linear", "Scale") appears inside other words
// and in ordinary sentences, so a plain "contains" test is not enough: names must match as whole words, and a name found
// in job text must appear capitalised, in at least two postings (three for a one-word name).
const _wordIn = (hay, needle) => !!hay && !!needle && (' ' + hay + ' ').includes(' ' + needle + ' ');
function _boardIsCompany(name, ats, jobs, boardName) {
  const co = _normCo(name);
  if (ats === 'gh') {
    const bn = _normCo(boardName);
    return !!bn && co.length >= 3 && (bn === co || _wordIn(bn, co) || (bn.length >= 3 && _wordIn(co, bn)));
  }
  const disp = String(name).replace(/\(.*?\)/g, ' ').replace(/\b(Inc|LLC|Ltd|Corp|Corporation|Co|Company)\b\.?/gi, ' ').replace(/^\s*The\s+/i, '').replace(/\s+/g, ' ').trim();
  if (disp.length < 4) return false;
  const re = new RegExp('(?:^|[^A-Za-z0-9])' + disp.split(' ').map(w => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[\\s\\-]+') + '(?![A-Za-z0-9])');
  const texts = jobs.slice(0, 8).map(j => String(j.descriptionPlain || j.description || j.descriptionHtml || '').replace(/<[^>]+>/g, ' ') + ' ' + (j.text || j.title || ''));
  return texts.filter(t => re.test(t)).length >= (disp.includes(' ') ? 2 : 3);
}

// Looks for the company on the other two platforms. Returns { ats, slug, jobs, strong } or null.
async function _healProbe(c) {
  const co = _normCo(c.name);
  const variants = [...new Set([c.slug, String(c.slug).toLowerCase(), co.replace(/ /g, ''), co.replace(/ /g, '-')])]
    .filter(v => /^[a-z0-9][a-z0-9_-]{1,60}$/i.test(v)).slice(0, 4);
  for (const ats of ['gh', 'lever', 'ashby']) {
    if (ats === c.ats) continue;
    for (const v of variants) {
      await _healSleep(350);
      const r = await fetch(`${BACKEND}/proxy/${ats}?slug=${encodeURIComponent(v)}`).catch(() => null);
      if (!r || !r.ok) continue;
      const d = await r.json().catch(() => null);
      const jobs = ats === 'lever' ? (Array.isArray(d) ? d : []) : (d?.jobs || []);
      if (!jobs.length) continue;
      const b = ats === 'gh' ? await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(v)}`).then(x => x.ok ? x.json() : null).catch(() => null) : null;
      const strong = _boardIsCompany(c.name, ats, jobs, b?.name);
      return { ats, slug: v, jobs, strong, sample: jobs.slice(0, 3).map(j => j.title || j.text).filter(Boolean) };
    }
  }
  return null;
}

function _healKnown(ats, slug) {
  const low = String(slug).toLowerCase(), custom = _healGet('jf_custom_slugs', {});
  return (custom[ats] || []).some(e => String(e[1]).toLowerCase() === low)
    || (ats === 'gh' ? ghSlugs : ats === 'lever' ? levSlugs : ashbySlugs).some(e => String(e[1]).toLowerCase() === low);
}
function _healApply(c, hit) {
  const custom = _healGet('jf_custom_slugs', {});
  custom[hit.ats] = custom[hit.ats] || [];
  const known = _healKnown(hit.ats, hit.slug);
  let added = false;
  if (!known) { custom[hit.ats].push(c.ind ? [c.name, hit.slug, c.ind] : [c.name, hit.slug]); added = true; _healSet('jf_custom_slugs', custom); }
  _healSet('jf_retired_boards', [...new Set([..._healGet('jf_retired_boards', []), c.ats + ':' + c.slug])]);
  const st = _healGet('jf_board_empty', {}); delete st[c.ats + ':' + c.slug]; _healSet('jf_board_empty', st);
  return added;
}

async function healBoards() {
  const st = _healGet('jf_board_empty', {});
  const now = Date.now();
  const cands = Object.values(st).filter(c => c.n >= 2 && !c.done && (!c.probed || now - c.probed > 30 * 86400000)).slice(0, 8);
  if (!cands.length) return;
  const state = _healGet('jf_heal_state', { moved: [], proposals: [] });
  for (const c of cands) {
    const hit = await _healProbe(c);
    st[c.ats + ':' + c.slug].probed = Date.now();
    _healSet('jf_board_empty', st);
    if (!hit) continue;
    // A name match alone can't tell two companies with the same name apart, so a tiny board is offered, not switched.
    if (hit.strong && hit.jobs.length >= 3) {
      const added = _healApply(c, hit);
      state.moved.push({ name: c.name, fromAts: c.ats, fromSlug: c.slug, ats: hit.ats, slug: hit.slug, jobs: hit.jobs.length, added, ind: c.ind || null });
    } else if (_healKnown(hit.ats, hit.slug)) {
      st[c.ats + ':' + c.slug].done = true; // already tracked there; nothing to offer
    } else if (!state.proposals.some(p => p.fromAts === c.ats && p.fromSlug === c.slug)) {
      state.proposals.push({ name: c.name, fromAts: c.ats, fromSlug: c.slug, ats: hit.ats, slug: hit.slug, jobs: hit.jobs.length, sample: hit.sample, ind: c.ind || null });
    }
  }
  _healSet('jf_heal_state', state);
  renderHealNote();
}
function maybeHealBoards() {
  if (localStorage.getItem('jf_heal') !== '1') return;
  healBoards().catch(e => console.warn('[heal]', e?.message));
}
function toggleHeal() { localStorage.setItem('jf_heal', document.getElementById('healToggle')?.checked ? '1' : '0'); }

function renderHealNote() {
  const el = document.getElementById('heal-note');
  if (!el) return;
  const s = _healGet('jf_heal_state', { moved: [], proposals: [] });
  if (!s.moved?.length && !s.proposals?.length) { el.style.display = 'none'; el.textContent = ''; return; }
  const lines = [];
  (s.moved || []).forEach((x, i) => lines.push(`<div>${_escH(x.name)} moved to ${_HEAL_LABEL[x.ats]} (${x.jobs} job${x.jobs === 1 ? '' : 's'}), so its board was switched. <button class="plain-btn" onclick="healUndo(${i})">Undo</button></div>`));
  (s.proposals || []).forEach((x, i) => lines.push(`<div>${_escH(x.name)} may have moved to ${_HEAL_LABEL[x.ats]} (${x.jobs} job${x.jobs === 1 ? '' : 's'}, such as ${_escH(x.sample.join('; '))}). I couldn't confirm it's the same company. <button class="plain-btn" onclick="healAccept(${i})">Switch</button> <button class="plain-btn" onclick="healIgnore(${i})">Ignore</button></div>`));
  if (s.moved?.length) lines.push('<div><button class="plain-btn" onclick="healDismiss()">Dismiss</button></div>');
  el.innerHTML = lines.join('');
  el.style.display = 'block';
}
function healAccept(i) {
  const s = _healGet('jf_heal_state', { moved: [], proposals: [] }); const p = s.proposals[i]; if (!p) return;
  const c = { name: p.name, ats: p.fromAts, slug: p.fromSlug, ind: p.ind };
  const added = _healApply(c, { ats: p.ats, slug: p.slug });
  s.proposals.splice(i, 1); s.moved.push({ name: p.name, fromAts: p.fromAts, fromSlug: p.fromSlug, ats: p.ats, slug: p.slug, jobs: p.jobs, added, ind: p.ind });
  _healSet('jf_heal_state', s); renderHealNote();
}
function healIgnore(i) {
  const s = _healGet('jf_heal_state', { moved: [], proposals: [] }); const p = s.proposals[i]; if (!p) return;
  const st = _healGet('jf_board_empty', {}); const k = p.fromAts + ':' + p.fromSlug; if (st[k]) { st[k].done = true; _healSet('jf_board_empty', st); }
  s.proposals.splice(i, 1); _healSet('jf_heal_state', s); renderHealNote();
}
function healUndo(i) {
  const s = _healGet('jf_heal_state', { moved: [], proposals: [] }); const x = s.moved[i]; if (!x) return;
  if (x.added) {
    const custom = _healGet('jf_custom_slugs', {});
    custom[x.ats] = (custom[x.ats] || []).filter(e => String(e[1]).toLowerCase() !== String(x.slug).toLowerCase());
    _healSet('jf_custom_slugs', custom);
  }
  _healSet('jf_retired_boards', _healGet('jf_retired_boards', []).filter(k => k !== x.fromAts + ':' + x.fromSlug));
  const st = _healGet('jf_board_empty', {}); st[x.fromAts + ':' + x.fromSlug] = { name: x.name, slug: x.fromSlug, ats: x.fromAts, ind: x.ind, n: 2, done: true, day: new Date().toDateString() }; _healSet('jf_board_empty', st);
  s.moved.splice(i, 1); _healSet('jf_heal_state', s); renderHealNote();
}
function healDismiss() { const s = _healGet('jf_heal_state', { moved: [], proposals: [] }); s.moved = []; _healSet('jf_heal_state', s); renderHealNote(); }

// The note under the scan summary, from the last after-scan check.
function renderTitleNote() {
  const el = document.getElementById('title-note');
  if (!el) return;
  let s = null; try { s = JSON.parse(localStorage.getItem('jf_title_suggestions') || 'null'); } catch {}
  const a = getAddedTitles(), have = new Set([...a.strong, ...a.good]);
  const groups = (s?.groups || []).filter(g => g.phrases?.some(p => !have.has(p)) && g.openings);
  if (!groups.length) { el.style.display = 'none'; el.textContent = ''; return; }
  const n = groups.reduce((t, g) => t + g.openings, 0);
  el.innerHTML = `<span>${groups.length} group${groups.length === 1 ? '' : 's'} of job titles your scan skipped may fit you (about ${n} opening${n === 1 ? '' : 's'}).</span> <button class="plain-btn" onclick="reviewTitleSuggestions()">Review</button> <button class="plain-btn" onclick="dismissTitleSuggestions()">Dismiss</button>`;
  el.style.display = 'block';
}
function reviewTitleSuggestions() {
  let s = null; try { s = JSON.parse(localStorage.getItem('jf_title_suggestions') || 'null'); } catch {}
  if (!_titleSuggestions.length && s?.groups) _titleSuggestions = s.groups;
  openSettings();
  renderTitleSuggestions(s?.at);
  document.getElementById('titleFinderResults')?.scrollIntoView({ block: 'center' });
}
function dismissTitleSuggestions() {
  localStorage.removeItem('jf_title_suggestions');
  _titleSuggestions = [];
  const out = document.getElementById('titleFinderResults'); if (out) out.innerHTML = '';
  renderTitleNote();
}
function toggleAutoTitles() {
  localStorage.setItem('jf_auto_titles', document.getElementById('autoTitlesToggle')?.checked ? '1' : '0');
}
// After a finished scan, if switched on: look for missing titles at most once a week.
function maybeAutoTitleCheck() {
  if (localStorage.getItem('jf_auto_titles') !== '1') return;
  if (Date.now() - (+localStorage.getItem('jf_last_title_check') || 0) < 7 * 86400000) return;
  let stored = null; try { stored = JSON.parse(localStorage.getItem('jf_skipped_titles') || 'null'); } catch {}
  if (!stored?.at || Date.now() - stored.at > 15 * 60000) return; // this scan didn't record its skipped titles
  findMissingTitles(true).catch(() => {});
}
function addSuggestedTitles() {
  const picked = [...document.querySelectorAll('#titleFinderResults input[type=checkbox]:checked')].map(c => _titleSuggestions[+c.dataset.i]).filter(Boolean);
  if (!picked.length) return;
  const a = getAddedTitles();
  const strong = picked.filter(g => g.fit === 'strong').flatMap(g => g.phrases);
  const good = picked.filter(g => g.fit !== 'strong').flatMap(g => g.phrases);
  a.strong = [...new Set([...a.strong, ...strong])]; a.good = [...new Set([...a.good, ...good])];
  localStorage.setItem('jf_added_titles', JSON.stringify(a));
  _updateProfileTitles(strong, good, true);
  _titleSuggestions = [];
  localStorage.removeItem('jf_title_suggestions'); renderTitleNote();
  document.getElementById('titleFinderResults').innerHTML = `<span class="opt-muted">Added ${strong.length + good.length} title${strong.length + good.length === 1 ? '' : 's'} to your role filter and search profile. Your next scan picks them up.</span>`;
  renderAddedTitles(); _rescoreAll();
}
// Titles typed in by hand. They join the "strong" list, the same one a ticked strong suggestion joins.
function addTypedTitles() {
  const input = document.getElementById('addTitleInput'), msg = document.getElementById('addTitleMsg');
  if (!input || !msg) return;
  const typed = input.value.split(/[,;\n]/).map(t => t.trim().toLowerCase().replace(/\s+/g, ' ')).filter(Boolean);
  if (!typed.length) { msg.textContent = 'Type a job title, like "human data architect". Separate several with commas.'; return; }
  const a = getAddedTitles();
  const have = new Set([...a.strong, ...a.good]);
  const added = [], already = [], tooGeneral = [];
  for (const t of typed) {
    if (have.has(t) || added.includes(t)) already.push(t);
    else if (t.length < 4 || t.length > 60 || _GENERIC_PHRASE.test(t)) tooGeneral.push(t);
    else added.push(t);
  }
  if (added.length) {
    a.strong = [...a.strong, ...added];
    localStorage.setItem('jf_added_titles', JSON.stringify(a));
    _updateProfileTitles(added, [], true);
    renderAddedTitles(); _rescoreAll();
    input.value = '';
  }
  msg.textContent = [
    added.length ? `Added: ${added.join(', ')}.` : '',
    already.length ? `Already in your list: ${already.join(', ')}.` : '',
    tooGeneral.length ? `Too general to add: ${tooGeneral.join(', ')}. Use the full title, like "data quality analyst".` : '',
  ].filter(Boolean).join(' ');
}
window.addTypedTitles = addTypedTitles;
window.findMissingTitles = findMissingTitles;
window.reviewTitleSuggestions = reviewTitleSuggestions;
window.dismissTitleSuggestions = dismissTitleSuggestions;
window.toggleAutoTitles = toggleAutoTitles;
window.toggleHeal = toggleHeal;
window.healAccept = healAccept;
window.healIgnore = healIgnore;
window.healUndo = healUndo;
window.healDismiss = healDismiss;
window.addSuggestedTitles = addSuggestedTitles;
window.removeAddedTitle = removeAddedTitle;

function setRolePreset(key) {
  const current = new Set(getActiveRolePresets());
  if (current.has(key)) {
    current.delete(key);
    if (current.size === 0) current.add(TUNED ? 'content-ops' : 'my-profile'); // always keep at least one
  } else {
    current.add(key);
  }
  const next = [...current];
  localStorage.setItem('jf_role_presets', JSON.stringify(next));
  document.querySelectorAll('.role-preset-chip').forEach(c => {
    c.classList.toggle('active', current.has(c.dataset.preset));
  });
}

function renderRolePresetChips() {
  const container = document.getElementById('rolePresetChips');
  if (!container) return;
  const active = new Set(getActiveRolePresets());
  container.innerHTML = Object.entries(ROLE_PRESETS).map(([k, v]) =>
    `<button class="role-preset-chip${active.has(k) ? ' active' : ''}" data-preset="${k}" onclick="setRolePreset('${k}')">${v.label}</button>`
  ).join('');
}

// ── Industry slug filter ────────────────────────────────────────────────────
function getActiveIndustries() {
  try { return JSON.parse(localStorage.getItem('jf_industry_filter') || '[]'); } catch { return []; }
}

function toggleIndustry(label) {
  const current = new Set(getActiveIndustries());
  if (current.has(label)) current.delete(label); else current.add(label);
  localStorage.setItem('jf_industry_filter', JSON.stringify([...current]));
  renderScanIndustryFilter();
}

// Jobs read straight from a company's board come from these sources.
const _isBoardSource = source => /( Direct|^Workday|^Personio)$/.test(source || '');
const CARRY_MAX_MS = 7 * 24 * 60 * 60 * 1000;
// A board that doesn't answer (outage, rate limit) says nothing about its jobs, so they shouldn't vanish from the list.
// Jobs from the last scan at a company whose board failed this time are kept, marked as not rechecked, for a week.
function carryOverFromFailedBoards(previous, current, failedCompanies, now = Date.now(), previousTs = now) {
  if (!failedCompanies.size) return [];
  const have = new Set(current.map(j => j.url));
  const kept = [];
  for (const j of previous) {
    if (!j.url || have.has(j.url) || !failedCompanies.has(j.company) || !_isBoardSource(j.source)) continue;
    const since = j._lastConfirmed || previousTs;
    if (now - since > CARRY_MAX_MS) continue;
    kept.push({
      ...j, _lastConfirmed: since, isNewThisSearch: false,
      status_detail: `Last confirmed open ${new Date(since).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}. ${j.company}'s job board didn't answer on the latest scan, so this wasn't rechecked.`,
    });
  }
  return kept;
}

function filterSlugsByIndustry(arr) {
  const active = getActiveIndustries();
  if (!active.length) return arr;
  const allowed = new Set(active.flatMap(ind => INDUSTRY_GROUPS[ind] || []));
  // Companies the user added themselves are always scanned, whatever industries are picked
  let mine = new Set();
  try { mine = new Set(Object.values(JSON.parse(localStorage.getItem('jf_custom_slugs') || '{}')).flat().map(e => Array.isArray(e) ? e[0] : e)); } catch {}
  return arr.filter(([name]) => allowed.has(name) || mine.has(name));
}

function renderScanIndustryFilter() {
  const container = document.getElementById('industryFilterChips');
  if (!container) return;
  const active = new Set(getActiveIndustries());
  const total = Object.values(INDUSTRY_GROUPS).flat().length;
  let tracked = total;
  try { tracked = _wizTrackedCount(); } catch {}
  const picked = [...active].flatMap(i => INDUSTRY_GROUPS[i] || []).filter((v, i, a) => a.indexOf(v) === i).length;
  container.innerHTML = `<button class="role-preset-chip${active.size ? '' : ' active'}" onclick="clearIndustries()">All industries</button>` +
    Object.keys(INDUSTRY_GROUPS).map(ind =>
      `<button class="role-preset-chip${active.has(ind) ? ' active' : ''}" onclick="toggleIndustry('${ind}')">${ind}</button>`
    ).join('') +
    `<div class="opt-muted" style="flex-basis:100%;margin-top:4px;">${active.size
      ? `Scanning ${picked.toLocaleString()} of your ${tracked.toLocaleString()} companies, plus any you added yourself. The rest are skipped.`
      : `Scanning all ${tracked.toLocaleString()} companies you track.`}</div>`;
}
function clearIndustries() {
  localStorage.setItem('jf_industry_filter', '[]');
  renderScanIndustryFilter();
}
window.clearIndustries = clearIndustries;

window.toggleIndustry = toggleIndustry;

const _ROLE_SEARCH_META = {
  'design': {
    terms: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"', titles: 'product designer, UX designer, UX researcher, content designer, visual designer', atsTerms: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"',
    linkedinA: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"', linkedinB: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"', linkedinC: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"', linkedinD: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"', linkedinE: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"', linkedinF: '"product designer" OR "UX designer" OR "UX researcher" OR "content designer" OR "design systems"',
    startupRoles: 'product design, UX, or research',
  },
  'engineering': {
    terms: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"', titles: 'software engineer, backend engineer, frontend engineer, full stack engineer, data engineer', atsTerms: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"',
    linkedinA: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"', linkedinB: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"', linkedinC: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"', linkedinD: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"', linkedinE: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"', linkedinF: '"software engineer" OR "backend engineer" OR "frontend engineer" OR "full stack engineer" OR "data engineer"',
    startupRoles: 'software engineering',
  },
  'marketing': {
    terms: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"', titles: 'marketing manager, growth marketer, lifecycle marketing manager, content marketing manager, brand manager', atsTerms: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"',
    linkedinA: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"', linkedinB: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"', linkedinC: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"', linkedinD: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"', linkedinE: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"', linkedinF: '"marketing manager" OR "growth marketing" OR "lifecycle marketing" OR "content marketing" OR "brand marketing"',
    startupRoles: 'marketing or growth',
  },
  'content-ops': {
    terms: '"data quality" OR "content quality" OR "content ops" OR "curation" OR "metadata analyst" OR "LLM evaluation" OR "catalog quality" OR "content performance" OR "evaluation framework" OR "evaluation methodology"',
    titles: 'data quality analyst, content ops specialist, curation specialist, catalog coordinator, LLM evaluator, personalization analyst, search quality analyst, content performance analyst, evaluation framework lead, evaluation methodology specialist',
    atsTerms: '"content quality" OR "data quality" OR "LLM evaluation" OR "AI evaluation" OR "content curation" OR "personalization analyst" OR "recommendation quality" OR "content performance" OR "evaluation framework" OR "review process design"',
    linkedinA: '"data quality" OR "content quality" OR "product quality analyst" OR "catalog coordinator" OR "music metadata"',
    linkedinB: '"LLM evaluation" OR "AI evaluation" OR "search quality analyst" OR "content curation" OR "curation specialist"',
    linkedinC: '("content operations" OR "editorial coordinator" OR "catalog quality" OR "rights data" OR "music programming") (music OR media OR film OR publishing OR streaming)',
    linkedinD: '"quality operations analyst" OR "taxonomy specialist" OR "knowledge operations" OR "data steward"',
    linkedinE: '"annotation lead" OR "evaluation specialist" OR "content integrity analyst" OR "ground truth analyst" OR "evaluation framework" OR "evaluation methodology"',
    linkedinF: '("data curation" OR "metadata specialist" OR "content quality lead") (streaming OR gaming OR music OR entertainment)',
    startupRoles: 'data quality, AI evaluation, content ops, curation, or search quality',
  },
  'editorial': {
    terms: '"editor" OR "staff writer" OR "editorial coordinator" OR "content strategist" OR "managing editor" OR "copy editor" OR "acquisitions editor"',
    titles: 'editor, staff writer, editorial coordinator, content strategist, managing editor, associate editor, copy editor',
    atsTerms: '"editor" OR "editorial" OR "staff writer" OR "content strategist" OR "managing editor" OR "copy editor" OR "content creator"',
    linkedinA: '"editor" OR "staff writer" OR "editorial coordinator" OR "content strategist" OR "managing editor"',
    linkedinB: '"associate editor" OR "copy editor" OR "content writer" OR "features editor" OR "senior editor"',
    linkedinC: '("editorial director" OR "creative director" OR "content lead" OR "editorial manager") (media OR publishing OR music OR streaming)',
    linkedinD: '"content editor" OR "digital editor" OR "assignment editor" OR "production editor"',
    linkedinE: '"editorial assistant" OR "editorial project manager" OR "content operations editor"',
    linkedinF: '("newsroom editor" OR "senior content editor" OR "editorial ops lead") (media OR publishing OR streaming)',
    startupRoles: 'editorial, content writing, content strategy, or creative direction',
  },
  'data-science': {
    terms: '"data analyst" OR "data scientist" OR "analytics engineer" OR "business analyst" OR "product analyst" OR "insights analyst"',
    titles: 'data analyst, data scientist, business analyst, analytics engineer, product analyst, insights analyst, quantitative analyst',
    atsTerms: '"data analyst" OR "data scientist" OR "analytics" OR "business analyst" OR "product analyst" OR "insights analyst" OR "quantitative"',
    linkedinA: '"data analyst" OR "data scientist" OR "analytics engineer" OR "business analyst" OR "product analyst"',
    linkedinB: '"insights analyst" OR "consumer insights" OR "growth analyst" OR "revenue analyst" OR "experimentation analyst"',
    linkedinC: '("data science manager" OR "analytics lead" OR "head of data" OR "data strategy") (media OR music OR gaming OR streaming)',
    linkedinD: '"reporting analyst" OR "BI analyst" OR "operations analyst" OR "research analyst"',
    linkedinE: '"customer insights analyst" OR "audience analyst" OR "market insights analyst"',
    linkedinF: '("senior data analyst" OR "principal data analyst" OR "staff data analyst") (media OR music OR gaming OR streaming)',
    startupRoles: 'data science, analytics, or business intelligence',
  },
  'product': {
    terms: '"product manager" OR "program manager" OR "TPM" OR "product operations" OR "product owner" OR "product lead"',
    titles: 'product manager, technical program manager, product operations specialist, product owner, growth product manager',
    atsTerms: '"product manager" OR "program manager" OR "product operations" OR "product owner" OR "TPM" OR "product lead"',
    linkedinA: '"product manager" OR "program manager" OR "product operations" OR "product owner"',
    linkedinB: '"technical program manager" OR "TPM" OR "product lead" OR "growth PM" OR "platform PM"',
    linkedinC: '("head of product" OR "director of product" OR "product strategy") (media OR music OR gaming OR streaming)',
    linkedinD: '"product ops manager" OR "product analyst" OR "product strategy lead"',
    linkedinE: '"product operations specialist" OR "platform product manager" OR "growth product manager"',
    linkedinF: '("senior product manager" OR "principal product manager") (media OR music OR gaming OR streaming)',
    startupRoles: 'product management, program management, or product operations',
  },
  'trust-safety': {
    terms: '"trust and safety" OR "content moderation" OR "content policy" OR "integrity analyst" OR "policy specialist"',
    titles: 'trust and safety analyst, content moderation lead, policy specialist, integrity analyst, content reviewer, safety evaluator',
    atsTerms: '"trust and safety" OR "content moderation" OR "content policy" OR "integrity" OR "safety analyst" OR "policy analyst" OR "content review"',
    linkedinA: '"trust and safety" OR "content moderation" OR "content policy" OR "integrity analyst"',
    linkedinB: '"policy specialist" OR "safety analyst" OR "content reviewer" OR "safety evaluator" OR "red team"',
    linkedinC: '("head of trust" OR "trust and safety manager" OR "content policy lead") (tech OR media OR social)',
    linkedinD: '"content integrity specialist" OR "platform integrity analyst" OR "abuse prevention analyst"',
    linkedinE: '"policy enforcement" OR "content risk analyst" OR "moderation lead"',
    linkedinF: '("trust and safety lead" OR "content policy manager" OR "platform safety") (tech OR media OR social)',
    startupRoles: 'trust and safety, content policy, or content moderation',
  },
};

function _metaFor(k) {
  if (k === 'my-profile') {
    const pt = getProfileTitles();
    const t = [...pt.perfect, ...pt.strong].slice(0, 6);
    if (t.length) {
      const q = t.map(x => '"' + x + '"').join(' OR ');
      return { terms: q, titles: t.join(', '), atsTerms: q, linkedinA: q, linkedinB: q, linkedinC: q, linkedinD: q, linkedinE: q, linkedinF: q, startupRoles: t.join(', ') };
    }
  }
  return _ROLE_SEARCH_META[k] || _ROLE_SEARCH_META['content-ops'];
}
function getRoleSearchMeta() {
  const presets = getActiveRolePresets().filter(k => k !== 'my-profile' || !TUNED);
  if (!presets.length) presets.push('content-ops');
  if (presets.length === 1) return _metaFor(presets[0]);
  // Merge multiple presets
  const parts = presets.map(_metaFor);
  return {
    terms:       parts.map(p => p.terms).join(' OR '),
    titles:      [...new Set(parts.flatMap(p => p.titles.split(', ')))].join(', '),
    atsTerms:    parts.map(p => p.atsTerms).join(' OR '),
    linkedinA:   parts.map(p => p.linkedinA).join(' OR '),
    linkedinB:   parts.map(p => p.linkedinB).join(' OR '),
    linkedinC:   parts.map(p => p.linkedinC).join(' OR '),
    linkedinD:   parts.map(p => p.linkedinD).join(' OR '),
    linkedinE:   parts.map(p => p.linkedinE).join(' OR '),
    linkedinF:   parts.map(p => p.linkedinF).join(' OR '),
    startupRoles: parts.map(p => p.startupRoles).join(', or '),
  };
}

async function clearProxyCache() {
  try {
    await fetch(BACKEND + '/api/proxy-cache', { method: 'DELETE' });
    const btn = document.getElementById('clearCacheBtn');
    if (btn) { btn.textContent = '✓ cleared'; btn.style.color = 'var(--accent2)'; setTimeout(() => { btn.textContent = 'clear Workday cache'; btn.style.color = ''; }, 2000); }
  } catch(e) { console.warn('clearProxyCache failed:', e); }
}

async function showCacheStatus() {
  try {
    const r = await fetch(BACKEND + '/api/proxy-cache');
    const d = await r.json();
    const el = document.getElementById('cacheStatus');
    if (el) el.textContent = `${d.size} Workday page${d.size !== 1 ? 's' : ''} cached · ${d.ttlHours}hr TTL`;
  } catch {}
}

// ── API Key ────────────────────────────────────────────────────────────────
function getKey() {
  return localStorage.getItem('jf_key') || '';
}

function getProxyUrl() {
  return localStorage.getItem('jf_proxy_url') || '';
}

function saveProxyUrl() {
  const val = document.getElementById('proxyUrlInput').value.trim();
  localStorage.setItem('jf_proxy_url', val);
  const el = document.getElementById('proxyStatus');
  if (el) { el.textContent = val ? 'Proxy URL saved.' : 'Proxy cleared, using direct API.'; el.style.color = 'var(--accent2)'; }
}

// Haiku 5.5 is the default model. It thinks by default (extra tokens), so requests get low effort unless they set their own.
// If the API ever rejects it (400/404), every call falls back to Haiku 4.5 for the rest of this page session instead of failing.
const HAIKU_DEFAULT = 'claude-haiku-5-5';
const HAIKU_PREV = 'claude-haiku-4-5-20251001';
const SONNET_MODEL = 'claude-sonnet-5-6';
const OPUS_MODEL = 'claude-opus-5-6';
// Sonnet and Opus 5 always think, thinking counts against max_tokens, and they reject sampling settings. So every request
// to them gets room to think on top of the answer it asked for, low effort unless it set its own, and no temperature.
const THINKING_HEADROOM = 4000;
const _forThinkingModel = ({ temperature, top_p, top_k, ...b }) => ({ ...b, max_tokens: (b.max_tokens || 0) + THINKING_HEADROOM, output_config: { effort: 'low', ...b.output_config } });
let _haiku5Rejected = false;
let _creditsLow = false;
const _isHaiku5 = m => /^claude-haiku-5/.test(m || '');
const _asPrevHaiku = b => { const { output_config, ...rest } = b; return { ...rest, model: HAIKU_PREV }; };
// Retry a board fetch on transient failures (5xx / network error) so a one-off 502 doesn't silently drop that board's jobs from a scan.
async function _fetchRetry(url, opts, tries = 3) {
  let last;
  for (let i = 0; i < tries; i++) {
    try {
      // 30s per attempt; a caller's own abort (scan cancelled) still wins and is never retried
      const limit = AbortSignal.timeout(30000);
      const r = await fetch(url, { ...opts, signal: opts?.signal ? AbortSignal.any([opts.signal, limit]) : limit });
      if (r.status < 500 || i === tries - 1) return r;
      last = r;
    } catch (e) { if (e?.name === 'AbortError' || i === tries - 1) throw e; }
    await new Promise(res => setTimeout(res, 1500 * (i + 1)));
  }
  return last;
}
// Haiku 5.5 can put a thinking block before the answer, so never read content[0] blindly.
const _respText = data => (data?.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
async function anthroFetch(bodyObj, signal) {
  if (_creditsLow) return new Response(JSON.stringify({ error: { type: 'billing', message: 'credit balance too low (calls paused until page reload)' } }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  let body = bodyObj;
  if (/^claude-(sonnet|opus)-5/.test(body.model || '')) body = _forThinkingModel(body);
  if (_isHaiku5(body.model)) body = _haiku5Rejected ? _asPrevHaiku(body) : (body.output_config ? body : { ...body, output_config: { effort: 'low' } });
  let res = await _anthroSend(body, signal);
  if ((res.status === 400 || res.status === 404) && _isHaiku5(body.model)) {
    let why = ''; try { why = (await res.clone().json())?.error?.message || ''; } catch {}
    if (/valid JSON|request body/i.test(why)) return res; // our payload is bad, not the model — don't demote it
    if (/credit balance|billing|purchase credits/i.test(why)) { // account problem: every model will fail, so say so once and stop calling
      if (!_creditsLow) logLine('Anthropic API credit balance is too low — AI scoring is paused. Add credits at console.anthropic.com → Plans & Billing, then re-run the scan (nothing is lost; cached scores are kept).', 'error');
      _creditsLow = true; return res;
    }
    _haiku5Rejected = true;
    logLine(`${HAIKU_DEFAULT} was rejected (HTTP ${res.status}${why ? ': ' + why.slice(0, 140) : ''}) — using Haiku 4.5 for the rest of this session`, 'warn');
    res = await _anthroSend(_asPrevHaiku(body), signal);
  }
  return res;
}
// The text of a reply, or an error that says what went wrong (a failed call has no content to read).
async function _replyText(res) {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || 'HTTP ' + res.status);
  return (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
}
// Scraped job text can contain lone UTF-16 surrogates (e.g. a description cut mid-emoji); the API rejects those as invalid JSON.
const _wellFormed = v => typeof v !== 'string' ? v : (v.toWellFormed ? v.toWellFormed() : v.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '\uFFFD'));
const _bodyJson = o => JSON.stringify(o, (k, v) => _wellFormed(v));
async function _anthroSend(bodyObj, signal) {
  const proxy = getProxyUrl();
  if (proxy) {
    const endpoint = proxy.replace(/\/$/, '') + '/api/messages';
    return fetch(endpoint, {
      method: 'POST',
      ...(signal ? { signal } : {}),
      headers: { 'Content-Type': 'application/json', 'anthropic-version': '2023-06-01' },
      body: _bodyJson(bodyObj)
    });
  }
  return fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    ...(signal ? { signal } : {}),
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': getKey(),
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true'
    },
    body: _bodyJson(bodyObj)
  });
}

function saveApiKey() {
  const val = document.getElementById('apiKeyInput').value.trim();
  if (!val) return;
  localStorage.setItem('jf_key', val);
  document.getElementById('jackConnection')?.classList.add('live');
  const btn = document.getElementById('saveKeyBtn');
  btn.textContent = 'Saved!';
  btn.style.color = 'var(--accent2)';
  btn.style.borderColor = 'rgba(52,211,153,0.4)';
  setTimeout(() => { btn.textContent = 'Save'; btn.style.color = ''; btn.style.borderColor = ''; }, 2000);
}

function toggleKeyVisible() {
  const input = document.getElementById('apiKeyInput');
  const btn = document.getElementById('keyToggleBtn');
  input.type = input.type === 'password' ? 'text' : 'password';
  btn.textContent = input.type === 'password' ? 'show' : 'hide';
}

function slugCandidates(name) {
  const clean = name.toLowerCase().replace(/[^a-z0-9\s]/g, '').trim();
  const words = clean.split(/\s+/);
  const joined = words.join('');
  const hyphen = words.join('-');
  // Drop leading "the" for companies like "The Athletic", "The Ringer"
  const noThe = words[0] === 'the' ? words.slice(1) : words;
  const noTheJoined = noThe.join('');
  const noTheHyphen = noThe.join('-');
  // Acronym — useful for "The New York Times" → "nyt", "S&P Global" → "sp" etc.
  const acronym = words.map(w => w[0]).join('');
  return [...new Set([
    joined, hyphen,
    noTheJoined, noTheHyphen,           // without leading "the"
    joined + 'inc', joined + 'hq', joined + 'app',
    noTheJoined + 'inc', noTheJoined + 'hq',
    words[0], words[1],                 // first / second word alone
    words.slice(0,2).join(''), words.slice(0,2).join('-'),
    'the' + noTheJoined,                // e.g. theringer, theathletic
    acronym,                            // e.g. nyt, espn
    name.toLowerCase().replace(/[^a-z0-9]/g,'')
  ])].filter(Boolean);
}

let _lastVerifyResults = [];
async function verifyCompanySlugs(names, out) {
  _lastVerifyResults = [];
  const allResults = [];
  const checkedCandidates = {}; // name → slugs tried, for diagnostic message
  await Promise.allSettled(names.flatMap(name => {
    const candidates = slugCandidates(name);
    checkedCandidates[name] = candidates;
    return [
      ...candidates.map(slug => fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}/jobs`)
        .then(r => r.ok ? r.json().then(d => allResults.push({ name, ats: 'Greenhouse', slug, count: (d.jobs||[]).length })) : null).catch(()=>{})),
      ...candidates.map(slug => fetch(`https://api.lever.co/v0/postings/${slug}?mode=json`)
        .then(r => r.ok ? r.json().then(d => Array.isArray(d) && allResults.push({ name, ats: 'Lever', slug, count: d.length })) : null).catch(()=>{})),
      ...candidates.map(slug => fetch(`https://api.ashbyhq.com/posting-api/job-board/${slug}`)
        // Ashby wraps jobs under jobBoard.jobs — same shape as the main atsFetch
        .then(r => r.ok ? r.json().then(d => { const jobs = d.jobBoard?.jobs || d.jobs || []; allResults.push({ name, ats: 'Ashby', slug, count: jobs.length }); }) : null).catch(()=>{})),
      // Routed through the local proxy — apply.workable.com blocks direct cross-origin
      // browser fetches (confirmed live via the main search's ATS health logging: 0/33 boards
      // responding, all "Failed to fetch"), so a direct client-side call here always silently
      // fails via the .catch(()=>{}) below regardless of whether the slug is actually valid.
      ...candidates.map(slug => fetch(`${BACKEND}/proxy/workable?slug=${encodeURIComponent(slug)}`)
        .then(r => r.ok ? r.json().then(d => { const jobs = d.results || []; if (jobs.length > 0) allResults.push({ name, ats: 'Workable', slug, count: jobs.length }); }) : null).catch(()=>{})),
      ...candidates.map(slug => fetch(`https://${encodeURIComponent(slug)}.recruitee.com/api/v2/vacancies`)
        .then(r => r.ok ? r.json().then(d => { const jobs = d.vacancies || []; if (jobs.length > 0) allResults.push({ name, ats: 'Recruitee', slug, count: jobs.length }); }) : null).catch(()=>{})),
      ...candidates.map(slug => fetch(`https://${encodeURIComponent(slug)}.teamtailor.com/jobs.rss`)
        .then(r => r.ok ? r.text().then(t => { const n = (t.match(/<item>/g) || []).length; if (n > 0) allResults.push({ name, ats: 'Teamtailor', slug, count: n }); }) : null).catch(()=>{})),
      // SmartRecruiters — company ID used in jobs.smartrecruiters.com/{id}/...
      ...candidates.map(slug => fetch(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(slug)}/postings?limit=1`)
        .then(r => r.ok ? r.json().then(d => { const total = d.totalFound ?? (d.content || []).length; if (total > 0) allResults.push({ name, ats: 'SmartRecruiters', slug, count: total }); }) : null).catch(()=>{})),
      // Generic ATS registry — proxy-backed HTML-parsed boards
      ...GENERIC_ATS.flatMap(a => candidates.map(slug =>
        fetch(`${BACKEND}/proxy/${a.proxy}?slug=${encodeURIComponent(slug)}`)
          .then(r => r.ok ? r.json().then(d => { if ((d.jobs||[]).length > 0) allResults.push({ name, ats: a.label, slug, count: d.jobs.length }); }) : null).catch(()=>{})
      )),
      // Workday — try tenant + most common board names; bail on first hit per tenant
      // wdNums 1 and 5 cover ~95% of real Workday installs; 3 and 503 are extremely rare
      ...candidates.flatMap(tenant => {
        const boardGuesses = [tenant, `${tenant}Careers`, `EXT`, `External`];
        const wdNums = [5, 1];
        // Sequential bail-on-first-hit per tenant to avoid redundant 403/422 storms
        const tryNext = async (bIdx, wIdx) => {
          if (bIdx >= boardGuesses.length) return;
          if (wIdx >= wdNums.length) return tryNext(bIdx + 1, 0);
          const board = boardGuesses[bIdx], wdNum = wdNums[wIdx];
          try {
            const r = await fetch(BACKEND + '/proxy/workday?' + new URLSearchParams({ tenant, board, wdNum }), {
              method: 'POST', headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ limit: 1, offset: 0, searchText: '' }),
            });
            if (r.ok) {
              const d = await r.json();
              if (d.total > 0) { allResults.push({ name, ats: 'Workday', slug: `${tenant}/${board}/wd${wdNum}`, count: d.total, _wdTenant: tenant, _wdBoard: board, _wdNum: wdNum }); return; }
            }
          } catch {}
          await tryNext(bIdx, wIdx + 1);
        };
        return [tryNext(0, 0)];
      }),
    ];
  }));
  if (!allResults.length) {
    const totalCandidates = Object.values(checkedCandidates).reduce((n, arr) => n + arr.length, 0);
    out.innerHTML = `<span style="color:var(--danger)">No matches found on Greenhouse, Lever, Ashby, Workable, Teamtailor, Recruitee, or SmartRecruiters.</span>
      <div style="color:var(--muted);font-size:11px;margin-top:6px;line-height:1.5;">
        Tried ${totalCandidates} slug variant${totalCandidates!==1?'s':''} across ${names.length} ${names.length===1?'company':'companies'}.
        The company may use a non-standard slug or a different ATS (Rippling, iCIMS, etc.).
        To find the right slug: go to the company's careers page → look at the URL (e.g. <code>boards.greenhouse.io/<b>slug</b></code> or <code>jobs.smartrecruiters.com/<b>CompanyId</b></code>) → paste that slug above.
      </div>`;
    return;
  }
  _lastVerifyResults = allResults;
  const atsColor = { Greenhouse: 'var(--accent2)', Lever: 'var(--accent)', Ashby: 'var(--info)', Workable: '#c084fc', Teamtailor: '#fb923c', Recruitee: '#34d399', SmartRecruiters: '#f97316', Workday: '#0875e1' };
  const byName = {};
  allResults.forEach(r => { (byName[r.name] = byName[r.name] || []).push(r); });
  out.innerHTML = Object.entries(byName).map(([name, rows]) =>
    `<div style="margin-bottom:8px;">
      <div style="color:var(--sub);font-size:10px;text-transform:uppercase;letter-spacing:0.08em;margin-bottom:3px;">${escapeHtml(name)}</div>
      ${rows.map(r =>
        `<div style="display:flex;align-items:center;gap:10px;padding-left:8px;">
          <span style="color:${atsColor[r.ats]};min-width:82px;">${escapeHtml(r.ats)}</span>
          <span style="color:var(--text);">${escapeHtml(r.slug)}</span>
          <span style="color:var(--muted)">${r.count} job${r.count !== 1 ? 's' : ''}</span>
          ${r.ats === 'Workday'
            ? `<button onclick="addWorkdaySlugToList('${_jsStr(name)}','${_jsStr(r._wdTenant)}','${_jsStr(r._wdBoard)}',${r._wdNum},this)" class="btn-small">+ Add</button>`
            : `<button onclick="addSlugToList('${_jsStr(r.ats)}','${_jsStr(name)}','${_jsStr(r.slug)}',this)" class="btn-small">+ Add</button>`
          }
        </div>`
      ).join('')}
    </div>`
  ).join('') + `<div style="color:var(--muted);font-size:10px;margin-top:6px;">${Object.keys(byName).length} of ${names.length} companies found</div>`;
}

// Turn a pasted job/apply link into a company name the slug finder can verify. ATS-hosted links
// (greenhouse/lever/ashby/workable/smartrecruiters/teamtailor/recruitee/breezy/bamboohr) carry the
// exact board slug in the URL; a company's own careers domain (e.g. instacart.careers/job?gh_jid=…)
// falls back to the domain name. Returns { name } or { error } (e.g. LinkedIn/Indeed links, which
// don't reveal the employer's board — paste the Apply page instead).
function companyNameFromJobUrl(u) {
  let url;
  try { url = new URL(u); } catch { return { error: 'not a valid link' }; }
  const h = url.hostname.toLowerCase().replace(/^www\./, '');
  const p = url.pathname.split('/').filter(Boolean);
  if (/(^|\.)(linkedin|indeed|glassdoor|ziprecruiter|simplyhired|monster)\.com$/.test(h))
    return { error: 'that is a job-board link, which does not show the employer\'s own board. Click Apply on the posting and paste that link instead (or type the company name).' };
  let slug = null;
  if (/greenhouse\.io$/.test(h)) slug = p[0] === 'embed' ? url.searchParams.get('for') : p[0];
  else if (h === 'jobs.lever.co' || h === 'jobs.eu.lever.co') slug = p[0];
  else if (h === 'jobs.ashbyhq.com') slug = p[0];
  else if (h === 'apply.workable.com') slug = p[0];
  else if (/smartrecruiters\.com$/.test(h)) slug = p[0];
  else if (/\.(teamtailor\.com|recruitee\.com|breezy\.hr|bamboohr\.com)$/.test(h)) slug = h.split('.')[0];
  else {
    const generic = new Set(['careers', 'career', 'jobs', 'job', 'apply', 'work', 'join', 'hire', 'recruiting', 'talent', 'boards', 'com', 'co', 'io', 'ai', 'org', 'net', 'app']);
    slug = h.split('.').find(x => !generic.has(x)) || null;
  }
  if (!slug) return { error: 'could not find a company name in that link' };
  return { name: slug.replace(/[-_]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) };
}

async function findCompanySlugs(inputId = 'slugFinderInput', outId = 'slugFinderResults') {
  const raw = (document.getElementById(inputId)?.value || '').trim();
  if (!raw) return;
  const out = document.getElementById(outId);
  const names = [], linkErrors = [];
  for (const part of raw.split(/[,\n]+/).map(s => s.trim()).filter(Boolean)) {
    if (/^https?:\/\//i.test(part)) {
      const r = companyNameFromJobUrl(part);
      if (r.error) linkErrors.push(escapeHtml(part.slice(0, 60)) + ': ' + r.error);
      else if (!names.includes(r.name)) names.push(r.name);
    } else names.push(part);
  }
  if (!names.length) {
    out.innerHTML = linkErrors.map(e => '<div style="color:var(--danger)">' + e + '</div>').join('');
    return;
  }
  out.innerHTML = `<span style="color:var(--muted)">Checking ${names.length} ${names.length === 1 ? 'company' : 'companies'}…</span>`;
  await verifyCompanySlugs(names, out);
  if (linkErrors.length) out.insertAdjacentHTML('beforeend', linkErrors.map(e => '<div style="color:var(--danger);margin-top:6px;">' + e + '</div>').join(''));
}

async function discoverCompanies({ btnId = 'discoverBtn', outId = 'slugFinderResults', btnLabel = 'Suggest more companies' } = {}) {
  _lastVerifyResults = [];
  const apiKey = getKey();
  if (!apiKey) { alert('API key required for company discovery'); return; }
  const resumeText = (document.getElementById('resume')?.value || '').trim();
  if (!resumeText) { alert('Please add your resume first'); return; }

  const btn = document.getElementById(btnId);
  const out = document.getElementById(outId);
  if (btn) { btn.disabled = true; btn.textContent = 'Asking Claude…'; }
  out.innerHTML = '<span style="color:var(--muted)">Asking Claude to suggest companies…</span>';

  // Build exclusion list from hardcoded slugs + custom slugs
  const _csDefaults = '{"gh":[],"lever":[],"ashby":[],"workable":[],"teamtailor":[],"recruitee":[],"sr":[]}';
  const custom = JSON.parse(localStorage.getItem('jf_custom_slugs') || _csDefaults);
  if (!custom.workable) custom.workable = [];
  if (!custom.teamtailor) custom.teamtailor = [];
  if (!custom.recruitee) custom.recruitee = [];
  // Derive exclusion list directly from module-level slug arrays — always in sync, no manual maintenance needed
  const alreadyKnown = [...new Set([
    getCurrentEmployer(), // always exclude current employer
    ...ghSlugs.map(([n]) => n),
    ...levSlugs.map(([n]) => n),
    ...ashbySlugs.map(([n]) => n),
    ...workableSlugs.map(([n]) => n),
    ...teamtailorSlugs.map(([n]) => n),
    ...recruiteeSlugs.map(([n]) => n),
    ...srSlugs.map(([n]) => n),
    ...custom.gh.map(([n]) => n),
    ...custom.lever.map(([n]) => n),
    ...custom.ashby.map(([n]) => n),
    ...custom.workable.map(([n]) => n),
    ...custom.teamtailor.map(([n]) => n),
    ...custom.recruitee.map(([n]) => n),
    ...(custom.sr || []).map(([n]) => n),
  ])];

  // Also exclude companies Claude already suggested in previous runs
  const prevSuggested = JSON.parse(localStorage.getItem('jf_suggested_companies') || '[]');
  const fullExclude = [...new Set([...alreadyKnown, ...prevSuggested])];
  // The full exclude list is used for the actual post-filter below (never suggest a repeat,
  // regardless of prompt size), but this list has grown past 600+ names as tracked coverage
  // expanded — spelling out all of them in the prompt bloats it substantially and risks Claude
  // responding with prose/an apology instead of clean JSON when the instruction section gets that
  // long. Prioritize prevSuggested (the names most likely to actually repeat) and cap what's
  // spelled out in the prompt text itself; the post-filter below still catches everything.
  const promptExclude = [...new Set([...prevSuggested, ...alreadyKnown])].slice(0, 250);
  const runCount = parseInt(localStorage.getItem('jf_discover_runs') || '0');

  // Rotate focus area each run so repeat runs surface different niches
  const focusAreas = [
    'music tech, audio tech, music creation tools, music rights/distribution, music analytics, DJ/production tools',
    'gaming studios, esports, gaming platforms, tabletop/board games, gaming analytics, VR/AR gaming',
    'sports tech, sports data, sports media, fantasy sports, athlete performance, sports analytics',
    'entertainment tech, streaming platforms, film/TV tech, podcast tech, live events, ticketing, broadcast',
    'AI/ML with content quality or LLM evaluation roles, annotation platforms, creator economy, social platforms',
    'edtech, education technology, online learning platforms, language learning, workforce education, K-12 platforms, higher ed tech',
    'e-commerce catalog quality, marketplace platforms, product data, retail tech — focus on companies needing catalog management, metadata quality, or entity tagging roles',
    'trust and safety, content integrity, content moderation, UGC quality, policy enforcement platforms',
    'news media tech, editorial technology, digital publishing, journalism platforms, content operations at media companies',
    'language and localization tech, translation quality, localization platforms, multilingual content ops',
    'product information management, retail data quality, catalog platforms, PIM/MDM software companies — Salsify, Akeneo, Syndigo and similar',
    'ad tech and brand safety — content classification, brand suitability, programmatic quality, IAS and DoubleVerify style companies',
    'mapping and geospatial data — geographic entity management, map data quality, location intelligence platforms',
    'knowledge management and enterprise search — content ops, knowledge curation, internal search quality',
  ];
  // General mode: no fixed niche rotation — the first run asks for the best overall fits, later runs for different sizes/sectors
  const _genFocus = ['the industries and company types that best fit this resume', 'smaller and growth-stage companies that fit this resume', 'well-known large employers that fit this resume', 'adjacent industries where these skills transfer'];
  const focus = TUNED ? focusAreas[runCount % focusAreas.length] : _genFocus[runCount % _genFocus.length];
  const _pt = getProfileTitles();
  const _roles = [..._pt.perfect, ..._pt.strong].slice(0, 8).join(', ');

  const prompt = `Based on this resume, suggest up to 60 companies this person should target. Focus especially on: ${focus}.

${TUNED ? 'Also include strong fits from content ops, data curation, and recommendation systems.\n' : ''}Smaller and niche companies are encouraged — not just well-known names.

RULES (strict):
- Only suggest companies you are HIGHLY CONFIDENT actually exist as named (no approximations, no invented names).
- Only suggest companies that plausibly hire for ${TUNED ? 'content quality, data ops, curation, personalization, or editorial ops roles' : (_roles ? 'roles like: ' + _roles : 'the kinds of roles this resume fits')}.
- Do NOT suggest companies in: ${[excl('crypto') && 'crypto', excl('gambling') && 'gambling', 'weapons', 'surveillance', 'payday lending'].filter(Boolean).join(', ')}.
- Do NOT suggest any of these (already tracked or suggested): ${promptExclude.join(', ')}
- If uncertain about a name, omit it rather than guess. Quality over quantity.

Return ONLY a valid JSON array of company name strings, nothing else:
["Company A", "Company B", ...]

Resume:
${resumeText.slice(0, 1200)}`;

  // A single missing/malformed JSON array used to fail the whole discovery pass outright — same
  // failure mode as the AI-search parseJobs() retry fixed earlier, and just as fixable: Haiku
  // occasionally responds with a stray preamble or drops the array on one attempt, but succeeds
  // on a retry with the identical prompt. Try twice before giving up.
  const fetchAndParse = async () => {
    const res = await anthroFetch({ model: HAIKU_DEFAULT, max_tokens: 3000, messages: [{ role: 'user', content: prompt }] });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e?.error?.message || `HTTP ${res.status}`); }
    const data = await res.json();
    const text = _respText(data);
    const m = text.match(/\[[\s\S]*\]/);
    if (m) return JSON.parse(m[0]);
    // Reply cut off mid-list: keep every complete "name" before the cut.
    const start = text.indexOf('[');
    if (start >= 0) { const names = [...text.slice(start).matchAll(/"([^"\n]{2,80})"/g)].map(x => x[1]); if (names.length) return names; }
    throw new Error('Claude didn\'t return a list of companies');
  };

  try {
    let raw;
    try { raw = await fetchAndParse(); }
    catch { raw = await fetchAndParse(); }
    const companies = raw
      .filter(n => typeof n === 'string')
      .map(n => n.trim())
      // Sanity: must be 3–70 chars, contain at least one letter, not be purely numeric
      .filter(n => n.length >= 3 && n.length <= 70 && /[a-zA-Z]/.test(n) && !/^\d+$/.test(n))
      .filter(n => !fullExclude.some(k => k.toLowerCase() === n.toLowerCase()));
    if (!companies.length) {
      out.innerHTML = `<span style="color:var(--muted)">No new suggestions. Your history has ${prevSuggested.length} companies already seen. <button onclick="localStorage.removeItem('jf_suggested_companies');localStorage.removeItem('jf_discover_runs');this.parentElement.textContent='History cleared, click Discover again';" class="btn-small" style="margin-left:6px;">Clear history</button></span>`;
      return;
    }

    // Save to suggested history so next run excludes these — cap at 400 to prevent exhaustion
    const updated = [...new Set([...prevSuggested, ...companies])].slice(-400);
    localStorage.setItem('jf_suggested_companies', JSON.stringify(updated));
    localStorage.setItem('jf_discover_runs', String(runCount + 1));

    out.innerHTML = `<span style="color:var(--muted)">Claude suggested ${companies.length} new companies. Verifying on Greenhouse, Lever & Ashby…</span>`;
    if (btn) btn.textContent = 'Verifying…';
    await verifyCompanySlugs(companies, out);
  } catch(e) {
    out.innerHTML = `<span style="color:var(--danger)">Discovery failed: ${e.message}</span>`;
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = btnLabel; }
  }
}

// ── Find companies like these ───────────────────────────────────────────────
// Starts from companies behind jobs you saved, applied to, or that scored high, asks Claude for similar ones, finds each
// one's board on Greenhouse, Lever or Ashby, and lists the matches. Nothing is added until you tick it.
let _similar = [];
const _simSlugs = name => {
  const c = String(name).toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9\s]/g, '').trim().split(/\s+/).filter(Boolean);
  const noThe = c[0] === 'the' ? c.slice(1) : c;
  return [...new Set([c.join(''), c.join('-'), noThe.join(''), noThe.join('-'), noThe.join('') + 'hq'])].filter(s => s.length >= 3);
};
async function findSimilarCompanies() {
  const btn = document.getElementById('similarBtn'), out = document.getElementById('similarResults');
  const say = h => { out.innerHTML = h; };
  const apiKey = getKey();
  if (!apiKey && !getProxyUrl()) { say('<span style="color:var(--muted)">Add your Anthropic API key first.</span>'); return; }
  // Seeds: saved and applied jobs first, then the best-scoring ones.
  const favs = getSet(KEYS.favs), applied = getSet(KEYS.applied), details = LS.get(KEYS.savedDetails) || {};
  const seeds = new Map();
  const addSeed = j => {
    const k = _normCo(j?.company); if (!k || seeds.has(k)) return;
    seeds.set(k, { name: String(j.company), industry: j.industry || '', titles: [] });
  };
  [...favs, ...applied].forEach(u => addSeed(details[u] || currentJobs.find(j => j.url === u)));
  [...currentJobs].filter(j => (j.score || 0) >= 70).sort((a, b) => b.score - a.score).forEach(j => { if (seeds.size < 14) addSeed(j); });
  for (const j of [...currentJobs, ...Object.values(details)]) { const s = seeds.get(_normCo(j.company)); if (s && s.titles.length < 2 && j.title && !s.titles.includes(j.title)) s.titles.push(j.title); }
  if (seeds.size < 3) { say('<span style="color:var(--muted)">Save a few jobs first, or run a scan. This looks for companies like the ones behind jobs you saved, applied to, or that scored well.</span>'); return; }
  const seedList = [...seeds.values()].slice(0, 14);
  const known = new Set([...ghSlugs, ...levSlugs, ...ashbySlugs, ...workableSlugs, ...teamtailorSlugs, ...recruiteeSlugs, ...srSlugs].map(e => _normCo(e[0])));
  try { const c = JSON.parse(localStorage.getItem('jf_custom_slugs') || '{}'); Object.values(c).forEach(a => Array.isArray(a) && a.forEach(e => known.add(_normCo(e[0])))); } catch {}
  JSON.parse(localStorage.getItem('jf_suggested_companies') || '[]').forEach(n => known.add(_normCo(n)));
  getBlockedCompanies().forEach(n => known.add(_normCo(n)));
  const never = [excl('crypto') && /crypto|bitcoin|blockchain|web3|defi/i, excl('gambling') && /bet|casino|gambl|sportsbook|poker/i, TUNED && OWNER?.neverSuggest].filter(Boolean);
  if (btn) { btn.disabled = true; btn.textContent = 'Asking Claude…'; }
  say('<span style="color:var(--muted)">Asking Claude for companies like these…</span>');
  const prompt = `A job seeker liked jobs at these companies:
${seedList.map(s => `- ${s.name}${s.industry ? ' (' + s.industry + ')' : ''}${s.titles.length ? ': ' + s.titles.join('; ') : ''}`).join('\n')}

Suggest up to 40 OTHER real companies that are similar in what they do and the kind of roles they hire for, and that are likely to use Greenhouse, Lever or Ashby for jobs. Smaller and niche companies are welcome.
Rules: only companies you are highly confident exist exactly as named; omit anything uncertain. Do not suggest: ${[excl('crypto') && 'crypto', excl('gambling') && 'betting or gambling', 'weapons', 'surveillance', 'payday lending'].filter(Boolean).join(', ')}, or any company listed above.
Return ONLY a JSON array: [{"name":"Company","like":"one of the listed companies it resembles"}]`;
  try {
    const res = await anthroFetch({ model: HAIKU_DEFAULT, max_tokens: 3000, messages: [{ role: 'user', content: prompt }] });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e?.error?.message || 'HTTP ' + res.status); }
    const text = _respText(await res.json());
    const m = text.match(/\[[\s\S]*\]/); if (!m) throw new Error("Claude didn't return a list");
    const seen = new Set();
    const cands = JSON.parse(m[0]).filter(x => x && typeof x.name === 'string').map(x => ({ name: x.name.trim(), like: String(x.like || '').slice(0, 60) }))
      .filter(x => x.name.length >= 3 && x.name.length <= 70 && /[a-z]/i.test(x.name))
      .filter(x => { const k = _normCo(x.name); if (!k || known.has(k) || seen.has(k) || never.some(re => re.test(x.name))) return false; seen.add(k); return true; })
      .slice(0, 40);
    localStorage.setItem('jf_suggested_companies', JSON.stringify([...new Set([...JSON.parse(localStorage.getItem('jf_suggested_companies') || '[]'), ...cands.map(c => c.name)])].slice(-400)));
    if (!cands.length) { say('<span style="color:var(--muted)">Nothing new this time: every company Claude named is already tracked or was suggested before.</span>'); return; }
    // Look for each company's board, a few at a time.
    say(`<span style="color:var(--muted)">Claude named ${cands.length} companies. Looking for their job boards…</span>`);
    const found = [], none = [];
    let next = 0;
    const work = async () => {
      while (next < cands.length) {
        const c = cands[next++], hit = await _simFindBoard(c.name);
        if (hit) found.push({ ...c, ...hit }); else none.push(c.name);
        await new Promise(r => setTimeout(r, 150));
      }
    };
    await Promise.all([work(), work(), work()]);
    _similar = found.sort((a, b) => b.count - a.count);
    renderSimilar(none);
  } catch (e) {
    say(`<span style="color:var(--danger)">Couldn't get suggestions: ${escapeHtml(e.message)}</span>`);
  } finally {
    if (btn) { btn.disabled = false; btn.textContent = 'Find companies like these'; }
  }
}
// One company's board on Greenhouse, Lever or Ashby, by its exact name. Returns null when none is found.
async function _simFindBoard(name) {
  const co = _normCo(name);
  for (const slug of _simSlugs(name)) {
    for (const ats of ['gh', 'lever', 'ashby']) {
      const url = ats === 'gh' ? `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs` : ats === 'lever' ? `https://api.lever.co/v0/postings/${slug}?mode=json` : `https://api.ashbyhq.com/posting-api/job-board/${slug}`;
      const r = await fetch(url).catch(() => null); if (!r || !r.ok) continue;
      const d = await r.json().catch(() => null); if (!d) continue;
      const jobs = ats === 'lever' ? (Array.isArray(d) ? d : []) : (d.jobs || d.jobBoard?.jobs || []);
      if (!jobs.length) continue;
      const b = ats === 'gh' ? await fetch(`https://boards-api.greenhouse.io/v1/boards/${slug}`).then(x => x.ok ? x.json() : null).catch(() => null) : null;
      const confirmed = _boardIsCompany(name, ats, jobs, b?.name);
      const titles = jobs.map(j => j.title || j.text).filter(Boolean);
      return { ats, slug, count: jobs.length, confirmed, sample: titles.slice(0, 3) };
    }
  }
  return null;
}
const _SIM_LABEL = { gh: 'Greenhouse', lever: 'Lever', ashby: 'Ashby' };
function renderSimilar(none = []) {
  const out = document.getElementById('similarResults'); if (!out) return;
  if (!_similar.length) { out.innerHTML = '<span style="color:var(--muted)">None of the suggested companies has a job board on Greenhouse, Lever or Ashby that I could find.</span>'; return; }
  out.innerHTML = _similar.map((c, i) => `<label style="display:flex;gap:8px;align-items:flex-start;margin-bottom:10px;line-height:1.5;cursor:pointer;">
      <input type="checkbox" data-i="${i}" style="margin-top:4px;">
      <span><button class="btn-small" id="sim-add-${i}" style="float:right;margin-left:10px;" onclick="event.preventDefault();addSimilarOne(${i})">Add to search</button><b>${escapeHtml(c.name)}</b> <span style="color:var(--muted)">${c.like ? 'Like ' + escapeHtml(c.like) + '. ' : ''}${_SIM_LABEL[c.ats]}, ${c.count} open role${c.count === 1 ? '' : 's'}${c.confirmed ? '' : '. Check the roles before adding: I could not confirm this board is the same company'}.</span><br>
      <span style="color:var(--muted)">For example: ${c.sample.map(escapeHtml).join('; ')}</span></span></label>`).join('')
    + '<button class="btn-primary" style="margin-top:6px;" onclick="addSimilarCompanies()">Add selected to my search</button>'
    + (none.length ? `<div style="color:var(--muted);margin-top:10px;">No board found on Greenhouse, Lever or Ashby for: ${none.map(escapeHtml).join(', ')}. They may use another job platform.</div>` : '');
}
// Adding puts a company on your tracked list, so every scan from now on reads its board.
function addSimilarOne(i) {
  const c = _similar[i]; if (!c || c._added) return;
  addSlugToList(_SIM_LABEL[c.ats], c.name, c.slug, null);
  c._added = true;
  const b = document.getElementById('sim-add-' + i);
  if (b) { b.textContent = 'Added to search'; b.disabled = true; }
  const cb = document.querySelector(`#similarResults input[data-i="${i}"]`); if (cb) { cb.checked = false; cb.disabled = true; }
}
function addSimilarCompanies() {
  const picked = [...document.querySelectorAll('#similarResults input[type=checkbox]:checked')].map(c => +c.dataset.i).filter(i => _similar[i] && !_similar[i]._added);
  if (!picked.length) return;
  picked.forEach(addSimilarOne);
  const out = document.getElementById('similarResults');
  out.insertAdjacentHTML('afterbegin', `<div style="color:var(--accent2);margin-bottom:8px;">Added ${picked.length} compan${picked.length === 1 ? 'y' : 'ies'} to your search. Every scan from now on reads their boards.</div>`);
}
window.addSimilarOne = addSimilarOne;
window.findSimilarCompanies = findSimilarCompanies;
window.addSimilarCompanies = addSimilarCompanies;

// After discovery: add only unambiguous matches — one board found for the company, the slug is the company's own name
// (a guessed short slug like a first word can belong to a different company), and it has open jobs. The rest stay
// listed with their Add buttons for the user to check.
function autoAddVerifiedCompanies(outId = 'slugFinderResults') {
  if (!_lastVerifyResults.length) return 0;
  const norm = x => String(x || '').toLowerCase().replace(/^the\s+/, '').replace(/[^a-z0-9]/g, '');
  const byName = {};
  for (const r of _lastVerifyResults) (byName[r.name] = byName[r.name] || []).push(r);
  let added = 0;
  for (const [name, rows] of Object.entries(byName)) {
    if (rows.length !== 1) continue;
    const r = rows[0];
    if (r.ats === 'Workday' || !(r.count > 0)) continue;
    const slug = norm(r.slug).replace(/(inc|hq|app)$/, '');
    if (slug !== norm(name)) continue;
    addSlugToList(r.ats, name, r.slug, null);
    added++;
  }
  const out = document.getElementById(outId);
  if (out) out.insertAdjacentHTML('afterbegin', '<div style="color:var(--accent2);margin-bottom:6px;">Added ' + added + ' compan' + (added === 1 ? 'y' : 'ies') + ' automatically. Check the rest below and press Add for any that look right.</div>');
  return added;
}

function addWorkdaySlugToList(name, tenant, board, wdNum, btn) {
  const custom = JSON.parse(localStorage.getItem('jf_custom_slugs') || '{"gh":[],"lever":[],"ashby":[],"workable":[],"teamtailor":[],"recruitee":[],"sr":[],"workday":[]}');
  if (!custom.workday) custom.workday = [];
  if (!custom.workday.some(([, t, b]) => t === tenant && b === board)) {
    custom.workday.push([name, tenant, board, wdNum]);
  }
  localStorage.setItem('jf_custom_slugs', JSON.stringify(custom));
  if (btn) { btn.textContent = '✓ Added'; btn.style.color = 'var(--accent2)'; btn.disabled = true; }
  renderSavedSlugs();
}

function addSlugToList(ats, name, slug, btn) {
  const bad = new Set(JSON.parse(localStorage.getItem('jf_bad_gh_slugs') || '[]'));
  bad.delete(slug);
  localStorage.setItem('jf_bad_gh_slugs', JSON.stringify([...bad]));

  const _csDefaults = '{"gh":[],"lever":[],"ashby":[],"workable":[],"teamtailor":[],"recruitee":[],"sr":[]}';
  const custom = JSON.parse(localStorage.getItem('jf_custom_slugs') || _csDefaults);
  if (!custom.workable) custom.workable = [];
  if (!custom.teamtailor) custom.teamtailor = [];
  if (!custom.recruitee) custom.recruitee = [];
  if (!custom.sr) custom.sr = [];
  GENERIC_ATS.forEach(a => { if (!custom[a.key]) custom[a.key] = []; });
  const _gKey = GENERIC_ATS.find(a => a.label === ats || a.label.replace(/\s+/g,'') === ats)?.key;
  const key = ats === 'Greenhouse' ? 'gh' : ats === 'Lever' ? 'lever' : ats === 'Ashby' ? 'ashby' : ats === 'Workable' ? 'workable' : ats === 'Teamtailor' ? 'teamtailor' : ats === 'SmartRecruiters' ? 'sr' : _gKey || 'recruitee';
  if (!custom[key].some(([, s]) => s === slug)) custom[key].push([name, slug]);
  localStorage.setItem('jf_custom_slugs', JSON.stringify(custom));

  if (btn) { btn.textContent = '✓ Added'; btn.style.color = 'var(--accent2)'; btn.disabled = true; }
  renderSavedSlugs();
}

function removeSlug(ats, slug) {
  const _csDefaults = '{"gh":[],"lever":[],"ashby":[],"workable":[],"teamtailor":[],"recruitee":[],"sr":[]}';
  const custom = JSON.parse(localStorage.getItem('jf_custom_slugs') || _csDefaults);
  if (!custom.workable) custom.workable = [];
  if (!custom.teamtailor) custom.teamtailor = [];
  if (!custom.recruitee) custom.recruitee = [];
  if (!custom.sr) custom.sr = [];
  if (!custom.workday) custom.workday = [];
  const key = ats;
  if (key === 'workday') {
    // slug for Workday is "tenant/board/wdN" — match on combined key
    custom.workday = custom.workday.filter(([, t, b, w]) => `${t}/${b}/wd${w||5}` !== slug);
  } else {
    custom[key] = (custom[key] || []).filter(([, s]) => s !== slug);
  }
  localStorage.setItem('jf_custom_slugs', JSON.stringify(custom));
  renderSavedSlugs();
}

function renderSavedSlugs() {
  const el = document.getElementById('savedSlugsList');
  if (!el) return;
  const _csDefaults = '{"gh":[],"lever":[],"ashby":[],"workable":[],"teamtailor":[],"recruitee":[],"sr":[]}';
  const custom = JSON.parse(localStorage.getItem('jf_custom_slugs') || _csDefaults);
  if (!custom.workable) custom.workable = [];
  if (!custom.teamtailor) custom.teamtailor = [];
  if (!custom.recruitee) custom.recruitee = [];
  if (!custom.sr) custom.sr = [];
  if (!custom.workday) custom.workday = [];
  const all = [
    ...custom.gh.map(([n, s]) => ({ n, s, ats: 'gh', label: 'GH' })),
    ...custom.lever.map(([n, s]) => ({ n, s, ats: 'lever', label: 'LV' })),
    ...custom.ashby.map(([n, s]) => ({ n, s, ats: 'ashby', label: 'AS' })),
    ...custom.workable.map(([n, s]) => ({ n, s, ats: 'workable', label: 'WK' })),
    ...custom.teamtailor.map(([n, s]) => ({ n, s, ats: 'teamtailor', label: 'TT' })),
    ...custom.recruitee.map(([n, s]) => ({ n, s, ats: 'recruitee', label: 'RC' })),
    ...custom.sr.map(([n, s]) => ({ n, s, ats: 'sr', label: 'SR' })),
    ...custom.workday.map(([n, t, b, w]) => ({ n, s: `${t}/${b}/wd${w||5}`, ats: 'workday', label: 'WD', _wdT: t, _wdB: b, _wdN: w||5 })),
  ];
  if (!all.length) { el.innerHTML = ''; return; }
  const pills = all.map(({ n, s, ats, label, _wdT, _wdB, _wdN }) =>
    `<span style="display:inline-flex;align-items:center;gap:4px;background:var(--surface2);border:1px solid var(--border2);border-radius:4px;padding:2px 6px;margin:2px 3px;font-family:'Source Sans 3',sans-serif;font-size:10px;">
      <span style="color:${ats==='workday'?'#0875e1':'var(--muted)'};font-size:9px;">${escapeHtml(label)}</span>
      <span style="color:var(--sub);">${escapeHtml(n)}</span>
      <button onclick="removeSlug('${_jsStr(ats)}','${_jsStr(s)}')" title="Remove" style="background:none;border:none;color:var(--muted);cursor:pointer;font-size:11px;padding:0 0 0 2px;line-height:1;" onmouseover="this.style.color='var(--danger)'" onmouseout="this.style.color='var(--muted)'">✕</button>
    </span>`
  ).join('');
  const wasOpen = el.dataset.open === '1';
  el.innerHTML = `
    <button onclick="const b=this.nextElementSibling;const open=b.style.display!=='none';b.style.display=open?'none':'block';this.parentElement.dataset.open=open?'0':'1';this.querySelector('.sa').textContent=open?'▸':'▾';" style="background:none;border:none;cursor:pointer;display:flex;align-items:center;gap:6px;padding:4px 0;width:100%;text-align:left;">
      <span class="sa" style="font-family:'Source Sans 3',sans-serif;font-size:10px;color:var(--muted);transition:transform 0.15s;">${wasOpen ? '▾' : '▸'}</span>
      <span style="font-family:'Source Sans 3',sans-serif;font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:var(--muted);">${all.length} saved companies</span>
    </button>
    <div style="display:${wasOpen ? 'block' : 'none'};margin-top:6px;line-height:2.4;">${pills}</div>`;
}

function saveBlockedCompanies() {
  const val = document.getElementById('blockedCompanies')?.value || '';
  localStorage.setItem('jf_blocked_companies', val);
}

function loadBlockedCompanies() {
  const saved = localStorage.getItem('jf_blocked_companies');
  if (saved) {
    const el = document.getElementById('blockedCompanies');
    if (el) el.value = saved;
  }
}

function getBlockedCompanies() {
  const raw = localStorage.getItem('jf_blocked_companies') || '';
  const manual = raw.split('\n').map(s => s.trim().toLowerCase()).filter(Boolean);
  const employer = getCurrentEmployer().toLowerCase();
  if (employer && !manual.includes(employer)) return [...manual, employer];
  return manual;
}

// ── Current employer ─────────────────────────────────────────────────────
function getCurrentEmployer() {
  return (document.getElementById('currentEmployer')?.value
    || localStorage.getItem('jf_current_employer')
    || (TUNED && OWNER?.currentEmployer) || '').trim();
}
function saveCurrentEmployer() {
  const v = (document.getElementById('currentEmployer')?.value || '').trim();
  localStorage.setItem('jf_current_employer', v);
}
function loadCurrentEmployer() {
  const saved = localStorage.getItem('jf_current_employer');
  const el = document.getElementById('currentEmployer');
  if (el && saved) el.value = saved;
}

// ── Dynamic filter chips ─────────────────────────────────────────────────
function renderFilterChips() {
  const wrap = document.getElementById('filterChipRow');
  if (!wrap) return;
  const employer = getCurrentEmployer();
  const minSal = parseInt(document.getElementById('minSal')?.value) || 0;
  const loc = (document.getElementById('location')?.value || '').toLowerCase();
  const chips = [];
  if (employer) chips.push({ type: 'red', text: `No ${employer} (current employer)` });

  // Location-derived exclusions
  if (TUNED && /boston|est|eastern/.test(loc)) {
    chips.push({ type: 'red', text: 'No hybrid outside Boston' });
    chips.push({ type: 'red', text: 'No non-EST timezone' });
  } else if (!TUNED && (getHomeLabel() || getHomeTz() !== 'any')) {
    if (getHomeLabel()) chips.push({ type: 'red', text: 'No hybrid outside ' + getHomeLabel().split(',')[0] });
    if (getHomeTz() !== 'any') chips.push({ type: 'red', text: 'Remote: ' + getHomeTz() + ' time zone' });
  } else if (/remote/.test(loc)) {
    chips.push({ type: 'red', text: 'Remote only' });
  }

  if (minSal > 0) chips.push({ type: 'red', text: `${getCurrencySymbol()}${(minSal / 1000).toFixed(0)}k+ only` });

  // Employment type chip
  const et = getEmpTypes();
  const etParts = [];
  if (et.full)     etParts.push('Full-time');
  if (et.part)     etParts.push('Part-time');
  if (et.contract) etParts.push('Contract');
  if (etParts.length < 3) chips.push({ type: 'red', text: etParts.join(' + ') + ' only' });

  // Region chip
  const region = getRegion();
  if (region.ukeu) chips.push({ type: 'green', text: 'UK/EU included' });
  else chips.push({ type: 'red', text: 'US only' });

  wrap.innerHTML = '<span class="filter-lbl">Filters:</span>'
    + chips.map(c => `<span class="fc fc-${c.type}">${c.text}</span>`).join('');
}

// ── Currency ─────────────────────────────────────────────────────────────
const CURRENCY_SYMBOLS = { USD:'$', EUR:'€', GBP:'£', CAD:'CA$' };

function getCurrencyCode() {
  return document.getElementById('currency')?.value || localStorage.getItem('jf_currency') || 'USD';
}
function getCurrencySymbol() {
  return CURRENCY_SYMBOLS[getCurrencyCode()] || getCurrencyCode() + ' ';
}
function saveCurrency() {
  const code = document.getElementById('currency')?.value || 'USD';
  localStorage.setItem('jf_currency', code);
  const lbl = document.getElementById('minSalLabel');
  if (lbl) lbl.textContent = `Min salary (${code}/yr)`;
  renderFilterChips();
}
function loadCurrency() {
  const saved = localStorage.getItem('jf_currency');
  if (saved) {
    const el = document.getElementById('currency');
    if (el) el.value = saved;
    const lbl = document.getElementById('minSalLabel');
    if (lbl) lbl.textContent = `Min salary (${saved}/yr)`;
  }
}

// ── Salary save ───────────────────────────────────────────────────────────
function saveMinSal() {
  const val = document.getElementById('minSal')?.value;
  if (!val) return;
  localStorage.setItem('jf_min_sal', val);
  renderFilterChips();
  const btn = document.getElementById('saveSalBtn');
  const status = document.getElementById('salSaveStatus');
  if (btn) { btn.textContent = '✓ Saved'; btn.style.color = 'var(--accent2)'; btn.style.borderColor = 'rgba(52,211,153,0.4)'; setTimeout(() => { btn.textContent = 'Save'; btn.style.color = ''; btn.style.borderColor = ''; }, 1800); }
  if (status) { status.textContent = `Saved ${getCurrencySymbol()}${parseInt(val).toLocaleString()} minimum`; setTimeout(() => { status.textContent = ''; }, 3000); }
}

// ── Score weights ────────────────────────────────────────────────────────
// "Best" defaults — role/industry/location weighted higher; seniority/salary slightly less.
// These reflect priorities: right role type > industry fit > remote/Boston > skills = salary ≈ seniority.
// Role raised (1.5→2.0) and location lowered (1.5→1.0) from the original defaults. At the old
// weights, Location's raw component max (35) combined with its 1.5× multiplier gave it an
// effective ceiling of 52.5 versus Role's 37.5 — location structurally outweighed role fit by
// 40% even before either was touched, which combined with location/salary being nearly "free"
// points for any well-paid remote listing (regardless of title) is why mismatched roles could
// keep scoring 80-90+ throughout this session until caught by a specific pattern or the AI
// ceiling. Role's effective max (50) is now the largest single component, ahead of Location (35)
// — location/salary already function as hard eligibility gates elsewhere in the pipeline
// ($150k+ only, US only, no-hybrid-outside-Boston toggles), so their marginal value as a
// *ranking* signal among jobs that already passed those gates should be secondary to role fit.
const WEIGHT_DEFAULTS = { role: 2.0, skills: 1.0, industry: 1.5, seniority: 0.75, location: 1.0, salary: 0.75 };

// Module-level cache — invalidated whenever weights are saved or reset.
// Prevents O(n) localStorage reads during normalizeJobScore (called for every job).
let _scoreWeightsCache = null;
function getScoreWeights() {
  if (_scoreWeightsCache) return _scoreWeightsCache;
  const s = JSON.parse(localStorage.getItem('jf_score_weights') || '{}');
  _scoreWeightsCache = {
    role:      s.role      ?? WEIGHT_DEFAULTS.role,
    skills:    s.skills    ?? WEIGHT_DEFAULTS.skills,
    industry:  s.industry  ?? WEIGHT_DEFAULTS.industry,
    seniority: s.seniority ?? WEIGHT_DEFAULTS.seniority,
    location:  s.location  ?? WEIGHT_DEFAULTS.location,
    salary:    s.salary    ?? WEIGHT_DEFAULTS.salary,
  };
  return _scoreWeightsCache;
}
function fmtW(v) { return (v % 1 === 0 ? v.toFixed(0) : v.toFixed(2).replace(/0$/, '')) + '×'; }
function updateWeights() {
  const dims = ['Role','Skills','Industry','Seniority','Location','Salary'];
  const W = {};
  for (const d of dims) {
    const el = document.getElementById('sw' + d);
    if (!el) continue;
    const v = parseFloat(el.value);
    W[d.toLowerCase()] = v;
    const vEl = document.getElementById('sw' + d + 'Val');
    if (vEl) vEl.textContent = fmtW(v);
  }
  localStorage.setItem('jf_score_weights', JSON.stringify(W));
  _scoreWeightsCache = null; // invalidate cache
  // Re-score all loaded jobs immediately
  if (currentJobs && currentJobs.length) {
    const minSal = parseInt(document.getElementById('minSal')?.value) || 140000;
    currentJobs = currentJobs.map(j => normalizeJobScore(j, minSal));
    applyView();
  }
}
function resetWeights() {
  for (const [k, v] of Object.entries(WEIGHT_DEFAULTS)) {
    const d = k.charAt(0).toUpperCase() + k.slice(1);
    const el = document.getElementById('sw' + d);
    if (el) el.value = v;
    const vEl = document.getElementById('sw' + d + 'Val');
    if (vEl) vEl.textContent = fmtW(v);
  }
  localStorage.removeItem('jf_score_weights');
  _scoreWeightsCache = null; // invalidate cache
  updateWeights();
}
function loadWeights() {
  const W = getScoreWeights();
  for (const [k, v] of Object.entries(W)) {
    const d = k.charAt(0).toUpperCase() + k.slice(1);
    const el = document.getElementById('sw' + d);
    if (el) el.value = v;
    const vEl = document.getElementById('sw' + d + 'Val');
    if (vEl) vEl.textContent = fmtW(v);
  }
}

// ── Search freshness cutoff ───────────────────────────────────────────────
function getFreshnessCutoff() {
  return parseInt(localStorage.getItem('jf_freshness_cutoff') || '45');
}
function saveFreshnessCutoff() {
  const v = document.getElementById('freshnessCutoff')?.value || '45';
  localStorage.setItem('jf_freshness_cutoff', v);
}
function loadFreshnessCutoff() {
  const saved = localStorage.getItem('jf_freshness_cutoff');
  const el = document.getElementById('freshnessCutoff');
  if (el && saved) el.value = saved;
}

// ── Employment type filter ────────────────────────────────────────────────
function getEmpTypes() {
  const saved = localStorage.getItem('jf_emp_types');
  if (saved) {
    try { return JSON.parse(saved); } catch {}
  }
  return { full: true, part: false, contract: false };
}
function saveEmpTypes() {
  const types = {
    full:     document.getElementById('empFull')?.checked     ?? true,
    part:     document.getElementById('empPart')?.checked     ?? false,
    contract: document.getElementById('empContract')?.checked ?? false,
  };
  // At least one must be checked
  if (!types.full && !types.part && !types.contract) {
    document.getElementById('empFull').checked = true;
    types.full = true;
  }
  localStorage.setItem('jf_emp_types', JSON.stringify(types));
  renderFilterChips();
}
function loadEmpTypes() {
  const t = getEmpTypes();
  const ef = document.getElementById('empFull');
  const ep = document.getElementById('empPart');
  const ec = document.getElementById('empContract');
  if (ef) ef.checked = t.full;
  if (ep) ep.checked = t.part;
  if (ec) ec.checked = t.contract;
}
// ── Region toggle (UK / EU) ──────────────────────────────────────────────
function getRegion() {
  const saved = localStorage.getItem('jf_region');
  if (saved) { try { return JSON.parse(saved); } catch {} }
  return { ukeu: false };
}
function saveRegion() {
  const r = { ukeu: document.getElementById('regionUKEU')?.checked ?? false };
  localStorage.setItem('jf_region', JSON.stringify(r));
  renderFilterChips();
}
function loadRegion() {
  const r = getRegion();
  const el = document.getElementById('regionUKEU');
  if (el) el.checked = r.ukeu;
}

function empTypeAllowsJob(j) {
  const t = getEmpTypes();
  const typeFld = (j.type || j.employmentType || j.categories?.commitment || '').toLowerCase();
  const titleFld = (j.title || '').toLowerCase();
  const isPartTime = /part.?time/i.test(typeFld) || /part.?time/i.test(titleFld);
  // `type` is unreliable: AI search reports "Full-time" for anything it can't confirm, and
  // direct-fetch ATS jobs default to 'Full-time' when the feed has no commitment field. The
  // scorer's concern line (score_flag) often says the truth ("independent contractor,
  // project-based") while type still says Full-time — so a contractor mention there counts too.
  const flagFld = (j.score_flag || '').toLowerCase();
  // Some postings only say it in the body ("Duration: 12 Months", "contract-to-hire") while `type` defaults to Full-time.
  const descFixedTerm = /\bduration:\s*\d+\s*(months?|weeks?)\b|\b\d+[- ]month contract\b|\bfixed[- ]term (contract|role|position|assignment)\b|\bcontract (duration|length|term)\b|\bcontract-to-hire\b|\btemp-to-perm\b|\bC2H\b|\b(?:role|job|employment|position|work) type\s*:\s*(?:contract|temporary|temp\b|freelance|fixed)|\bcontract\s+\d+\s*[- ]?months?\b|\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ]months?\s+(?:contract|assignment|engagement|term|temp)|\bW-?2,?\s*hourly\b|\bhourly,?\s*(?:W-?2|non-exempt|contract)|\bpaid hourly\b|\bhourly (?:contract|position|role|basis|rate of)\b|\bemployed through\s+(?:TCW|Insight Global|Randstad|Robert Half|Apex|Kforce|TEKsystems|Aerotek|Adecco|Manpower|Hays|Volt|Judge Group)/i.test(String(j.description || '')); // whole text: the type is often listed near the end
  const isContract = descFixedTerm || /\b(contract(or)?|freelanc\w*|temp(orary)?|contingent|fixed.?term|service.provider)\b/i.test(typeFld)
                  || /\b(contract(or)?|freelanc\w*|temp(orary)?|contingent|fixed.?term)\b|\(contract|\(freelanc/i.test(titleFld)
                  || /\b(?:\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[- ]months?\s+(?:contract|assignment|engagement)\b|\bcontract(or)?[- ]based\b|\bcontract (role|position|basis|work)\b|\b(independent|freelance) contractor\b|\bcontractor\b|\b1099\b|\bfreelance\b/.test(flagFld);
  if (isPartTime) return t.part;
  if (isContract) return t.contract;
  return t.full;
}

// AI web search reports "Full-time" for anything it can't confirm, but Lever and Ashby postings
// state the real employment type in their own (CORS-open) APIs — a PadSplit "Senior Data Analyst"
// found by AI search was labelled Full-time while Lever's data said Contract, so it sailed past
// the "Full-time only" filter. Look the real type up for AI-found jobs on those two boards.
async function enrichEmploymentTypes(jobs, signal) {
  const lev = /jobs\.lever\.co\/([^/?#]+)\/([0-9a-f-]{36})/i;
  const ash = /jobs\.ashbyhq\.com\/([^/?#]+)\/([0-9a-f-]{36})/i;
  const ashTypes = { FullTime: 'Full-time', PartTime: 'Part-time', Contract: 'Contract', Temporary: 'Temporary', Intern: 'Internship' };
  const ashBoards = new Map();
  await Promise.allSettled(jobs.filter(j => !j._raw && j.url).map(async j => {
    try {
      const lm = j.url.match(lev);
      if (lm) {
        const r = await fetch(`https://api.lever.co/v0/postings/${lm[1]}/${lm[2]}`, { signal });
        if (r.ok) { const c = (await r.json()).categories?.commitment; if (c) j.type = c; }
        return;
      }
      const am = j.url.match(ash);
      if (am) {
        if (!ashBoards.has(am[1])) ashBoards.set(am[1], fetch(`https://api.ashbyhq.com/posting-api/job-board/${am[1]}`, { signal }).then(r => r.ok ? r.json() : null).catch(() => null));
        const job = ((await ashBoards.get(am[1]))?.jobs || []).find(x => x.id === am[2]);
        if (job?.employmentType) j.type = ashTypes[job.employmentType] || job.employmentType;
      }
    } catch { /* keep the model's guess */ }
  }));
}

// ── Score threshold ──────────────────────────────────────────────────────
function updateScoreThreshold(val) {
  document.getElementById('scoreThresholdVal').textContent = val;
  const note = document.getElementById('scoreThresholdNote');
  if (note) note.textContent = val > 0 ? `hiding jobs below ${val}` : '';
  localStorage.setItem('jf_score_threshold', val);
  applyView();
}

function loadScoreThreshold() {
  const saved = localStorage.getItem('jf_score_threshold');
  if (saved) {
    const el = document.getElementById('scoreThreshold');
    if (el) el.value = saved;
    document.getElementById('scoreThresholdVal').textContent = saved;
    const note = document.getElementById('scoreThresholdNote');
    if (note && parseInt(saved) > 0) note.textContent = `hiding jobs below ${saved}`;
  }
}

// ── Block company from job card ──────────────────────────────────────────
// The scorer sometimes writes about the candidate in the third person; the card is read by them.
function _toYou(t) {
  if (!t) return t;
  const verb = v => ({ has: 'have', does: 'do', is: 'are', was: 'were', "hasn't": "haven't", "doesn't": "don't", "isn't": "aren't", "wasn't": "weren't" })[v.toLowerCase()]
    || (/(?:ss|sh|ch|x|z|o)es$/i.test(v) || /[^aeiou]uses$/i.test(v) ? v.slice(0, -2) : /ies$/i.test(v) ? v.slice(0, -3) + 'y' : /[^su]s$/i.test(v) ? v.slice(0, -1) : v);
  const cap = (src, out) => /^[A-Z]/.test(src) ? out[0].toUpperCase() + out.slice(1) : out;
  return String(t)
    .replace(/\b(he|she|the candidate)(\s+)(?:(also|still|already|never|only|clearly)\s+)?([a-z']+)\b/gi, (m, p, sp, adv, v) => cap(p, 'you') + sp + (adv ? adv + ' ' : '') + verb(v))
    .replace(/\b(he's|she's)\b/gi, m => cap(m, "you're"))
    .replace(/\b(his|her|the candidate's)\b/gi, m => cap(m, 'your'))
    .replace(/\b(himself|herself)\b/gi, m => cap(m, 'yourself'))
    .replace(/\b(him)\b/gi, m => cap(m, 'you'));
}
function _cleanCompany(c) {
  return String(c || '').replace(/\s+/g, ' ').trim()
    .replace(/\s*\((?:Ashby|SR|SmartRecruiters|Lever|Greenhouse|GH|Workable|Workday|Gem|Rippling|BambooHR|Pinpoint|iCIMS|Teamtailor|Recruitee)\)$/i, '')
    .replace(/,?\s+(?:LLC|L\.L\.C\.|Inc\.?|Ltd\.?|Limited|Corp\.?|Corporation|GmbH|PLC)$/i, '') || String(c || '');
}
function blockCompany(name) {
  name = _cleanCompany(name);
  const el = document.getElementById('blockedCompanies');
  const current = (el?.value || '').trim();
  const lines = current ? current.split('\n').map(l => l.trim()).filter(Boolean) : [];
  if (!lines.some(l => l.toLowerCase() === name.toLowerCase())) {
    lines.push(name);
    if (el) el.value = lines.join('\n');
    saveBlockedCompanies();
  }
  // Remove all jobs from this company from current view
  const lc = name.toLowerCase();
  currentJobs = currentJobs.filter(j => (j.company || '').toLowerCase() !== lc);
  logLine(`Blocked "${name}", removed from results`, 'filtered');
  applyView();
}

// ── Tailor resume for a specific job ─────────────────────────────────────
async function tailorResume(idx) {
  const j = currentJobs[idx];
  if (!j) return;
  const apiKey = getKey();
  if (!apiKey) { alert('Please set your API key first.'); return; }

  // Toggle existing panel
  let existing = document.getElementById('tailor-' + idx);
  if (existing?.dataset.failed) { existing.remove(); existing = null; }   // clicking again after an error retries
  if (existing) { existing.style.display = existing.style.display === 'none' ? 'block' : 'none'; return; }

  const card = document.getElementById('job-' + idx);
  if (!card) return;
  const div = document.createElement('div');
  div.id = 'tailor-' + idx;
  div.style.cssText = 'font-family:"Inter",sans-serif;font-size:13px;color:var(--sub);background:var(--surface2);border:1px solid var(--border);border-radius:8px;padding:14px 18px;margin-top:10px;line-height:1.7;';
  div.innerHTML = '<span style="font-family:\'Source Sans 3\',sans-serif;font-size:10px;color:var(--muted);">Analyzing job + your resume...</span>';
  card.appendChild(div);

  const resume = getActiveResume();
  const desc = j.description || '';
  try {
    const res = await anthroFetch({
      model: SONNET_MODEL,
      max_tokens: 800,
      messages: [{ role: 'user', content: `You are a resume optimization coach. Given this job posting and the candidate's current resume, provide specific, actionable suggestions to tailor the resume for this role. Focus on:
1. Which existing bullet points to emphasize or reword to match the job
2. Keywords from the job posting to naturally incorporate
3. Any experience gaps to address in a cover letter
4. How to frame the candidate's most recent role to align with this company's needs

JOB:
Title: ${j.title}
Company: ${j.company}
Location: ${j.location}
${desc ? 'Description: ' + desc.slice(0, 6000) : ''}
Why it matched: ${j.why || ''}

RESUME:
${resume}

Give 4-6 specific, concise bullet points. Format each as "→ suggestion". No preamble.` }]
    });
    const text = await _replyText(res);
    if (!text) throw new Error('Claude sent an empty reply. Try again.');
    div.innerHTML = '<div style="font-family:\'Source Sans 3\',sans-serif;font-size:10px;color:var(--accent);margin-bottom:8px;letter-spacing:0.05em;">RESUME TAILORING: ' + escapeHtml(j.company) + '</div><div style="white-space:pre-wrap;">' + escapeHtml(text) + '</div>';
  } catch(e) {
    div.dataset.failed = '1';
    div.innerHTML = '<span style="color:var(--danger);font-size:12px;">Error: ' + escapeHtml(e.message) + '</span>';
  }
}

const AGGREGATOR_SOURCES = new Set([
  'jobright', 'jobright.ai', 'simplify', 'simplify.jobs', 'otta', 'otta.com',
  'himalayas', 'remoteok', 'remote ok', 'we work remotely', 'ziprecruiter',
  'zip recruiter', 'dice', 'the muse', 'mediabistro', 'built in', 'builtin',
  'ladders', 'the ladders', 'glassdoor', 'careerbuilder', 'linkedin', 'indeed'
]);

function isAggregatorSource(source) {
  if (!source) return false;
  const s = source.toLowerCase();
  return [...AGGREGATOR_SOURCES].some(a => s.includes(a));
}

function _saveProfileResumeHash() {
  const currentText = getActiveResume();
  if (currentText) localStorage.setItem('jf_profile_resume_hash', resumeHashFn(currentText));
}

function saveResumeEdits() {
  const focused = document.getElementById('resume');
  const broad = document.getElementById('resumeBroad');
  if (focused) localStorage.setItem('jf_resume_focused', focused.value);
  if (broad) localStorage.setItem('jf_resume_broad', broad.value);
  // Clearing the broad resume while it is selected would leave nothing to score with, so go back to Focused.
  if (broad && !broad.value.trim() && broad.style.display === 'block') { applyResumeMode('focused'); localStorage.setItem('jf_resume_mode', 'focused'); }
  syncModeSwitch();
  const currentText = getActiveResume();
  // Warn if resume changed since last keyword analysis
  const storedHash = localStorage.getItem('jf_resume_hash');
  if (currentText && storedHash && storedHash !== resumeHashFn(currentText)) {
    const statusEl = document.getElementById('resumeAnalysisStatus');
    if (statusEl) {
      statusEl.innerHTML = 'Resume changed. <button onclick="analyzeResume()" style="background:none;border:none;color:var(--accent);cursor:pointer;font-family:\'Source Sans 3\',sans-serif;font-size:10px;padding:0;text-decoration:underline;">re-analyze →</button>';
      statusEl.style.color = 'var(--muted)';
    }
  }
  // Warn if resume changed since last profile generation
  const profileHash = localStorage.getItem('jf_profile_resume_hash');
  const regenStatus = document.getElementById('profileRegenStatus');
  if (currentText && profileHash && profileHash !== resumeHashFn(currentText)) {
    if (regenStatus && !regenStatus.textContent.includes('Generating') && !regenStatus.textContent.includes('Generated')) {
      regenStatus.textContent = 'Resume edited since last profile generation. Click ↺ Regenerate to update.';
      regenStatus.style.color = 'var(--accent)';
    }
  }
}

function loadResumeEdits() {
  const focused = localStorage.getItem('jf_resume_focused');
  const broad = localStorage.getItem('jf_resume_broad');
  const f = focused || (TUNED && OWNER?.resumeFocused) || '';
  const b = broad || (TUNED && OWNER?.resumeBroad) || '';
  if (f) document.getElementById('resume').value = f;
  if (b) document.getElementById('resumeBroad').value = b;
  // Restore the saved choice without re-analyzing anything; fall back to Focused if the broad resume is gone.
  applyResumeMode(localStorage.getItem('jf_resume_mode') === 'broad' && b ? 'broad' : 'focused');
}

// ── Setup Wizard ──────────────────────────────────────────────────────────────

function initProfile() {
  const s = localStorage.getItem('jf_profile_summary') || '';
  if (!s) { showSetupWizard(); return; }
  applyProfileToUI(s);
}

function applyProfileToUI(s) {
  // Use candidate's name from resume textarea (first non-empty line); fall back to profile-derived label
  const resumeEl = document.getElementById('resume');
  const resumeName = resumeEl?.value?.split('\n').find(l => l.trim())?.trim();
  const label = resumeName && resumeName.length <= 60 ? resumeName : 'Your Profile';
  // Extract job title from profile summary: "Candidate: 10yr Employer, Job Title."
  const titleMatch = s?.match(/Candidate:[^,]+,\s*([^.]+)\./);
  const profileTitle = titleMatch?.[1]?.trim();
  const previewLabel = profileTitle ? `${label} · ${profileTitle}` : label;

  const el = id => document.getElementById(id);
  if (el('cfgProfilePreview')) el('cfgProfilePreview').textContent = previewLabel;
  if (el('headerEyebrow')) el('headerEyebrow').textContent = 'Job Finder';
  if (el('headerTitle')) el('headerTitle').textContent = new Date().toLocaleDateString('en-US', { weekday: 'long' }) + "'s jobs";
  if (el('pageTitle')) el('pageTitle').textContent = 'Job Finder: ' + label;
  // Populate the inline profile summary editor so it's always visible in the config section
  if (el('profileSummaryEdit') && s) el('profileSummaryEdit').value = s;

  // Build a subtitle from location + salary fields
  const loc = el('location')?.value || '';
  const sal = el('minSal')?.value;
  const salFmt = sal ? 'from ' + getCurrencySymbol() + (parseInt(sal)/1000).toFixed(0) + 'k' : '';
  const _pt = getProfileTitles();
  const _what = _pt.perfect.length ? _pt.perfect.slice(0, 2).join(' and ') + ' roles' : (profileTitle ? profileTitle + ' roles' : 'roles that fit your resume');
  const _where = loc ? loc.charAt(0).toLowerCase() + loc.slice(1) : '';
  const _sentence = 'Looking for ' + [_what, _where, salFmt].filter(Boolean).join(', ') + '.';
  if (el('headerSub')) el('headerSub').innerHTML = escapeHtml(s && s.trim() ? _sentence : 'Set up your profile to get started.') + ' <button class="link-btn" onclick="openSettings()">Change</button>';
  el('jackProfile')?.classList.toggle('live', !!(s && s.trim()));
}

const WIZ_STEPS = 7;
const WIZ_NAMES = ['Key', 'Resume', 'Location', 'Skip', 'Profile', 'Companies', 'Go'];

function showSetupWizard() {
  const val = (id, v) => { const el = document.getElementById(id); if (el) el.value = v; };
  val('wApiKey', getKey());
  val('wLocation', getHomeArea());
  val('wTz', localStorage.getItem('jf_home_tz') || 'any');
  val('wEmployer', getCurrentEmployer());
  val('wSalary', document.getElementById('minSal')?.value || '100000');
  val('wResume', getActiveResume() || document.getElementById('resume')?.value || '');
  val('wSummaryPreview', localStorage.getItem('jf_profile_summary') || '');
  renderExclusionBoxes('wExclusions');
  ['wKeyStatus', 'wResumeStatus', 'wGenStatus', 'wSuggestStatus', 'wAddStatus'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = ''; });
  // Returning users with a key and resume start at the profile step; new users start at the beginning
  const start = getKey() && getActiveResume() && localStorage.getItem('jf_profile_summary') ? 3 : 1;
  wizardStep(start);
  const wiz = document.getElementById('setupWizard');
  if (wiz) wiz.style.display = 'flex';
}

function closeSetupWizard() {
  const wiz = document.getElementById('setupWizard');
  if (wiz) wiz.style.display = 'none';
}

function wizardStep(n) {
  for (let i = 1; i <= WIZ_STEPS; i++) {
    const el = document.getElementById('wStep' + i);
    if (el) el.style.display = i === n ? '' : 'none';
  }
  const bar = document.getElementById('wizBar');
  if (bar) bar.style.width = Math.round(n / WIZ_STEPS * 100) + '%';
  const steps = document.getElementById('wizSteps');
  if (steps) steps.innerHTML = WIZ_NAMES.map((name, i) =>
    `<span class="${i + 1 === n ? 'on' : i + 1 < n ? 'done' : ''}" onclick="${i + 1 < n ? 'wizardStep(' + (i + 1) + ')' : ''}">${i + 1 < n ? '✓' : i + 1} ${name}</span>`).join('');
  if (n === 6) wizRenderCompanies();
  if (n === 7) wizRenderSummary();
  document.querySelector('#setupWizard .wiz-box')?.scrollIntoView({ block: 'start' });
}

function _wizSay(id, msg, kind) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.style.color = kind === 'ok' ? 'var(--accent2)' : kind === 'err' ? 'var(--danger)' : 'var(--muted)';
}

function _wizSaveKey() {
  const key = document.getElementById('wApiKey').value.trim();
  if (!key) return '';
  localStorage.setItem('jf_key', key);
  const main = document.getElementById('apiKeyInput'); if (main) main.value = key;
  const ks = document.getElementById('keyStatus');
  if (ks) { ks.textContent = 'Key loaded from browser, ready to search.'; ks.style.color = 'var(--accent2)'; }
  document.getElementById('jackConnection')?.classList.add('live');
  return key;
}

// Checks the key with a tiny request (a few tokens, a fraction of a cent) so problems show up now, not mid-scan.
async function wizTestKey() {
  const key = document.getElementById('wApiKey').value.trim();
  if (!key) { _wizSay('wKeyStatus', 'Paste your key first.', 'err'); return false; }
  if (!/^sk-ant-/.test(key)) { _wizSay('wKeyStatus', 'That doesn\'t look like an Anthropic key. They start with sk-ant-.', 'err'); return false; }
  const btn = document.getElementById('wKeyTest');
  if (btn) btn.disabled = true;
  _wizSay('wKeyStatus', 'Checking…');
  const send = model => fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model, max_tokens: 16, messages: [{ role: 'user', content: 'Reply with OK.' }] }),
  });
  try {
    let res = await send(HAIKU_DEFAULT);
    if (res.status === 404) res = await send(HAIKU_PREV);
    if (res.ok) { _wizSaveKey(); _wizSay('wKeyStatus', '✓ Key works. You\'re connected.', 'ok'); return true; }
    let msg = ''; try { msg = (await res.json())?.error?.message || ''; } catch {}
    if (res.status === 401) _wizSay('wKeyStatus', 'Anthropic didn\'t accept that key. Copy it again from the console. It is only shown once, so you may need to create a new one.', 'err');
    else if (/credit balance|billing|purchase credits/i.test(msg)) { _wizSay('wKeyStatus', 'The key is valid but the account has no credit yet. Add some under Plans & Billing, then check again.', 'err'); _wizSaveKey(); }
    else if (res.status === 429 || res.status === 529) { _wizSay('wKeyStatus', '✓ Key accepted (Anthropic is busy right now, which is fine).', 'ok'); _wizSaveKey(); return true; }
    else _wizSay('wKeyStatus', `Check failed (HTTP ${res.status}${msg ? ': ' + msg.slice(0, 120) : ''}).`, 'err');
  } catch (e) {
    _wizSay('wKeyStatus', 'Couldn\'t reach Anthropic. Check your internet connection. (' + e.message + ')', 'err');
  } finally { if (btn) btn.disabled = false; }
  return false;
}

// Reads a resume file into the text box. Text files are read directly; PDFs are sent to Claude to pull the text out.
async function wizResumeFile(file) {
  if (!file) return;
  const box = document.getElementById('wResume');
  const name = file.name || 'file';
  if (/\.(docx?|pages|rtf)$/i.test(name)) { _wizSay('wResumeStatus', 'Word and Pages files can\'t be read here. Save it as a PDF (File → Save As / Export → PDF) and upload that, or paste the text.', 'err'); return; }
  if (file.size > 20 * 1024 * 1024) { _wizSay('wResumeStatus', 'That file is too big. Try a smaller PDF or paste the text.', 'err'); return; }
  if (!/\.pdf$/i.test(name) && file.type !== 'application/pdf') {
    box.value = (await file.text()).trim();
    _wizSay('wResumeStatus', '✓ Loaded ' + name, 'ok');
    return;
  }
  if (!getKey() && !_wizSaveKey()) { _wizSay('wResumeStatus', 'Reading a PDF needs your API key from step 1. Go back and add it, or paste the text instead.', 'err'); return; }
  _wizSay('wResumeStatus', 'Reading ' + name + ' with Claude, about 15 seconds…');
  try {
    const b64 = await new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(String(r.result).split(',')[1] || '');
      r.onerror = () => reject(r.error || new Error('could not read the file'));
      r.readAsDataURL(file);
    });
    const res = await anthroFetch({
      model: HAIKU_DEFAULT, max_tokens: 8000,
      messages: [{ role: 'user', content: [
        { type: 'document', source: { type: 'base64', media_type: 'application/pdf', data: b64 } },
        { type: 'text', text: 'This is a resume. Write out its full text as plain text, in the same order, keeping section headings, job titles, dates and bullet points (use "- " for bullets). Do not summarize, fix or add anything. Output only the resume text.' },
      ] }],
    });
    if (!res.ok) { let m = ''; try { m = (await res.json())?.error?.message || ''; } catch {} throw new Error(m || 'HTTP ' + res.status); }
    const data = await res.json();
    const text = (data.content || []).filter(b => b.type === 'text').map(b => b.text).join('\n').trim();
    if (!text) throw new Error('no text came back');
    box.value = text;
    _wizSay('wResumeStatus', '✓ Read ' + name + '. Check the text below looks right.', 'ok');
  } catch (e) {
    _wizSay('wResumeStatus', 'Couldn\'t read that PDF (' + e.message + '). Paste the text instead.', 'err');
  }
}

function _wizSavePrefs() {
  const home = document.getElementById('wLocation').value.trim();
  const tz = document.getElementById('wTz')?.value || 'any';
  const sal = document.getElementById('wSalary').value;
  if (sal) { const ms = document.getElementById('minSal'); if (ms) { ms.value = sal; ms.dispatchEvent(new Event('change')); } }
  if (TUNED) {
    // Owner build: match the free text to one of the location presets
    const locSel = document.getElementById('location');
    if (home && locSel) {
      const matched = [...locSel.options].find(o => o.value.toLowerCase().includes(home.toLowerCase()) || home.toLowerCase().includes(o.value.toLowerCase().split(',')[0]));
      locSel.value = matched ? matched.value : locSel.options[0].value;
    }
  } else {
    localStorage.setItem('jf_home_area', home);
    localStorage.setItem('jf_home_tz', tz);
    _homeReCache = null;
    const emp = document.getElementById('wEmployer')?.value.trim() || '';
    localStorage.setItem('jf_current_employer', emp);
    const ce = document.getElementById('currentEmployer'); if (ce) ce.value = emp;
    const locSel = document.getElementById('location');
    if (locSel) { locSel.value = home ? locSel.options[0].value : 'Fully remote, US only'; localStorage.setItem('jf_location', locSel.value); }
    loadHomePrefs();
  }
  renderFilterChips();
}

async function wizNext(n) {
  if (n === 1) {
    if (!document.getElementById('wApiKey').value.trim()) { _wizSay('wKeyStatus', 'Paste your key to continue, or choose "I\'ll do this later".', 'err'); return; }
    const st = document.getElementById('wKeyStatus').textContent;
    if (!st.startsWith('✓') && !(await wizTestKey())) return;
  }
  if (n === 2) {
    const text = document.getElementById('wResume').value.trim();
    if (text.length < 200) { _wizSay('wResumeStatus', text ? 'That looks too short for a resume. Paste the whole thing.' : 'Upload or paste your resume to continue.', 'err'); return; }
    const r = document.getElementById('resume'), rb = document.getElementById('resumeBroad');
    if (r) r.value = text;
    if (rb) rb.value = text;
    saveResumeEdits();
  }
  if (n === 3) _wizSavePrefs();
  wizardStep(n + 1);
}

// Shared profile-generation core used by both the config-tab regen button and the setup wizard.
// Returns the generated summary string, or throws on failure.
async function _generateProfileSummaryText(resume, { loc = 'Remote', minSal = 140000, industries = [], model = null } = {}) {
  const _model = model || document.getElementById('modelSelect')?.value || HAIKU_DEFAULT;
  const industryLine = industries.length ? `\nTarget industries: ${industries.join(', ')}` : '';
  // 2000 was too tight: a real resume (3368 chars) got truncated mid-bullet, silently dropping
  // the entire SKILLS section and two prior roles from what the model ever saw — every
  // regeneration would keep losing the same content, not just picking different words for it.
  // 8000 covers any realistic resume (including the "broad" full-text field) with room to spare.
  const prompt = `You are helping a job seeker create a concise search profile for an automated job finder tool.\n\nResume:\n${resume.slice(0, 8000)}${industryLine}\n\nLocation: ${loc}\nMin salary: $${minSal.toLocaleString()}/yr\n\nGenerate a single search profile string (150-200 words) in EXACTLY this format — fill in the brackets based on their actual background:\n"Candidate: [X]yr [primary employer/background]. Skills: [6-8 most relevant skills]. [If not an engineer/developer: NOT an engineer — no code, no ML building.] PERFECT titles: [5-7 ideal job titles that exactly match their background]. STRONG titles: [4-5 good titles where they bring most skills]. ADJACENT (right team, not exact fit): [3-4 adjacent roles]. Non-fits: [4-6 role types to exclude]."\n\nBase every skill and title on language and specifics that actually appear in the resume above (job titles, named projects, explicit skills-section entries) rather than generic paraphrases — if the resume has an explicit "Skills" or "Summary" line, prioritize pulling terms from it directly. Output ONLY the profile string — no preamble, no explanation.`;
  const res = await anthroFetch({ model: _model, max_tokens: 1500, messages: [{ role: 'user', content: prompt }] });
  if (!res.ok) { const e = await res.json().catch(() => ({})); throw new Error(e?.error?.message || `HTTP ${res.status}`); }
  const data = await res.json();
  const summary = _respText(data);
  if (!summary) throw new Error('Empty response from Claude');
  return summary;
}

async function regenProfileFromResume() {
  const apiKey = getKey();
  if (!apiKey) { alert('API key required. Add it in the config section below.'); return; }
  const _broadEl = document.getElementById('resumeBroad');
  const isBroad = _broadEl && _broadEl.style.display === 'block';
  const resume = (isBroad ? _broadEl : document.getElementById('resume'))?.value.trim();
  if (!resume) { alert('No resume found. Paste your resume in the Resume section first.'); return; }
  const btn = document.getElementById('regenProfileBtn');
  const status = document.getElementById('profileRegenStatus');
  btn.disabled = true; btn.textContent = 'Generating…';
  status.textContent = 'Calling Claude, takes ~10 seconds…';
  status.style.color = 'var(--accent)';
  try {
    const summary = await _generateProfileSummaryText(resume, {
      loc: document.getElementById('location')?.value || 'Remote',
      minSal: parseInt(document.getElementById('minSal')?.value) || 140000,
    });
    document.getElementById('profileSummaryEdit').value = summary;
    _saveProfileResumeHash();
    status.textContent = 'Generated. Review the titles above then click save.';
    status.style.color = 'var(--accent2)';
  } catch(e) {
    status.textContent = 'Error: ' + e.message;
    status.style.color = 'var(--danger)';
  } finally {
    btn.disabled = false; btn.textContent = '↺ Regenerate';
  }
}

async function generateProfileSummary() {
  if (!getKey() && !_wizSaveKey()) { wizardStep(1); _wizSay('wKeyStatus', 'Add your API key first.', 'err'); return; }
  const resume = document.getElementById('wResume').value.trim();
  if (!resume) { wizardStep(2); return; }
  const industries = [...document.querySelectorAll('#wIndustries input:checked')].map(cb => cb.value);
  const home = document.getElementById('wLocation').value.trim();
  const tz = document.getElementById('wTz')?.value || 'any';
  const location = (home ? 'Remote, or hybrid/on-site in ' + home : 'Remote only') + (tz !== 'any' ? ' (' + tz + ' time zone)' : '');
  const salary = parseInt(document.getElementById('wSalary').value) || 100000;
  const btn = document.getElementById('wGenBtn');
  btn.disabled = true; btn.textContent = 'Writing…';
  _wizSay('wGenStatus', 'Claude is reading your resume, about 10 seconds…');
  try {
    const summary = await _generateProfileSummaryText(resume, { loc: location, minSal: salary, industries, model: SONNET_MODEL });
    document.getElementById('wSummaryPreview').value = summary;
    _wizSay('wGenStatus', '');
    wizardStep(5);
  } catch (e) {
    _wizSay('wGenStatus', 'Error: ' + e.message, 'err');
  } finally {
    btn.disabled = false; btn.textContent = 'Write my search profile';
  }
}

function wizSaveProfile() {
  const summary = document.getElementById('wSummaryPreview').value.trim();
  if (!summary) { wizardStep(4); return; }
  localStorage.setItem('jf_profile_summary', summary);
  _saveProfileResumeHash();
  applyProfileToUI(summary);
  try { checkResumeAnalysis(); } catch {}
  wizardStep(6);
}

function _wizTrackedCount() {
  const lists = [ghSlugs, levSlugs, ashbySlugs, workableSlugs, teamtailorSlugs, recruiteeSlugs, srSlugs, ...GENERIC_ATS.map(a => a.getSlugs())];
  return new Set(lists.flat().map(([n]) => n)).size;
}

function wizRenderCompanies() {
  const cnt = document.getElementById('wTrackedCount');
  if (cnt) cnt.textContent = _wizTrackedCount().toLocaleString();
  const active = new Set(getActiveIndustries());
  const packs = document.getElementById('wPacks');
  if (packs) packs.innerHTML = Object.keys(INDUSTRY_GROUPS).map(ind =>
    `<label class="wiz-ind"><input type="checkbox" value="${escapeHtml(ind)}" ${active.has(ind) ? 'checked' : ''}> ${escapeHtml(ind)} <span class="opt-muted" style="margin-left:auto;font-size:10px;">${INDUSTRY_GROUPS[ind].length}</span></label>`).join('');
}

async function wizSuggestCompanies() {
  _wizSay('wSuggestStatus', 'Claude is picking companies, then each one is checked for a job board. About a minute.');
  await discoverCompanies({ btnId: 'wSuggestBtn', outId: 'wSuggestList', btnLabel: 'Suggest more companies' });
  const added = autoAddVerifiedCompanies('wSuggestList');
  _wizSay('wSuggestStatus', added ? `✓ Added ${added} compan${added === 1 ? 'y' : 'ies'} to your scan.` : '', 'ok');
}

async function wizAddCompany() {
  await findCompanySlugs('wAddCompany', 'wAddStatus');
}

function wizFinishCompanies() {
  const picked = [...document.querySelectorAll('#wPacks input:checked')].map(cb => cb.value);
  localStorage.setItem('jf_industry_filter', JSON.stringify(picked));
  renderScanIndustryFilter();
  try { renderSavedSlugs(); } catch {}
  wizardStep(7);
}

function wizRenderSummary() {
  const el = document.getElementById('wSummary');
  if (!el) return;
  const t = getProfileTitles();
  const home = TUNED ? (OWNER?.homeLabel || '') : getHomeArea();
  const tz = TUNED ? 'eastern' : (localStorage.getItem('jf_home_tz') || 'any');
  let custom = 0;
  try { custom = Object.values(JSON.parse(localStorage.getItem('jf_custom_slugs') || '{}')).flat().length; } catch {}
  const packs = getActiveIndustries();
  const sal = parseInt(document.getElementById('minSal')?.value) || 0;
  const skip = EXCLUSION_OPTIONS.filter(([k]) => getExclusions().has(k)).map(([, l]) => l);
  const row = (k, v) => `<div><span>${k}</span><b>${v}</b></div>`;
  el.innerHTML = [
    row('Looking for', escapeHtml([...t.perfect, ...t.strong].slice(0, 4).join(', ') || 'titles from your profile')),
    row('Where', escapeHtml('Remote' + (tz !== 'any' ? ' (' + tz + ')' : '') + (home ? ', or hybrid near ' + home : ' only'))),
    row('Pay', sal ? getCurrencySymbol() + Math.round(sal / 1000) + 'k+' : 'any'),
    row('Skipping', escapeHtml(TUNED ? 'your tuned rules' : (skip.join(', ') || 'nothing'))),
    row('Companies', packs.length ? escapeHtml(packs.join(', ')) + (custom ? ` + ${custom} you added` : '') : `all ${_wizTrackedCount().toLocaleString()} tracked` + (custom ? ` (incl. ${custom} you added)` : '')),
  ].join('');
}

function wizRunFirstScan() {
  closeSetupWizard();
  _wizToast('✓ Setup saved. Starting your first scan…');
  setTimeout(() => runSearch(false, true), 300);
}

function _wizToast(text) {
  const banner = document.createElement('div');
  banner.style.cssText = 'position:fixed;top:20px;right:20px;background:var(--surface);border:1px solid var(--accent2);border-radius:8px;padding:12px 16px;font-family:"Source Sans 3",sans-serif;font-size:12px;color:var(--accent2);z-index:9998;pointer-events:none;';
  banner.textContent = text;
  document.body.appendChild(banner);
  setTimeout(() => banner.remove(), 3000);
}

// Kept for older buttons that still call it

function initKeyField() {
  const saved = localStorage.getItem('jf_key');
  if (saved) {
    document.getElementById('apiKeyInput').value = saved;
    document.getElementById('keyStatus').textContent = 'Key loaded from browser, ready to search.';
    document.getElementById('keyStatus').style.color = 'var(--accent2)';
  }
  document.getElementById('jackConnection')?.classList.toggle('live', !!saved);
  let savedModel = localStorage.getItem('jf_model');
  // One-time: browsers that saved the old default (Haiku 4.5) move to Haiku 5.5; choosing 4.5 again afterwards sticks.
  if (!localStorage.getItem('jf_model_h55') && (!savedModel || savedModel === HAIKU_PREV)) { savedModel = HAIKU_DEFAULT; localStorage.setItem('jf_model', savedModel); }
  localStorage.setItem('jf_model_h55', '1');
  // A browser that saved an earlier Sonnet or Opus moves to the current one.
  const _moved = { 'claude-sonnet-4-6': SONNET_MODEL, 'claude-opus-4-6': OPUS_MODEL }[savedModel];
  if (_moved) { savedModel = _moved; localStorage.setItem('jf_model', savedModel); }
  if (savedModel) {
    const sel = document.getElementById('modelSelect');
    if (sel) sel.value = savedModel;
  }
}

// ── State ──────────────────────────────────────────────────────────────────
let countdownTimer = null;
let countdownTotal = 0;
let countdownLeft = 0;
let currentTone = 'professional';
let currentJob = null;
let cfgOpen = {};
let abortController = null;
// Guards against overlapping scans — runSearch() has three independent trigger paths (manual
// button, the 24h AUTO-REFRESH toggle, the separate 24h ATS-auto-scan checkbox) and none of
// them previously checked whether a scan was already in flight before starting another.
let _scanRunning = false;
let currentView = 'all';
let currentJobs = [];
let droppedJobs = [];
// The list's industry chips and Settings > Industries (which companies get scanned) used to share
// 'jf_industry_filter'; a scan pick like '["Gaming"]' then filtered the list to an industry named
// '["Gaming"]' and showed nothing. The list now has its own key; untangle values saved the old way.
(() => {
  const v = localStorage.getItem('jf_industry_filter');
  if (v != null && !v.trim().startsWith('[')) {
    if (!localStorage.getItem('jf_view_industry')) localStorage.setItem('jf_view_industry', v);
    localStorage.setItem('jf_industry_filter', '[]');
  }
})();
let activeIndustryFilter = localStorage.getItem('jf_view_industry') || 'all';
let activeSourceFilter = 'all';  // 'all' | 'ats' | 'web'
let filterText = '';             // live text search across title + company
let _resumeKwsCache = null;      // lazily loaded, reset when localStorage changes

// ── localStorage helpers ───────────────────────────────────────────────────
// Keys stored on disk via local backend (no quota limits, survives browser clears)
const DISK_KEYS = new Set(['jf_cache', 'jf_pool', 'jf_seen', 'jf_favs', 'jf_dismissed',
  'jf_applied', 'jf_status', 'jf_saved_details', 'jf_prev_urls', 'jf_dismiss_reasons',
  'jf_scan_snapshot', 'jf_scan_snapshot_prev', 'jf_posting_watch', 'jf_dismiss_signals', 'jf_browser_settings', 'jf_auto_scan']);
const _disk = {}; // memory mirror loaded at startup
let _diskOk = false;

// Called once at startup — loads all disk-backed keys into memory
async function loadDiskStore() {
  // Retried: right after login or a restart the page can load before the backend is up, and falling back at once
  // showed an empty list and kept that session's saves only in the browser, where the next load ignored them.
  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const r = await fetch(`${BACKEND}/api/store`);
      if (r.ok) { Object.assign(_disk, await r.json()); _diskOk = true; return; }
    } catch { /* not up yet, or not running */ }
    await new Promise(res => setTimeout(res, 1000));
  }
}
const _diskReady = loadDiskStore();

// Each tab keeps its own copy of the saved data and writes whole lists back, so without this an older tab
// would overwrite what a newer one saved. Every write is passed to the other open tabs.
const _tabs = typeof BroadcastChannel === 'function' ? new BroadcastChannel('jf-store') : null;
if (_tabs) _tabs.onmessage = async ({ data }) => {
  await _diskReady;
  _disk[data.k] = data.v;
  if (_scanRunning) return;
  if (data.k === 'jf_cache' && data.v?.jobs) {
    const minSal = parseInt(document.getElementById('minSal')?.value) || 140000;
    setScoringContext(data.v.jobs);
    currentJobs = data.v.jobs.map(j => normalizeJobScore(j, minSal));
    setScoringContext(null);
  }
  if (currentJobs.length) { updateTabCounts(); applyView(); }
};

const LS = {
  get: k => {
    if (DISK_KEYS.has(k) && _diskOk) return _disk[k] ?? null;
    try { return JSON.parse(localStorage.getItem(k)); } catch { return null; }
  },
  set: (k, v) => {
    if (DISK_KEYS.has(k) && _diskOk) {
      _disk[k] = v;
      _tabs?.postMessage({ k, v });
      fetch(`${BACKEND}/api/store/${encodeURIComponent(k)}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(v),
      }).catch(() => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} });
      return;
    }
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch(e) {
      if (k === 'jf_cache' && v?.jobs) {
        try {
          const slim = { ...v, jobs: v.jobs.map(j => j.description ? { ...j, description: j.description.slice(0, 500) } : j) };
          localStorage.setItem(k, JSON.stringify(slim));
          console.warn('[LS] jf_cache trimmed descriptions to 500 chars to fit storage quota');
          return;
        } catch {}
      }
      console.warn('[LS] quota exceeded for', k, '— skipping write');
    }
  },
};

const KEYS = {
  cache:        'jf_cache',
  seen:         'jf_seen',
  favs:         'jf_favs',
  applied:      'jf_applied',
  status:       'jf_status',
  dismissed:    'jf_dismissed',
  savedDetails: 'jf_saved_details',
  prevUrls:     'jf_prev_urls',
  pool:         'jf_pool',  // persistent job pool across all searches
  dismissReasons: 'jf_dismiss_reasons', // url -> one-click reason picked when dismissing
};

function getSet(key) { return new Set(LS.get(key) || []); }
// A job that needs you in an office somewhere else: its location names a place that isn't home, says nothing
// about remote, and scored 0 for location. Vague locations ("United States", "3 Locations") are left alone.
const _officeElsewhere = j => {
  const loc = String(j.location || '').trim().toLowerCase();
  return j.score_location === 0 && !getHomeRe().test(loc) && !/remote|anywhere|distributed/.test(loc)
    && !/^(|unknown|united states( of america)?|usa?|us only|north america|americas?|\d+ locations?)$/.test(loc);
};
// Jobs to list and count. Anything you saved, applied to or are tracking always stays.
function listedJobs() {
  const dismissed = getSet(KEYS.dismissed);
  const kept = new Set([...getSet(KEYS.favs), ...getSet(KEYS.applied), ...Object.keys(LS.get(KEYS.status) || {})]);
  return currentJobs.filter(j => !dismissed.has(j.url) && (kept.has(j.url) || !_officeElsewhere(j)));
}
function saveSet(key, set) { LS.set(key, [...set]); }

function markSeen(url) { if (!url) return; const s = getSet(KEYS.seen); s.add(url); saveSet(KEYS.seen, s); }
function toggleFav(url) { const s = getSet(KEYS.favs); s.has(url) ? s.delete(url) : s.add(url); saveSet(KEYS.favs, s); }
// One-click reason captured when dismissing — cheap to collect, and unlike "applied"/"saved"
// (which need months of volume to say anything), a handful of dismiss reasons can show a real
// pattern in what's NOT landing (e.g. mostly "comp too low") much sooner. Not surfaced anywhere
// yet — just reliably recorded so it's there to look at once there's enough of it.
const DISMISS_REASONS = {
  comp: 'Comp too low', seniority: 'Wrong seniority', company: 'Not this company', fit: 'Not a fit',
};
function saveDismissReason(url, reasonKey) {
  if (!url || !reasonKey) return;
  const m = LS.get(KEYS.dismissReasons) || {};
  m[url] = reasonKey;
  LS.set(KEYS.dismissReasons, m);
}
function dismiss(url, reasonKey) {
  const s = getSet(KEYS.dismissed); s.add(url); saveSet(KEYS.dismissed, s);
  saveDismissReason(url, reasonKey);
  _recordDismissSignal(url, reasonKey);
  // Job data stays in cache/currentJobs — jobCard()/updateTabCounts() already hide anything
  // in the dismissed set, and "restore dismissed" only works if the data is still there.
  applyView();
}

function getStatusData(url) {
  if (!url) return null;
  const m = LS.get(KEYS.status) || {};
  if (!m[url]) {
    if (getSet(KEYS.applied).has(url)) return { status: 'applied' };
    return null;
  }
  if (typeof m[url] === 'string') return { status: m[url] };
  return m[url];
}

function getStatus(url) {
  const d = getStatusData(url);
  return d ? (d.status || '') : '';
}

function setStatus(url, val) {
  if (!url) return;
  const m = LS.get(KEYS.status) || {};
  if (val) {
    const existing = m[url] && typeof m[url] === 'object' ? m[url] : {};
    if (!existing.dateApplied && val === 'applied') existing.dateApplied = new Date().toISOString().split('T')[0];
    m[url] = { ...existing, status: val };
  } else {
    delete m[url];
  }
  LS.set(KEYS.status, m);
  const applied = getSet(KEYS.applied);
  if (val) applied.add(url); else applied.delete(url);
  saveSet(KEYS.applied, applied);
}

function saveStatusField(url, field, value) {
  if (!url) return;
  const m = LS.get(KEYS.status) || {};
  if (!m[url]) return;
  if (typeof m[url] === 'string') m[url] = { status: m[url] };
  m[url][field] = value;
  LS.set(KEYS.status, m);
}
function changeStatus(url, idx, val) {
  setStatus(url, val);
  markSeen(url);
  const savedDetails = LS.get(KEYS.savedDetails) || {};
  const job = currentJobs.find(j => j.url === url) || savedDetails[url];
  if (job) {
    if (val) savedDetails[url] = job;
    else if (!getSet(KEYS.favs).has(url)) delete savedDetails[url];
    LS.set(KEYS.savedDetails, savedDetails);
  }
  const sel = document.getElementById('status-' + idx);
  if (sel) sel.className = 'status-select' + (val ? ' status-' + val : '');
  const card = document.getElementById('job-' + idx);
  if (card) card.classList.toggle('is-applied', !!val);
  updateTabCounts();
}
function clearDismissed() {
  const count = getSet(KEYS.dismissed).size;
  LS.set(KEYS.dismissed, []);
  applyView();
  showToast(count ? `Restored ${count} dismissed job${count === 1 ? '' : 's'}` : 'No dismissed jobs to restore');
}

function clearStaleJobs() {
  const STALE_DAYS = 14;
  const cutoff = Date.now() - STALE_DAYS * 24 * 60 * 60 * 1000;
  const favs = getSet(KEYS.favs);
  const applied = getSet(KEYS.applied);
  const before = currentJobs.length;
  const staleUrls = new Set();
  // Never remove jobs the user has saved or applied to
  currentJobs = currentJobs.filter(j => {
    if (j.url && (favs.has(j.url) || applied.has(j.url))) return true;
    if (!j.firstSeen || j.firstSeen >= cutoff) return true;
    if (j.url) staleUrls.add(j.url);
    return false;
  });
  // Dismiss stale URLs so re-scans don't re-add them
  if (staleUrls.size) {
    const dismissed = getSet(KEYS.dismissed);
    staleUrls.forEach(u => dismissed.add(u));
    LS.set(KEYS.dismissed, [...dismissed]);
  }
  const removed = before - currentJobs.length;
  // Sync to cache
  const cached = LS.get(KEYS.cache);
  if (cached?.jobs) {
    cached.jobs = cached.jobs.filter(j => currentJobs.some(c => c.url === j.url));
    LS.set(KEYS.cache, cached);
  }
  // Prune pool too
  const pool = LS.get(KEYS.pool) || {};
  Object.keys(pool).forEach(url => { if (!currentJobs.some(j => j.url === url)) delete pool[url]; });
  LS.set(KEYS.pool, pool);
  // Clear HN seen-comment IDs for removed jobs so they can resurface on the next scan
  try {
    const _hnSeenKey = 'jf_seen_hn_comments';
    const _hnRaw = JSON.parse(localStorage.getItem(_hnSeenKey) || '{"month":"","ids":[]}');
    const _remainingHnIds = new Set(currentJobs.map(j => j._hnCommentId).filter(Boolean));
    _hnRaw.ids = (_hnRaw.ids || []).filter(id => _remainingHnIds.has(id));
    localStorage.setItem(_hnSeenKey, JSON.stringify(_hnRaw));
  } catch {}
  const btn = document.getElementById('clearStaleBtn');
  if (btn) { btn.textContent = removed ? `removed ${removed}` : 'none to remove'; btn.disabled = true; }
  applyView();
}

// Both scan buttons are disabled while any scan runs; the one that started it shows progress.
function _scanBtnsBusy(btn, text) {
  ['goBtn', 'atsScanBtn'].forEach(id => { const b = document.getElementById(id); if (b) { b.dataset.label = b.dataset.label || b.textContent; b.disabled = true; } });
  if (btn) btn.textContent = text;
}
function _scanBtnsIdle() {
  ['goBtn', 'atsScanBtn'].forEach(id => { const b = document.getElementById(id); if (b) { b.disabled = false; if (b.dataset.label) b.textContent = b.dataset.label; } });
}
function stopSearch() {
  if (abortController) { abortController.abort(); abortController = null; }
  _scanBtnsIdle();
  document.getElementById('stopBtn').style.display = 'none';
  clearLog();
  document.getElementById('results').innerHTML = `<div class="empty"><div class="empty-h">Search stopped.</div><div class="empty-s">Hit search again whenever you're ready.</div></div>`;
}

// ── Config toggle ──────────────────────────────────────────────────────────
// Which resume the scan scores against. Applying only switches what is shown; setResumeMode also remembers the choice.
function applyResumeMode(mode) {
  document.querySelectorAll('.resume-tab').forEach(b => b.classList.toggle('active', b.dataset.mode === mode));
  const focused = document.getElementById('resume');
  const broad = document.getElementById('resumeBroad');
  const label = document.getElementById('resumeLabel');
  if (mode === 'broad') {
    focused.style.display = 'none';
    broad.style.display = 'block';
    label.textContent = 'Broad resume: universal language for all industries';
  } else {
    focused.style.display = 'block';
    broad.style.display = 'none';
    label.textContent = 'Focused resume: tailored to your target industries';
  }
  syncModeSwitch();
}
function setResumeMode(mode) {
  applyResumeMode(mode);
  localStorage.setItem('jf_resume_mode', mode);
  renderFilterChips(); // reflect focused/broad in chip row
  checkResumeAnalysis(); // this mode's resume may not have been analyzed yet, or may be stale
}
// The front-page switch only appears once a second (broad) resume exists; without one there is nothing to choose.
function syncModeSwitch() {
  const wrap = document.getElementById('modeSwitch');
  if (!wrap) return;
  const hasBroad = !!document.getElementById('resumeBroad')?.value.trim();
  wrap.hidden = !hasBroad;
  const broad = document.getElementById('resumeBroad')?.style.display === 'block';
  document.getElementById('modeFocusedBtn')?.classList.toggle('active', !broad);
  document.getElementById('modeBroadBtn')?.classList.toggle('active', broad);
  document.getElementById('modeFocusedBtn')?.setAttribute('aria-pressed', String(!broad));
  document.getElementById('modeBroadBtn')?.setAttribute('aria-pressed', String(broad));
  const hint = document.getElementById('modeSwitchHint');
  if (hint) hint.textContent = broad ? 'Universal wording that fits any industry.' : 'Tailored to your target industries.';
}

function getActiveResume() {
  const broad = document.getElementById('resumeBroad');
  return broad && broad.style.display === 'block' ? broad.value.trim() : document.getElementById('resume').value.trim();
}

function toggleCfg(id) {
  cfgOpen[id] = !cfgOpen[id];
  document.getElementById('cfg' + id.charAt(0).toUpperCase() + id.slice(1)).classList.toggle('open', cfgOpen[id]);
  document.getElementById('tog' + id.charAt(0).toUpperCase() + id.slice(1)).textContent = cfgOpen[id] ? 'Close' : 'Edit';
  if (id === 'scoring' && cfgOpen[id]) renderLearnedRules();
}

// ── Theme ────────────────────────────────────────────────────────────────
function applyThemeIcon() {
  const btn = document.getElementById('themeToggle');
  if (!btn) return;
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  btn.textContent = isLight ? 'Dark mode' : 'Light mode';
}

function openSettings() {
  document.body.classList.add('settings-open');
  document.getElementById('settingsSheet')?.focus?.();
}
function closeSettings() { document.body.classList.remove('settings-open'); }
document.addEventListener('keydown', e => { if (e.key === 'Escape' && document.body.classList.contains('settings-open')) closeSettings(); });

// The headline: today's day name, when the last scan of either kind ran, and how many jobs are new.
function updateScanStatus() {
  const title = document.getElementById('headerTitle');
  if (title) title.textContent = new Date().toLocaleDateString('en-US', { weekday: 'long' }) + "'s jobs";
  const el = document.getElementById('scanStatus');
  if (!el) return;
  const last = Math.max(parseInt(localStorage.getItem('jf_last_ats_scan') || '0'), parseInt(localStorage.getItem('jf_last_scan') || '0'), LS.get(KEYS.cache)?.ts || 0);
  if (!last) { el.textContent = 'No scan yet. Scan now reads the job boards of every company you track.'; return; }
  const d = new Date(last), now = new Date();
  const days = Math.floor((new Date(now.toDateString()) - new Date(d.toDateString())) / 86400000);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).toLowerCase();
  const when = days === 0 ? 'today at ' + time : days === 1 ? 'yesterday at ' + time : days + ' days ago';
  const n = listedJobs().filter(j => j.isNewThisSearch).length;
  el.textContent = 'Your last scan ran ' + when + (n ? ' and found ' + n + ' new job' + (n === 1 ? '' : 's') + '.' : ' and found nothing new.');
}

function toggleTheme() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  if (isLight) {
    document.documentElement.removeAttribute('data-theme');
    localStorage.setItem('jf_theme', 'dark');
  } else {
    document.documentElement.setAttribute('data-theme', 'light');
    localStorage.setItem('jf_theme', 'light');
  }
  applyThemeIcon();
}

applyThemeIcon();

// ── Auto-refresh ───────────────────────────────────────────────────────────
function toggleAuto() {
  const on = document.getElementById('autoToggle').checked;
  on ? startAuto() : stopAuto();
}

function startAuto() {
  stopAuto();
  const mins = 1440; // always 24 hours
  countdownTotal = mins * 60;
  countdownLeft = countdownTotal;
  document.getElementById('countdownBar').style.display = 'block';
  updateAutoStatus();
  runSearch();
  countdownTimer = setInterval(() => {
    countdownLeft--;
    updateAutoStatus();
    const pct = (countdownLeft / countdownTotal) * 100;
    document.getElementById('countdownFill').style.width = pct + '%';
    if (countdownLeft <= 0) { countdownLeft = countdownTotal; runSearch(); }
  }, 1000);
}

function stopAuto() {
  clearInterval(countdownTimer);
  countdownTimer = null;
  document.getElementById('autoStatus').textContent = '';
  document.getElementById('countdownBar').style.display = 'none';
}

function toggleATSAuto() {
  const on = document.getElementById('atsAutoToggle')?.checked;
  localStorage.setItem('jf_ats_auto', on ? '1' : '0');
  LS.set('jf_auto_scan', !!on); // the morning opener reads this copy to know whether it may start anything
  updateATSAutoStatus();
}

function updateATSAutoStatus() {
  const el = document.getElementById('atsAutoStatus');
  if (!el) return;
  const last = parseInt(localStorage.getItem('jf_last_ats_scan') || '0');
  if (!last) { el.textContent = 'No scan yet.'; return; }
  const hoursAgo = Math.round((Date.now() - last) / 3600000);
  el.textContent = hoursAgo < 1 ? 'Last scan just now.' : `Last scan ${hoursAgo} hour${hoursAgo === 1 ? '' : 's'} ago.`;
}

// The morning opener (scripts/morning.mjs) loads the page with ?scan=1, and only when the daily scan is switched on.
// Read once, then tidy the address bar.
const _morningOpen = (() => {
  const p = new URLSearchParams(location.search);
  if (!p.has('scan')) return false;
  p.delete('scan'); history.replaceState(null, '', location.pathname + (p.toString() ? '?' + p : '') + location.hash);
  return true;
})();
let _morningPending = _morningOpen;

function checkATSAutoRefresh() {
  const enabled = localStorage.getItem('jf_ats_auto') === '1';
  const toggle = document.getElementById('atsAutoToggle');
  if (toggle && enabled) toggle.checked = true;
  updateATSAutoStatus();
  const forced = _morningPending; _morningPending = false;
  if (!enabled) return; // nothing scans by itself unless the daily scan is switched on
  const last = parseInt(localStorage.getItem('jf_last_ats_scan') || '0');
  const hoursSinceLast = (Date.now() - last) / 3600000;
  // 20h, not 24: a scan that ran at 8:05 yesterday should still run at 8:00 today.
  if (hoursSinceLast >= (forced ? 12 : 20)) {
    setTimeout(() => {
      logLine(forced ? 'Morning scan started.' : 'Daily scan started (20+ hours since the last one).');
      runSearch(false, true);
    }, 2000);
  }
}


function updateAutoStatus() {
  const mins = Math.floor(countdownLeft / 60);
  const secs = countdownLeft % 60;
  const _h = Math.floor(mins / 60), _m = mins % 60;
  document.getElementById('autoStatus').textContent = 'Next search in ' + (_h ? _h + 'h ' + _m + 'm' : mins ? mins + 'm' : secs + 's') + '.';
}

// ── Utilities ──────────────────────────────────────────────────────────────
function fmtSal(min, max) {
  if (!min && !max) return null;
  const f = n => '$' + Math.round(n / 1000) + 'k';
  if (min && max) return f(min) + ' – ' + f(max);
  if (min) return f(min) + '+';
  return 'up to ' + f(max);
}

function statusPill(status, detail, stalePenalty) {
  const cls = status === 'open' ? 'sopen' : status === 'recent' ? 'srecent' : 'sold';
  const rawTxt = detail || (status === 'open' ? 'Active' : status === 'recent' ? 'Recent' : 'Older posting');
  // Strip any HTML from status_detail — it's AI-generated and injected raw inside a <span>
  const txt = (/<\/?[a-z]/i.test(rawTxt) ? stripHtml(rawTxt) : rawTxt);
  const staleTag = stalePenalty > 0 ? ' <span style="color:rgba(248,113,113,0.7);font-size:9px;">(-' + stalePenalty + ' stale)</span>' : '';
  return `<span class="spill ${cls}"><span class="sdot2"></span>${txt}${staleTag}</span>`;
}

const LOG_GROUPS = {
  filtered: { label: 'dropped',     dotColor: 'var(--danger)', lineClass: 'log-filtered' },
  capped:   { label: 'score-capped', dotColor: 'var(--accent)', lineClass: 'log-capped'   },
};

function addToGroup(type, msg) {
  const log = document.getElementById('progress-log');
  log.style.display = 'block';
  const cfg = LOG_GROUPS[type];
  const groupId = `log-group-${type}`;
  let group = document.getElementById(groupId);
  if (!group) {
    group = document.createElement('div');
    group.id = groupId;
    group.className = 'log-group';
    group.innerHTML = `
      <button class="log-group-toggle type-${type}" onclick="toggleLogGroup('${type}')">
        <span class="log-dot" style="background:${cfg.dotColor}"></span>
        <span id="${groupId}-count">0</span> ${cfg.label}
        <span class="log-group-chevron" id="${groupId}-chevron">▶</span>
      </button>
      <div id="${groupId}-lines" class="log-group-lines type-${type}" style="display:none"></div>`;
    log.appendChild(group);
  }
  const lines = document.getElementById(`${groupId}-lines`);
  const el = document.createElement('div');
  el.className = `log-line ${cfg.lineClass}`;
  // See logLine() for why this avoids innerHTML — msg embeds unsanitized job titles/company
  // names from external ATS APIs, and this is exactly the "Dropped: ..." pathway that surfaces them.
  const dot = document.createElement('span');
  dot.className = 'log-dot';
  el.appendChild(dot);
  el.appendChild(document.createTextNode(msg));
  lines.appendChild(el);
  const countEl = document.getElementById(`${groupId}-count`);
  countEl.textContent = parseInt(countEl.textContent || '0') + 1;
}

function toggleLogGroup(type) {
  const groupId = `log-group-${type}`;
  const lines   = document.getElementById(`${groupId}-lines`);
  const chevron = document.getElementById(`${groupId}-chevron`);
  if (!lines) return;
  const open = lines.style.display !== 'none';
  lines.style.display = open ? 'none' : 'block';
  chevron.textContent = open ? '▶' : '▼';
}

let _lastLogMsg = '';
function logLine(msg, type = '') {
  if (type === 'filtered' || type === 'capped') { addToGroup(type, msg); return; }
  _lastLogMsg = msg;
  const log = document.getElementById('progress-log');
  log.style.display = 'block';
  const el = document.createElement('div');
  el.className = 'log-line' + (type ? ' log-' + type : '');
  // Built via DOM API rather than innerHTML — msg routinely embeds job titles/company names
  // sourced directly from external ATS APIs with no sanitization pass before reaching here
  // (unlike the job-card renderer, which runs everything through _jSafe first). A company name
  // containing literal HTML would otherwise execute in the page via the old innerHTML assignment.
  const dot = document.createElement('span');
  dot.className = 'log-dot';
  el.appendChild(dot);
  el.appendChild(document.createTextNode(msg));
  log.appendChild(el);
}

function clearLog() {
  const log = document.getElementById('progress-log');
  log.innerHTML = '';
  log.style.display = 'none';
  const sum = document.getElementById('progress-summary');
  if (sum) sum.style.display = 'none';
}

// Which sources answered in the latest scan, as { label, ok, asked }. A source that mostly failed is named under the
// scan summary, so a thin scan isn't mistaken for a quiet job market.
let _scanHealth = [];
function renderScanHealth(scanTs) {
  const el = document.getElementById('scan-health');
  if (!el) return;
  const bad = (_scanHealth || []).filter(h => h.asked >= 3 && h.ok / h.asked < 0.7);
  const parts = [];
  if (bad.length) parts.push(`Some sources didn't fully answer: ${bad.map(h => `${h.label} (${h.ok} of ${h.asked} boards)`).join(', ')}. Jobs from them may be missing from this scan. Expand the log for details.`);
  // Only meaningful when the daily scan is switched on; with it off, an old scan is expected.
  if (scanTs && localStorage.getItem('jf_ats_auto') === '1') {
    const days = Math.floor((Date.now() - scanTs) / 86400000);
    if (days >= 2) parts.push(`The daily scan is on, but the last scan was ${days} days ago.`);
  }
  el.textContent = parts.join(' ');
  el.style.display = parts.length ? 'block' : 'none';
}

// Pay a job board publishes in a field of its own, not in the description text. Annualised, USD only; null when the
// figures don't look like a yearly salary.
function structuredPay(min, max, interval, currency) {
  if (currency && !/^usd$/i.test(currency)) return null;
  const per = String(interval || '').toLowerCase();
  const f = /hour/.test(per) ? 2080 : /month/.test(per) ? 12 : /week/.test(per) ? 52 : /day/.test(per) ? 260 : 1;
  let lo = Number(min) * f, hi = Number(max) * f;
  if (!(lo > 0) && !(hi > 0)) return null;
  if (!(hi > 0)) hi = lo;
  if (!(lo > 0)) lo = hi;
  if (hi < 20000) return null;
  return { salary_min: Math.round(lo), salary_max: Math.round(hi) };
}
// Ashby: every salary component of every pay tier; the widest span is used (a job with several location tiers).
function ashbyPay(c) {
  if (!c) return null;
  const comps = [...(c.summaryComponents || []), ...(c.compensationTiers || []).flatMap(t => t.components || [])]
    .filter(x => x.compensationType === 'Salary' && (x.minValue || x.maxValue));
  const rs = comps.map(x => structuredPay(x.minValue, x.maxValue, x.interval, x.currencyCode)).filter(Boolean);
  return rs.length ? { salary_min: Math.min(...rs.map(x => x.salary_min)), salary_max: Math.max(...rs.map(x => x.salary_max)) } : null;
}
// Greenhouse pay_input_ranges: amounts are in cents.
function greenhousePay(d) {
  const rs = (d?.pay_input_ranges || []).map(p => {
    const hi = (p.max_cents || p.min_cents || 0) / 100, lo = (p.min_cents || p.max_cents || 0) / 100;
    return structuredPay(lo, hi, hi < 1000 ? 'hour' : 'year', p.currency_type);
  }).filter(Boolean);
  return rs.length ? { salary_min: Math.min(...rs.map(x => x.salary_min)), salary_max: Math.max(...rs.map(x => x.salary_max)) } : null;
}

function collapseLog(resultCount, droppedCount) {
  const log = document.getElementById('progress-log');
  const sum = document.getElementById('progress-summary');
  if (!log || !sum) return;
  log.style.display = 'none';
  const dropPart = droppedCount > 0 ? ` · ${droppedCount} filtered` : '';
  sum.textContent = `✓ Scan complete · ${resultCount} result${resultCount !== 1 ? 's' : ''}${dropPart} · expand log ▾`;
  sum.style.display = 'block';
  sum.dataset.open = 'false';
  renderScanHealth(Date.now());
}

function toggleProgressLog() {
  const log = document.getElementById('progress-log');
  const sum = document.getElementById('progress-summary');
  if (!log || !sum) return;
  const opening = sum.dataset.open !== 'true';
  log.style.display = opening ? 'block' : 'none';
  sum.dataset.open = opening ? 'true' : 'false';
  const base = sum.textContent.replace(/ [▾▴]$/, '');
  sum.textContent = base.replace(/ (?:expand|collapse) log$/, '') + (opening ? ' collapse log ▴' : ' expand log ▾');
}

// ── Job card renderer ──────────────────────────────────────────────────────
function scoreToTier(s) { return s >= 75 ? 'high' : s >= 50 ? 'mid' : 'low'; }

// ── Layoff news hint ────────────────────────────────────────────────────────
// When switched on, looks up recent news headlines about the companies at the top of your results and shows the ones
// that mention layoffs. These are headlines from a news search, not facts: a card never says a company has no layoffs.
const _LAYOFF_RE = /\blay(?:s|ing)?[\s-]*offs?\b|\blaid\s+off\b|\blays\s+off\b|job\s+cuts|\bcuts?\s+(?:\d+%?\s+(?:of\s+)?)?(?:its\s+|the\s+)?(?:workforce|staff|jobs|employees|headcount)|reduction\s+in\s+force|workforce\s+reduction|\bRIF\b|downsiz/i;
const _NEWS_MAX_AGE = 120 * 86400000, _NEWS_REFRESH = 7 * 86400000, _NEWS_COMPANIES = 60;
let _newsMap = null, _newsRunning = false;
// True when a headline is about this company laying people off: the company and the layoff words sit close together in
// one clause (not "Daily Digest: X halts training, Y lays off workers").
function _headlineAbout(title, company) {
  const raw = String(title).replace(/\s[-–|]\s[^-–|]+$/, '');
  const words = _normCo(company).split(' ').filter(Boolean);
  if (!words.length) return false;
  const co = new RegExp('\\b' + words.map(w => w.replace(/[^a-z0-9]/g, '')).join('[\\s\\-.]*') + '\\b', 'i').exec(raw);
  const lo = _LAYOFF_RE.exec(raw);
  if (!co || !lo) return false;
  const seg = lo.index >= co.index + co[0].length ? raw.slice(co.index + co[0].length, lo.index) : lo.index + lo[0].length <= co.index ? raw.slice(lo.index + lo[0].length, co.index) : '';
  return !/[:;,.!?]/.test(seg) && seg.trim().split(/\s+/).filter(Boolean).length <= 5;
}
function _newsStore() { if (!_newsMap) { try { _newsMap = JSON.parse(localStorage.getItem('jf_layoff_news') || '{}'); } catch { _newsMap = {}; } } return _newsMap; }
function toggleNews() {
  const on = !!document.getElementById('newsToggle')?.checked;
  localStorage.setItem('jf_news', on ? '1' : '0');
  if (on) checkLayoffNews().catch(() => {}); else { _newsMap = null; renderJobsSoon(); }
}
function renderJobsSoon() { try { applyView(); } catch {} }
async function checkLayoffNews() {
  if (_newsRunning || localStorage.getItem('jf_news') !== '1' || _scanRunning) return;
  if (Date.now() < +localStorage.getItem('jf_news_pause')) return; // the news search asked us to slow down
  _newsRunning = true;
  try {
    const best = new Map();
    for (const j of currentJobs) {
      const k = _normCo(j.company); if (!k || (j.score || 0) < 60) continue;
      if (!best.has(k) || best.get(k).score < j.score) best.set(k, { name: String(j.company), score: j.score });
    }
    const store = _newsStore(), now = Date.now();
    const todo = [...best.entries()].sort((a, b) => b[1].score - a[1].score).slice(0, _NEWS_COMPANIES)
      .filter(([k]) => !store[k] || now - store[k].ts > _NEWS_REFRESH);
    let changed = false;
    for (const [k, c] of todo) {
      if (localStorage.getItem('jf_news') !== '1') break;
      const q = `"${c.name.replace(/"/g, '')}" (layoffs OR "laid off" OR "job cuts" OR "reduction in force") when:120d`;
      const r = await fetch(`${BACKEND}/proxy/news?q=${encodeURIComponent(q)}`).catch(() => null);
      if (r && r.status === 429) { localStorage.setItem('jf_news_pause', Date.now() + 6 * 3600000); break; }
      if (r && r.ok) {
        const items = ((await r.json().catch(() => ({}))).items || []).filter(it => {
          const t = new Date(it.date).getTime();
          return it.title && /^https?:\/\//.test(it.link) && t > now - _NEWS_MAX_AGE && _headlineAbout(it.title, c.name);
        }).sort((a, b) => new Date(b.date) - new Date(a.date));
        const seen = new Set(), keep = [];
        for (const it of items) { const sig = _normCo(it.title).slice(0, 40); if (!seen.has(sig)) { seen.add(sig); keep.push({ t: it.title, u: it.link, d: new Date(it.date).getTime(), s: it.source || '' }); } }
        store[k] = { ts: Date.now(), items: keep.slice(0, 3) };
        changed = true;
        localStorage.setItem('jf_layoff_news', JSON.stringify(store));
      }
      await new Promise(res => setTimeout(res, 4000));
    }
    if (changed) { localStorage.setItem('jf_layoff_news', JSON.stringify(store)); renderJobsSoon(); }
  } finally { _newsRunning = false; }
}
function _newsNote(company) {
  if (localStorage.getItem('jf_news') !== '1') return '';
  const e = _newsStore()[_normCo(company)];
  if (!e || !e.items?.length) return '';
  const it = e.items[0], d = new Date(it.d).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  return `In the news, not verified: <a href="${escapeHtml(it.u)}" target="_blank" rel="noopener noreferrer">${escapeHtml(it.t.slice(0, 120))}</a> (${escapeHtml(it.s || 'news')}, ${d})${e.items.length > 1 ? ' and ' + (e.items.length - 1) + ' more' : ''}`;
}
window.toggleNews = toggleNews;

// ── Company hiring pulse ────────────────────────────────────────────────────
// Each scan records, per company board, how many roles are open and how many were posted in the last 30 days.
// A card says so only when that is unusual: a burst of postings, a board with nothing new, or a clear change in open roles.
let _pulseMap = null;
function recordPulse(statSets) {
  try {
    const now = Date.now(), store = JSON.parse(localStorage.getItem('jf_pulse') || '{}');
    for (const stats of statSets) for (const [name, total, , recent] of stats) {
      const k = _normCo(name);
      if (!k || !(total > 0) || recent == null) continue;
      const e = store[k] || { hist: [] };
      e.n = total; e.r = recent; e.ts = now;
      if (!e.hist.length || now - e.hist[e.hist.length - 1][0] > 3 * 86400000) e.hist.push([now, total]);
      e.hist = e.hist.slice(-16);
      store[k] = e;
    }
    for (const k of Object.keys(store)) if (now - store[k].ts > 90 * 86400000) delete store[k];
    localStorage.setItem('jf_pulse', JSON.stringify(store));
    _pulseMap = null;
  } catch (e) { console.warn('[pulse]', e?.message); }
}
function _pulseNote(company) {
  if (!_pulseMap) { try { _pulseMap = JSON.parse(localStorage.getItem('jf_pulse') || '{}'); } catch { _pulseMap = {}; } }
  const e = _pulseMap[_normCo(company)];
  if (!e || !(e.n >= 8)) return '';
  const parts = [];
  if (e.r >= 6 && e.r / e.n >= 0.5) parts.push(`Posted ${e.r} of its ${e.n} open roles in the last 30 days.`);
  else if (e.r === 0) parts.push(`Nothing new posted here in 30 days (${e.n} open roles).`);
  // Open roles now against a reading 3 to 8 weeks old.
  const old = (e.hist || []).filter(h => e.ts - h[0] >= 21 * 86400000 && e.ts - h[0] <= 60 * 86400000).pop();
  if (old && Math.abs(e.n - old[1]) >= 5 && Math.abs(e.n - old[1]) / old[1] >= 0.25) {
    const wk = Math.round((e.ts - old[0]) / (7 * 86400000));
    parts.push(`Open roles ${e.n > old[1] ? 'up' : 'down'} from ${old[1]} to ${e.n} over ${wk} weeks.`);
  }
  return parts.join(' ');
}

// Other open roles at the same company that also look worth a look, from the current results.
const _SIBLING_MIN = 50;
let _coMap = null;
function _siblingsOf(j, dismissed) {
  const key = _normCo(j.company);
  if (!key) return [];
  if (!_coMap || _coMap.src !== currentJobs || _coMap.dis !== dismissed) {
    const by = new Map();
    for (const x of currentJobs) {
      if (!x.url || (x.score || 0) < _SIBLING_MIN || x._deadLink === true || dismissed.has(x.url)) continue;
      const k = _normCo(x.company); if (!k) continue;
      (by.get(k) || by.set(k, []).get(k)).push(x);
    }
    for (const l of by.values()) l.sort((a, b) => (b.score || 0) - (a.score || 0));
    _coMap = { src: currentJobs, dis: dismissed, by };
  }
  return (_coMap.by.get(key) || []).filter(x => x.url !== j.url);
}
function showCompany(name) {
  const box = document.getElementById('filterSearch');
  if (box) box.value = name;
  setFilterText(name);
  window.scrollTo({ top: 0, behavior: 'smooth' });
}
window.showCompany = showCompany;
// Only web addresses become links: a posting that carried a script address would otherwise be clickable.
const _webUrl = u => /^https?:\/\//i.test(String(u || '').trim()) ? String(u).trim() : '';

function jobCard(j, minSal, idx, ctx) {
  // Final-pass sanitize all AI-generated fields injected raw into HTML — catches anything that
  // slipped past renderJobs/loadCache pre-processing (e.g. cache load without a full re-scan).
  // A stray opening <div> in any of these fields would leave the card's outer div unclosed,
  // causing the next card to appear nested inside this one.
  const _jSafe = s => s != null && (/<\/?[a-z]/i.test(String(s)) || /&(?:lt|gt|amp|nbsp|mdash|ndash|quot|apos|#\d+);/i.test(String(s))) ? stripHtml(String(s)) : s;
  // Diagnostic: warn on any field that has HTML BEFORE _jSafe cleans it (pre-sanitize snapshot)
  { const _hr = /<\/?[a-z]/i; const _fields = ['why','score_reason','score_flag','loc_note','industry','source','title','company','location','type','salary_note','description'];
    _fields.forEach(f => { if (j[f] != null && _hr.test(String(j[f]))) console.warn(`[PRE-jSafe HTML] ${j.company}/${j.title} field "${f}":`, String(j[f]).slice(0,100)); });
    if (j.tags && j.tags.some(t => _hr.test(String(t)))) console.warn(`[PRE-jSafe HTML] ${j.company}/${j.title} tags:`, j.tags); }
  j = { ...j,
    why:          _jSafe(j.why),
    score_reason: _jSafe(j.score_reason),
    score_reason_prev: _jSafe(j.score_reason_prev),
    score_flag:   _jSafe(j.score_flag),
    loc_note:     _jSafe(j.loc_note),
    industry:     _jSafe(j.industry),
    source:       _jSafe(j.source),
    title:        _jSafe(j.title),
    company:      _jSafe(j.company),
    location:     _jSafe(j.location),
    type:         _jSafe(j.type),
    salary_note:  _jSafe(j.salary_note),
  };
  const url = j.url || '';
  const seenSet = ctx ? ctx.seenSet : getSet(KEYS.seen);
  const favs = ctx ? ctx.favs : getSet(KEYS.favs);
  const dismissed = ctx ? ctx.dismissedSet : getSet(KEYS.dismissed);
  if (dismissed.has(url)) return '';
  const isSeen = seenSet.has(url);
  const isFav = favs.has(url);
  // Inlined getStatus() using the hoisted statusMap/applied set (see jobCardCtx in applyView) —
  // avoids a fresh LS.get(KEYS.status) JSON.parse per card.
  const jobStatus = ctx
    ? (() => {
        const raw = ctx.statusMap[url];
        if (raw === undefined) return ctx.applied.has(url) ? 'applied' : '';
        return typeof raw === 'string' ? raw : (raw.status || '');
      })()
    : getStatus(url);
  const isApplied = !!jobStatus;
  const hideSeen = document.getElementById('hideSeenToggle')?.checked;
  if (hideSeen && isSeen && !isFav && !isApplied) return '';

  const score = Math.min(100, Math.max(0, Math.round(j.score || 0)));
  const sRole = Math.min(25, Math.max(0, Math.round(j.score_role || 0)));
  const sSkills = Math.min(20, Math.max(0, Math.round(j.score_skills || 0)));
  const sIndustry = Math.min(20, Math.max(0, Math.round(j.score_industry || 0)));
  const sSeniority = Math.min(20, Math.max(0, Math.round(j.score_seniority || 0)));
  const sLocation = Math.min(35, Math.max(0, Math.round(j.score_location || 0)));
  const sSalary = Math.min(18, Math.max(0, Math.round(j.score_salary || 0)));

  const tier = scoreToTier(score);
  const tierLabel = tier === 'high' ? 'strong match' : tier === 'mid' ? 'good match' : 'worth a look';
  const bc = tier === 'high' ? 'bh' : tier === 'mid' ? 'bm' : 'bl';

  const sal = fmtSal(j.salary_min, j.salary_max);
  const belowMin = j.salary_max && j.salary_max < minSal;
  const tags = (j.tags || []).map(t => `<span class="tag">${t}</span>`).join('');
  // Resume keyword hits — show which keywords matched (or penalised) this job
  if (!_resumeKwsCache) {
    try { const s = localStorage.getItem('jf_resume_keywords'); if (s) _resumeKwsCache = JSON.parse(s); } catch {}
  }
  const kwHitsHtml = (() => {
    if (!_resumeKwsCache) return '';
    const hay = `${(j.title||'')} ${(j.description||'').slice(0, DESC_MAX)}`.toLowerCase();
    const strongHits = (_resumeKwsCache.strong||[]).filter(kw => hay.includes(kw.toLowerCase()));
    const goodHits   = (_resumeKwsCache.good  ||[]).filter(kw => hay.includes(kw.toLowerCase()));
    const poorHits   = (_resumeKwsCache.poor  ||[]).filter(kw => hay.includes(kw.toLowerCase()));
    if (!strongHits.length && !goodHits.length && !poorHits.length) return '';
    const pills = [
      ...strongHits.map(k => `<span class="kw-hit kw-hit-strong" title="strong resume match">✦ ${k}</span>`),
      ...goodHits  .map(k => `<span class="kw-hit kw-hit-good"   title="good resume match">+ ${k}</span>`),
      ...poorHits  .map(k => `<span class="kw-hit kw-hit-poor"   title="penalised keyword">− ${k}</span>`),
    ];
    return `<div class="kw-hits">${pills.join('')}</div>`;
  })();
  const isNew = j.isNewThisSearch === true;
  const daysOld = j.firstSeen ? Math.floor((Date.now() - j.firstSeen) / 86400000) : 0;
  const isStale = daysOld >= 14;

  const stateClasses = [
    isSeen && !isFav && !isApplied ? 'is-seen' : '',
    isFav ? 'is-favorited' : '',
    isApplied ? 'is-applied' : '',
  ].filter(Boolean).join(' ');

  const isDeadUrl = url && /[?&]error=true/i.test(url);
  const isVerified = j.url_verified !== false;
  const linkLabel = isVerified ? 'Open the posting' : 'Open the posting (link not checked)';
  const linkClass = isVerified ? 'appl' : 'appl appl-warn';
  const link = isDeadUrl
    ? `<span style="font-family:'Source Sans 3',sans-serif;font-size:11px;color:var(--danger);border:1px solid rgba(248,113,113,0.35);border-radius:8px;padding:6px 14px;">Posting expired</span>`
    : url
    ? `<a href="${escapeHtml(_webUrl(url))}" class="${linkClass}" target="_blank" id="link-${idx}" onclick="handlePostingClick(event, ${idx}, '${_jsStr(url)}')"> ${linkLabel}</a>`
    : '';

  const dims = [
    { label: 'Role fit', short: 'Role', val: sRole, max: 25 },
    { label: 'Skills', short: 'Skills', val: sSkills, max: 20 },
    { label: 'Industry', short: 'Industry', val: sIndustry, max: 20 },
    { label: 'Seniority', short: 'Level', val: sSeniority, max: 20 },
    { label: 'Location', short: 'Location', val: sLocation, max: 35 },
    { label: 'Salary', short: 'Pay', val: sSalary, max: 18 },
  ];
  const _t3 = (v, m) => { const p = m ? v / m : 0; return p >= 0.8 ? 'good' : p >= 0.55 ? 'part' : 'weak'; };
  const _scoreTier = score >= 75 ? 'good' : score >= 50 ? 'part' : 'weak';
  const _fitHtml = dims.map(d => `<div class="fit-item"><span class="fit-l">${d.short}</span><span class="fit-v ${_t3(d.val, d.max)}">${d.val}<small>/${d.max}</small></span></div>`).join('');
  const _postedTs = j.posted_at ? new Date(j.posted_at).getTime() : NaN;
  const _ageDays = !isNaN(_postedTs) ? Math.floor((Date.now() - _postedTs) / 86400000) : (j.firstSeen ? daysOld : null);
  const _ageVerb = !isNaN(_postedTs) ? 'Posted' : 'Found';
  const _age = _ageDays == null ? '' : `${_ageVerb} ${_ageDays <= 0 ? 'today' : _ageDays === 1 ? 'yesterday' : _ageDays + ' days ago'}`;
  const _ageOld = _ageDays != null && _ageDays >= 30;
  const _sib = _siblingsOf(j, ctx ? ctx.dismissedSet : getSet(KEYS.dismissed));
  const _alsoHere = _sib.length
    ? `<div class="jc-also">Also at ${escapeHtml(stripHtml(String(j.company)))}: ${_sib.slice(0, 2).map(x => `<span title="${escapeHtml(stripHtml(String(x.title)))}">${escapeHtml(stripHtml(String(x.title)).slice(0, 48))} (${x.score})</span>`).join('; ')}${_sib.length > 2 ? `; ${_sib.length - 2} more` : ''}. <button class="jc-link" onclick="showCompany('${_jsStr(String(j.company))}')">Show this company</button></div>`
    : '';
  const _pulse = _pulseNote(j.company);
  const _news = _newsNote(j.company);
  const html = `<div class="job ${stateClasses}" id="job-${idx}" data-url="${escapeHtml(url)}" data-score="${score}">
    <div class="jc-score ${_scoreTier}" title="Overall fit: ${tierLabel}">${score}</div>
    <div class="jc-main">
      <div class="job-title"><button class="jc-title-btn" onclick="toggleMoreActions(${idx})" id="more-btn-${idx}" title="Show actions">${j.title}</button>${isNew ? '<span class="new-badge">New</span>' : ''}</div>
      <div class="job-co"><b>${j.company}</b>, ${j.location}${j.location_unverified ? '<span title="Location from aggregator, may differ from actual posting" class="jc-q">(?)</span>' : ''}${j.loc_note ? '<span class="jc-locnote">' + j.loc_note + '</span>' : ''}</div>
      <div class="why">${_toYou(j.why || '')}</div>
      ${j.score_flag && j.score_flag !== 'null' ? '<div class="jc-flag"><b>Gap:</b> ' + _toYou(j.score_flag) + '</div>' : ''}
      ${_alsoHere}
      ${_pulse ? `<div class="jc-also jc-pulse">${escapeHtml(_pulse)}</div>` : ''}
      ${_news ? `<div class="jc-also jc-news">${_news}</div>` : ''}
    </div>
    <div class="jc-side">
      ${sal ? `<div class="sal">${sal}</div>${belowMin ? '<div class="jc-below">Under your minimum</div>' : ''}` : `<div class="jc-nosal">Pay not listed</div>${j.pay_guess_max ? `<div class="jc-payguess" title="Typical pay in ${j.pay_guess_n} of ${escapeHtml(j.company || 'this company')}'s other postings that list it. Not from this posting.">Likely ${fmtSal(j.pay_guess_min, j.pay_guess_max)}, from other ${escapeHtml(j.company || '')} postings</div>` : ''}<button class="jc-link" onclick="checkSalary(${idx}, '${_jsStr(url)}')">Check posting</button><span id="sal-check-${idx}" class="jc-salcheck"></span>`}
      ${_age ? `<div class="jc-age${_ageOld ? ' old' : ''}" title="${!isNaN(_postedTs) ? 'Posted ' + new Date(_postedTs).toLocaleDateString() : 'First seen ' + new Date(j.firstSeen).toLocaleDateString()}${_ageOld ? ': older postings are more likely to be closed' : ''}">${_age}</div>` : ''}
    </div>
    <div class="fit">${_fitHtml}
      <div class="quick">
        ${_webUrl(url) && !isDeadUrl ? `<a href="${escapeHtml(_webUrl(url))}" class="qb qb-open" target="_blank" onclick="handlePostingClick(event, ${idx}, '${_jsStr(url)}')">Open posting</a>` : ''}
        <button class="qb ${isFav ? 'on' : ''}" id="fav-${idx}" onclick="toggleFavBtn('${_jsStr(url)}', ${idx})">${isFav ? 'Saved' : 'Save'}</button>
        <button class="qb no" id="dismiss-${idx}" onclick="toggleDismissReasons(${idx})">Not for me</button>
        <button class="qb qb-more" id="more-toggle-${idx}" onclick="toggleMoreActions(${idx})" aria-expanded="false">More ▾</button>
      </div>
    </div>
    <div class="dismiss-reasons" id="dismiss-reasons-${idx}" style="display:none;">
      <span class="dismiss-reasons-label">Why not?</span>
      <button class="act-btn" onclick="dismissJob(${idx}, 'comp')">Pay too low</button>
      <button class="act-btn" onclick="dismissJob(${idx}, 'seniority')">Wrong level</button>
      <button class="act-btn" onclick="dismissJob(${idx}, 'company')">Not this company</button>
      <button class="act-btn" onclick="dismissJob(${idx}, 'fit')">Not a fit</button>
      <button class="act-btn" onclick="dismissJob(${idx})">Skip</button>
    </div>
    <div class="job-actions-more" id="more-actions-${idx}" style="display:none;">
      <div class="jc-actions">
        ${url && !isDeadUrl ? '' : link}
        <select class="status-select${jobStatus ? ' status-' + jobStatus : ''}" id="status-${idx}" onchange="changeStatus('${_jsStr(url)}', ${idx}, this.value)">
          <option value=""${!jobStatus ? ' selected' : ''}>Track status</option>
          <option value="applied"${jobStatus === 'applied' ? ' selected' : ''}>Applied</option>
          <option value="phone_screen"${jobStatus === 'phone_screen' ? ' selected' : ''}>Phone screen</option>
          <option value="interview"${jobStatus === 'interview' ? ' selected' : ''}>Interviewing</option>
          <option value="final_round"${jobStatus === 'final_round' ? ' selected' : ''}>Final round</option>
          <option value="offer"${jobStatus === 'offer' ? ' selected' : ''}>Offer</option>
          <option value="rejected"${jobStatus === 'rejected' ? ' selected' : ''}>Rejected</option>
          <option value="no_response"${jobStatus === 'no_response' ? ' selected' : ''}>No response</option>
        </select>
        <button class="act-btn" onclick="openCoverLetter(${idx})">Write a cover letter</button>
        <button class="act-btn" onclick="tailorResume(${idx})">Tailor my resume</button>
        ${j.description ? `<button class="act-btn" id="desc-btn-${idx}" onclick="toggleDesc(${idx})">Show description</button>` : ''}
        <button class="act-btn" onclick="toggleNotes(${idx})">Notes${j.notes ? ' (1)' : ''}</button>
        ${url && !isDeadUrl ? `<button class="act-btn" id="active-check-${idx}" onclick="checkActive(${idx}, '${_jsStr(url)}')">Check it's still open</button><span id="active-status-${idx}" class="jc-salcheck"></span>` : ''}
        <button class="act-btn" onclick="blockCompany('${_jsStr(j.company)}')">Hide this company</button>
      </div>
      <div class="jc-meta">
        ${statusPill(j.status, j.status_detail, j.stale_penalty || 0)}
        ${j.source ? '<span class="jc-src">From ' + j.source + '</span>' : ''}
        ${j.url_is_search_page ? '<span class="jc-warnline" title="Links to a careers search page; search for this role there">Link goes to a search page</span>' : ''}
        ${sal && j.salary_note ? '<span class="jc-src">Pay: ' + j.salary_note + '</span>' : ''}
      </div>
      ${j.score_reason ? '<div class="score-reason">' + j.score_reason + (j.industry_penalty > 0 ? ' (−' + j.industry_penalty + ' low industry match)' : '')
        + (j.score_reason_prev ? ` <button class="jc-link" onclick="toggleReasonDiff(${idx})" id="reason-diff-btn-${idx}">what changed?</button><div id="reason-diff-${idx}" style="display:none;margin-top:4px;color:var(--muted);">Previously: ${j.score_reason_prev}</div>` : '')
        + '</div>' : ''}
      ${kwHitsHtml}
      ${tags ? `<div class="tags">${tags}</div>` : ''}
    </div>
    ${j.description ? `<div id="desc-body-${idx}" class="job-desc-expanded" style="display:none;">${highlightKwsInText(j.description.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'), _resumeKwsCache)}</div>` : ''}
    <div class="job-notes-wrap" id="notes-wrap-${idx}" style="display:${j.notes ? 'block' : 'none'}">
      <textarea class="job-notes" id="notes-${idx}" placeholder="Add notes..." onblur="saveNotes('${_jsStr(url)}', ${idx})">${escapeHtml(j.notes || '')}</textarea>
    </div>
  </div>`;
  // Balance check: count <div vs </div — any mismatch means this card leaves a div unclosed,
  // nesting every subsequent card inside it.
  const _dOpen  = (html.match(/<div[\s>]/gi) || []).length;
  const _dClose = (html.match(/<\/div>/gi)   || []).length;
  if (_dOpen !== _dClose) console.error(`[DIV MISMATCH] "${j.title}" @ ${j.company}: ${_dOpen} opens, ${_dClose} closes`);
  return html;
}

function toggleMoreActions(idx) {
  const div = document.getElementById('more-actions-' + idx);
  const btn = document.getElementById('more-btn-' + idx);
  if (!div) return;
  const open = div.style.display !== 'none';
  div.style.display = open ? 'none' : 'block';
  document.getElementById('job-' + idx)?.classList.toggle('expanded', !open);
  const t = document.getElementById('more-toggle-' + idx);
  if (t) { t.textContent = open ? 'More ▾' : 'Less ▴'; t.setAttribute('aria-expanded', String(!open)); }
}

function toggleReasonDiff(idx) {
  const div = document.getElementById('reason-diff-' + idx);
  const btn = document.getElementById('reason-diff-btn-' + idx);
  if (!div) return;
  const open = div.style.display !== 'none';
  div.style.display = open ? 'none' : 'block';
  if (btn) btn.textContent = open ? 'what changed?' : 'hide';
}

function toggleDesc(idx) {
  const div = document.getElementById('desc-body-' + idx);
  const btn = document.getElementById('desc-btn-' + idx);
  if (!div) return;
  const open = div.style.display !== 'none';
  div.style.display = open ? 'none' : 'block';
  if (btn) btn.textContent = (open ? '▸' : '▾') + ' description';
}

function highlightKwsInText(text, kws) {
  if (!text || !kws) return text;
  const { strong = [], good = [] } = kws;
  // Sort longest-first so "llm evaluation" matches before "llm"
  const entries = [
    ...strong.map(k => ({ k, cls: 'kw-hl-strong' })),
    ...good.map(k => ({ k, cls: 'kw-hl-good' })),
  ].sort((a, b) => b.k.length - a.k.length);
  // Use placeholder tokens to avoid re-matching already-wrapped text
  const placeholders = [];
  let result = text;
  for (const { k, cls } of entries) {
    const escaped = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    result = result.replace(new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'gi'), match => {
      const token = `\x01${placeholders.length}\x02`;
      placeholders.push(`<mark class="${cls}">${match}</mark>`);
      return token;
    });
  }
  // Restore placeholders
  result = result.replace(/\x01(\d+)\x02/g, (_, i) => placeholders[Number(i)] || '');
  return result;
}

function markSeenAndSave(url) {
  markSeen(url);
  const el = document.querySelector(`[data-url="${url}"]`);
  if (el && !getSet(KEYS.favs).has(url) && !getSet(KEYS.applied).has(url)) el.classList.add('is-seen');
}
async function checkSalary(idx, url) {
  const el = document.getElementById('sal-check-' + idx);
  if (!el) return;
  el.textContent = 'checking...';
  const apiKey = getKey();
  if (!apiKey) { el.textContent = 'no API key'; return; }
  try {
    const res = await anthroFetch({
      model: SONNET_MODEL,
      max_tokens: 150,
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
      messages: [{ role: 'user', content: 'Fetch this job posting and tell me the salary range if listed. URL: ' + url + '. Reply with ONLY the salary range (e.g. "$120k - $150k") or "not listed" if not found.' }]
    });
    el.textContent = (await _replyText(res)) || 'not found';
  } catch(e) {
    el.textContent = 'check failed: ' + e.message.slice(0, 120);
  }
}

async function checkActive(idx, url) {
  const btn = document.getElementById('active-check-' + idx);
  const status = document.getElementById('active-status-' + idx);
  if (!btn || !status) return;
  btn.disabled = true;
  btn.textContent = 'checking...';
  status.textContent = '';
  const apiKey = getKey();
  if (!apiKey) { btn.textContent = 'Check it\'s still open'; btn.disabled = false; status.textContent = 'Add an API key in Settings first'; return; }
  try {
    const res = await anthroFetch({
      model: document.getElementById('modelSelect')?.value || SONNET_MODEL,
      max_tokens: 400,
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
      messages: [{ role: 'user', content: `Fetch this URL and tell me if the job posting is still open and accepting applications: ${url}\nReply with ONLY one word: ACTIVE, CLOSED, or UNKNOWN.` }]
    });
    const verdicts = (await _replyText(res)).toUpperCase().match(/\b(ACTIVE|INACTIVE|CLOSED|UNKNOWN)\b/g) || [];
    const verdict = verdicts[verdicts.length - 1];   // the answer comes after any talk about searching
    const isActive = verdict === 'ACTIVE';
    const isClosed = verdict === 'CLOSED' || verdict === 'INACTIVE';
    btn.textContent = 'Check it\'s still open';
    btn.disabled = false;
    if (isActive) {
      status.style.color = 'var(--accent2)';
      status.textContent = '✓ still open';
    } else if (isClosed) {
      status.style.color = 'var(--danger)';
      status.textContent = '✕ closed';
      // Also flag the card
      const card = document.getElementById('job-' + idx);
      if (card) card.style.opacity = '0.5';
    } else {
      status.style.color = 'var(--muted)';
      status.textContent = 'unclear';
    }
  } catch(e) {
    btn.textContent = 'Check it\'s still open';
    btn.disabled = false;
    status.textContent = 'check failed: ' + e.message.slice(0, 120);
  }
}

async function handlePostingClick(e, idx, url) {
  markSeenAndSave(url);
  // For Workday URLs, check if they're alive — they expire frequently
  if (/workday|myworkdayjobs/i.test(url)) {
    const linkEl = document.getElementById('link-' + idx);
    // Let the click through first, then check in background
    setTimeout(async () => {
      try {
        const apiKey = getKey();
        if (!apiKey) return;
        const res = await anthroFetch({
          model: SONNET_MODEL,
          max_tokens: 150,
          tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
          messages: [{ role: 'user', content: 'Does this URL return a valid job posting or a 404/error page? URL: ' + url + '. Reply with only VALID or DEAD.' }]
        });
        const data = await res.json();
        const text = data.content.filter(b => b.type === 'text').map(b => b.text).join('').toUpperCase();
        if (text.includes('DEAD') && linkEl) {
          linkEl.style.background = 'rgba(248,113,113,0.13)';
          linkEl.style.borderColor = 'rgba(248,113,113,0.4)';
          linkEl.style.color = 'var(--danger)';
          linkEl.textContent = 'Link may be dead ⚠';
          linkEl.title = 'Workday URLs expire. Try searching the company careers page directly';
        }
      } catch(e) { /* silent */ }
    }, 1500);
  }
}

function toggleNotes(idx) {
  const wrap = document.getElementById('notes-wrap-' + idx);
  if (!wrap) return;
  wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
  if (wrap.style.display === 'block') document.getElementById('notes-' + idx)?.focus();
}

function saveNotes(url, idx) {
  const el = document.getElementById('notes-' + idx);
  if (!el) return;
  const notes = el.value;
  const allNotes = LS.get('jf_notes') || {};
  if (notes.trim()) allNotes[url] = notes;
  else delete allNotes[url];
  LS.set('jf_notes', allNotes);
  // Update in currentJobs so it persists in view
  const job = currentJobs[idx];
  if (job) job.notes = notes;
  const savedDetails = LS.get(KEYS.savedDetails) || {};
  if (savedDetails[url]) { savedDetails[url].notes = notes; LS.set(KEYS.savedDetails, savedDetails); }
}

function toggleFavBtn(url, idx) {
  toggleFav(url);
  markSeen(url);
  const job = currentJobs[idx];
  if (job) {
    const savedDetails = LS.get(KEYS.savedDetails) || {};
    if (getSet(KEYS.favs).has(url)) savedDetails[url] = job;
    else if (!getSet(KEYS.applied).has(url)) delete savedDetails[url];
    LS.set(KEYS.savedDetails, savedDetails);
  }
  applyView();
}

function toggleDismissReasons(idx) {
  const div = document.getElementById('dismiss-reasons-' + idx);
  if (!div) return;
  div.style.display = div.style.display === 'none' ? 'flex' : 'none';
}

function dismissJob(idx, reasonKey) {
  const el = document.getElementById('job-' + idx);
  const url = el ? el.getAttribute('data-url') : null;
  let _blocked = null;
  if (url) {
    const _co = (currentJobs.find(x => x.url === url) || {}).company;
    dismiss(url, reasonKey); markSeen(url);
    if (reasonKey === 'company' && _co) { _blocked = { co: _co, more: blockCompanyFromNowOn(_co) }; applyView(); }
  }
  if (el) {
    el.style.transition = 'background 0.15s, opacity 0.35s, transform 0.35s';
    el.style.background = 'rgba(248,113,113,0.15)';
    el.style.borderColor = 'rgba(248,113,113,0.4)';
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transform = 'translateX(12px)';
      setTimeout(() => el.remove(), 380);
    }, 150);
  }
  showToast(_blocked ? `${_blocked.co} is hidden from now on${_blocked.more ? ' (' + _blocked.more + ' more job' + (_blocked.more === 1 ? '' : 's') + ' removed)' : ''}. Undo it under Companies in Settings.`
    : reasonKey && DISMISS_REASONS[reasonKey] ? `Dismissed (${DISMISS_REASONS[reasonKey]})` : 'Dismissed, won\'t show again');
  updateTabCounts();
}

function showToast(msg) {
  let toast = document.getElementById('jf-toast');
  if (!toast) {
    toast = document.createElement('div');
    toast.id = 'jf-toast';
    toast.style.cssText = 'position:fixed;bottom:24px;left:50%;transform:translateX(-50%);background:var(--surface);border:1px solid var(--border2);border-radius:8px;padding:9px 18px;font-family:"Source Sans 3",sans-serif;font-size:12px;color:var(--sub);z-index:999;transition:opacity 0.3s;pointer-events:none;';
    document.body.appendChild(toast);
  }
  toast.textContent = msg;
  toast.style.opacity = '1';
  clearTimeout(toast._timer);
  toast._timer = setTimeout(() => { toast.style.opacity = '0'; }, 2000);
}

// ── View / tab logic ────────────────────────────────────────────────────────
function setView(view) {
  currentView = view;
  ['all','new','favorites','applied','tracker'].forEach(v => {
    const el = document.getElementById('tab' + v.charAt(0).toUpperCase() + v.slice(1)); if(el) el.classList.toggle('active', v === view);
  });
  if (view === 'tracker') { renderTracker(); return; }
  applyView();
}

function setIndustryFilter(industry) {
  activeIndustryFilter = industry;
  localStorage.setItem('jf_view_industry', industry);
  renderIndustryChips();
  applyView();
}

function setSourceFilter(src) {
  activeSourceFilter = src;
  renderSourceChips();
  applyView();
}

function setFilterText(val) {
  filterText = val.trim().toLowerCase();
  applyView();
}

function renderIndustryChips() {
  const row = document.getElementById('indFilterRow');
  if (!row) return;
  // Count jobs per industry
  const counts = {};
  listedJobs().forEach(j => {
    const ind = j.industry || 'Tech';
    counts[ind] = (counts[ind] || 0) + 1;
  });
  if (!Object.keys(counts).length) { row.innerHTML = ''; return; }
  // Always show All chip plus chips with >= 1 job
  const industries = Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([k]) => k);
  const total = currentJobs.length;
  if (industries.length < 2) { row.innerHTML = ''; return; } // one industry: nothing to filter
  let html = `<button class="ind-chip${activeIndustryFilter === 'all' ? ' active' : ''}" onclick="setIndustryFilter('all')">All industries ${total}</button>`;
  industries.forEach(ind => {
    const c = counts[ind] || 0;
    html += `<button class="ind-chip${activeIndustryFilter === ind ? ' active' : ''}" onclick="setIndustryFilter('${_jsStr(ind)}')">${ind} ${c}</button>`;
  });
  row.innerHTML = html;
}

function renderSourceChips() {
  const wrap = document.getElementById('srcChips');
  if (!wrap) return;
  const listed = listedJobs();
  const atsCt  = listed.filter(j => /Greenhouse|Lever|Ashby|Workable|Teamtailor|Recruitee|SmartRecruiters|Personio|Workday|BambooHR|Breezy|Eightfold|iCIMS|Jibe|SuccessFactors|Oracle|Rippling|Gem|Pinpoint|JazzHR|UKG|Remotive|RemoteOK|We Work Remotely|Himalayas|Hacker News|Rostr|Jobicy/i.test(j.source || '')).length;
  const webCt  = listed.filter(j => !/Greenhouse|Lever|Ashby|Workable|Teamtailor|Recruitee|SmartRecruiters|Personio|Workday|BambooHR|Breezy|Eightfold|iCIMS|Jibe|SuccessFactors|Oracle|Rippling|Gem|Pinpoint|JazzHR|UKG|Remotive|RemoteOK|We Work Remotely|Himalayas|Hacker News|Rostr|Jobicy/i.test(j.source || '')).length;
  if ((!atsCt || !webCt) && activeSourceFilter === 'all') { wrap.innerHTML = ''; return; } // only worth showing when both kinds are present
  const chip = (id, label, ct) =>
    `<button class="src-chip${activeSourceFilter===id?' active':''}" onclick="setSourceFilter('${id}')">${label} ${ct}</button>`;
  wrap.innerHTML = chip('all','All sources',listed.length) + chip('ats','Your companies',atsCt) + chip('web','The web',webCt);
}

const VIEW_CHUNK = 50;
let _viewSig = '', _viewShown = VIEW_CHUNK, _viewRest = null, _moreObserver = null;
const moreJobsHtml = left => `<div class="more-jobs" id="moreJobs"><button class="plain-btn" onclick="showMoreJobs()">Show ${Math.min(VIEW_CHUNK, left)} more jobs (${left} not shown yet)</button></div>`;
function showMoreJobs() {
  const box = document.getElementById('moreJobs'); const r = _viewRest;
  if (!box || !r) return;
  const next = r.filtered.slice(_viewShown, _viewShown + VIEW_CHUNK);
  _viewShown += next.length;
  const left = r.filtered.length - _viewShown;
  box.insertAdjacentHTML('beforebegin', next.map(j => jobCard(j, r.minSal, r.jobIndexMap.get(j), r.ctx)).join(''));
  if (left > 0) box.outerHTML = moreJobsHtml(left); else box.remove();
  watchMoreJobs();
}
window.showMoreJobs = showMoreJobs;
function watchMoreJobs() {
  if (_moreObserver) _moreObserver.disconnect();
  const box = document.getElementById('moreJobs');
  if (!box || typeof IntersectionObserver === 'undefined') return;
  _moreObserver = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) showMoreJobs(); }, { rootMargin: '600px' });
  _moreObserver.observe(box);
}
function applyView() {
  const minSal = parseInt(document.getElementById('minSal')?.value) || 100000;
  const favs = getSet(KEYS.favs);
  const applied = getSet(KEYS.applied);
  // Hoisted once per render — jobCard() used to re-fetch (JSON.parse + new Set) each of these
  // independently for every card; with 100+ displayed jobs that's 100+ redundant localStorage
  // parses of values that don't change during a single render pass.
  const seenSet = getSet(KEYS.seen);
  const dismissedSet = getSet(KEYS.dismissed);
  const statusMap = LS.get(KEYS.status) || {};
  const jobCardCtx = { favs, applied, seenSet, dismissedSet, statusMap };
  const savedDetails = LS.get(KEYS.savedDetails) || {};
  // For saved/applied views, merge in persisted details for jobs not in current results
  const allKnownJobs = [...currentJobs];
  if (currentView === 'favorites' || currentView === 'applied') {
    const currentUrls = new Set(currentJobs.map(j => j.url));
    Object.values(savedDetails).forEach(j => {
      if (!currentUrls.has(j.url) && (favs.has(j.url) || applied.has(j.url))) {
        allKnownJobs.push({ ...j, _fromSaved: true });
      }
    });
  }
  const _listed = new Set(listedJobs());
  let filtered = allKnownJobs.filter(j => j._fromSaved || dismissedSet.has(j.url) || _listed.has(j)); // jobCard itself leaves out dismissed ones
  if (activeIndustryFilter && activeIndustryFilter !== 'all') {
    filtered = filtered.filter(j => (j.industry || 'Tech') === activeIndustryFilter);
  }
  // Source filter (ATS direct vs Claude web search)
  // Static ATS labels + generic registry labels joined into one pattern
  const _atsSrcRe = new RegExp(
    ['Greenhouse','Lever','Ashby','Workable','Teamtailor','Recruitee','SmartRecruiters','Personio','Workday',
     ...GENERIC_ATS.map(a => a.label.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')),
     'Remotive','RemoteOK','We Work Remotely','Himalayas','Hacker News','Rostr','Jobicy'].join('|'), 'i'
  );
  if (activeSourceFilter === 'ats') {
    filtered = filtered.filter(j => _atsSrcRe.test(j.source || ''));
  } else if (activeSourceFilter === 'web') {
    filtered = filtered.filter(j => !_atsSrcRe.test(j.source || ''));
  }
  // Text search: title + company + industry
  if (filterText) {
    filtered = filtered.filter(j => {
      const haystack = `${j.title || ''} ${j.company || ''} ${j.industry || ''}`.toLowerCase();
      return haystack.includes(filterText);
    });
  }
  if (currentView === 'new') filtered = filtered.filter(j => j.isNewThisSearch);
  if (currentView === 'favorites') filtered = filtered.filter(j => favs.has(j.url));
  if (currentView === 'applied') filtered = filtered.filter(j => applied.has(j.url));
  // Score threshold filter
  const threshold = parseInt(document.getElementById('scoreThreshold')?.value) || 0;
  if (threshold > 0 && currentView !== 'favorites' && currentView !== 'applied') {
    filtered = filtered.filter(j => (j.score || 0) >= threshold);
  }
  // Age filter — use posted_at when available, fall back to firstSeen
  const maxAge = parseInt(document.getElementById('maxAgeSelect')?.value) || 0;
  if (maxAge > 0 && currentView !== 'favorites' && currentView !== 'applied') {
    const cutoff = Date.now() - maxAge * 86400000;
    filtered = filtered.filter(j => {
      const ts = j.posted_at ? new Date(j.posted_at).getTime() : (j.firstSeen || 0);
      return ts >= cutoff;
    });
  }
  const _sortBy = document.getElementById('sortSelect')?.value || 'score';
  filtered = [...filtered].sort((a, b) => {
    if (_sortBy === 'salary') {
      const aS = a.salary_max || a.salary_min || 0;
      const bS = b.salary_max || b.salary_min || 0;
      return bS - aS || (b.score || 0) - (a.score || 0);
    }
    if (_sortBy === 'date') {
      return (b.firstSeen || 0) - (a.firstSeen || 0) || (b.score || 0) - (a.score || 0);
    }
    if (_sortBy === 'company') {
      return (a.company || '').localeCompare(b.company || '') || (b.score || 0) - (a.score || 0);
    }
    return (b.score || 0) - (a.score || 0); // default: score
  });

  let html = '';
  if (!filtered.length) {
    html = currentView === 'new'
      ? '<div class="empty"><div class="empty-h">No new listings.</div><div class="empty-s">All results appeared in your last search too.</div></div>'
      : currentView === 'favorites'
      ? '<div class="empty"><div class="empty-h">No saved jobs yet.</div><div class="empty-s">Click ☆ save on any job card.</div></div>'
      : currentView === 'applied'
      ? '<div class="empty"><div class="empty-h">No tracked jobs yet.</div><div class="empty-s">Use the "track status" dropdown on any job card.</div></div>'
      : '<div class="empty"><div class="empty-h">No results.</div><div class="empty-s">Try a new search.</div></div>';
  } else {
    const jobIndexMap = new Map(allKnownJobs.map((j, i) => [j, i]));
    // Drawing every card at once put 66,000 elements on the page and Chrome flagged the tab for memory. The first
    // chunk draws now and the rest loads as you scroll down. A change of tab or filter starts over from the top.
    const sig = [currentView, activeIndustryFilter, activeSourceFilter, filterText, threshold, maxAge, _sortBy].join('|');
    if (sig !== _viewSig) { _viewSig = sig; _viewShown = VIEW_CHUNK; }
    _viewRest = { filtered, minSal, jobIndexMap, ctx: jobCardCtx };
    const cards = filtered.slice(0, _viewShown).map(j => jobCard(j, minSal, jobIndexMap.get(j), jobCardCtx)).join('')
      + (filtered.length > _viewShown ? moreJobsHtml(filtered.length - _viewShown) : '');
    html = cards || '<div class="empty"><div class="empty-h">All hidden.</div><div class="empty-s">Uncheck "hide seen" or restore dismissed jobs.</div></div>';
    // Append collapsed filtered section (only on 'all' tab, only if there are dropped jobs)
    if (droppedJobs.length && currentView === 'all') {
      const items = droppedJobs.map(j => {
        const href = j.url ? `href="${escapeHtml(_webUrl(j.url))}" target="_blank" rel="noopener"` : '';
        return `<div class="filtered-item">
          <span class="fi-reason">${escapeHtml(j._dropReason || 'filtered')}</span>
          <a class="fi-title" ${href}>${escapeHtml(j.title || 'Untitled')}</a>
          <span class="fi-co">@ ${escapeHtml(j.company || '?')}</span>
          ${j.location ? `<span class="fi-co">· ${escapeHtml(j.location)}</span>` : ''}
        </div>`;
      }).join('');
      html += `<div class="filtered-section" id="filteredSection">
        <button class="filtered-toggle" onclick="document.getElementById('filteredSection').classList.toggle('open')">
          <i class="ft-icon">▶</i> ${droppedJobs.length} filtered out, expand to peek
        </button>
        <div class="filtered-list">${items}</div>
      </div>`;
    }
  }
  document.getElementById('results').innerHTML = html;
  watchMoreJobs();
  renderIndustryChips();
  renderSourceChips();
  // Show filter bar whenever there are results
  const filterBar = document.getElementById('filterBar');
  if (filterBar) filterBar.style.display = currentJobs.length ? 'flex' : 'none';
  updateTabCounts();
}

function updateTabCounts() {
  const favs = getSet(KEYS.favs);
  const applied = getSet(KEYS.applied);
  const dismissed = getSet(KEYS.dismissed);
  const statusMap = LS.get(KEYS.status) || {};
  const visible = listedJobs();
  const newCount = visible.filter(j => j.isNewThisSearch).length;
  const currentUrls = new Set(currentJobs.map(j => j.url));
  document.getElementById('ctAll').textContent = visible.length || '';
  const ctNew = document.getElementById('ctNew'); if (ctNew) ctNew.textContent = newCount || '';
  updateScanStatus();
  document.getElementById('ctFavs').textContent = [...favs].filter(u => currentUrls.has(u)).length || '';
  document.getElementById('ctApplied').textContent = [...applied].filter(u => currentUrls.has(u)).length || '';
  const ctTracker = document.getElementById('ctTracker'); if (ctTracker) ctTracker.textContent = Object.keys(statusMap).length || '';
}

// ── Pipeline tracker ────────────────────────────────────────────────────────
const TRACKER_STAGES = [
  { key: 'applied',      label: 'Applied',        color: 'var(--info)' },
  { key: 'phone_screen', label: 'Phone Screen',    color: '#b3b8fb' },
  { key: 'interview',    label: 'Interviewing',    color: '#b8a0d4' },
  { key: 'final_round',  label: 'Final Round',     color: 'var(--accent)' },
  { key: 'offer',        label: 'Offer Received',  color: 'var(--accent2)' },
  { key: 'rejected',     label: 'Rejected',        color: 'var(--muted)' },
  { key: 'no_response',  label: 'No Response',     color: 'var(--muted)' },
];

function statusSelectHtml(currentStatus, onchangeExpr) {
  return `<select class="status-select${currentStatus ? ' status-' + currentStatus : ''}" onchange="${onchangeExpr}">
    ${TRACKER_STAGES.map(s => `<option value="${s.key}"${currentStatus === s.key ? ' selected' : ''}>${s.label}</option>`).join('')}
    <option value="">Remove</option>
  </select>`;
}

// Pipeline watch: an application that is still in progress should not lose its posting without a word. After each scan,
// a tracked job that is no longer listed, while its company's board is still being read, is marked as gone.
// If the company shows no other board jobs, or the job was filtered rather than missing, nothing is claimed.
const WATCH_STAGES = ['applied', 'phone_screen', 'interview', 'final_round'];
function updatePostingWatch(jobs, dropped) {
  try {
    const statusMap = LS.get(KEYS.status) || {}, saved = LS.get(KEYS.savedDetails) || {};
    const watch = LS.get('jf_posting_watch') || {}, now = Date.now();
    const listed = new Set(jobs.map(j => j.url));
    const filtered = new Set((dropped || []).map(j => j.url));
    const boardCompanies = new Set(jobs.filter(j => _isBoardSource(j.source)).map(j => j.company));
    for (const url of Object.keys(watch)) if (!(url in statusMap)) delete watch[url];
    for (const [url, d] of Object.entries(statusMap)) {
      if (!WATCH_STAGES.includes(typeof d === 'string' ? d : d?.status)) { delete watch[url]; continue; }
      if (listed.has(url)) { watch[url] = { lastSeen: now }; continue; }
      if (filtered.has(url)) continue;
      const company = (saved[url] || {}).company;
      if (!company || !boardCompanies.has(company)) continue;
      watch[url] = { ...watch[url], missingSince: watch[url]?.missingSince || now };
    }
    LS.set('jf_posting_watch', watch);
  } catch (e) { console.warn('posting watch failed', e); }
}

function renderTracker() {
  const statusMap = LS.get(KEYS.status) || {};
  const savedDetails = LS.get(KEYS.savedDetails) || {};
  const trackedUrls = Object.keys(statusMap);
  if (!trackedUrls.length) {
    document.getElementById('results').innerHTML = '<div class="empty"><div class="empty-h">No tracked applications yet.</div><div class="empty-s">Use "track status" on any job card to start tracking.</div></div>';
    updateTabCounts();
    return;
  }
  const trackedJobs = trackedUrls.map(url => {
    const job = currentJobs.find(j => j.url === url) || savedDetails[url] || {};
    const d = getStatusData(url) || {};
    return { title: '', company: '', score: 0, ...job, url, _status: d.status || statusMap[url], _statusData: d };
  });
  const watch = LS.get('jf_posting_watch') || {};
  const goneCount = trackedUrls.filter(u => watch[u]?.missingSince && WATCH_STAGES.includes(getStatus(u))).length;
  let html = '<div class="tracker-wrap">';
  if (goneCount) html += `<div class="tracker-notice">${goneCount === 1 ? 'One application' : goneCount + ' applications'} no longer ${goneCount === 1 ? 'appears' : 'appear'} on the company's job board. That usually means the role was filled or paused. Your saved copy of the posting is under the row, for interview prep.</div>`;
  TRACKER_STAGES.forEach(stage => {
    const jobs = trackedJobs.filter(j => j._status === stage.key).sort((a, b) => (b.score || 0) - (a.score || 0));
    if (!jobs.length) return;
    html += `<div class="tracker-stage">
      <div class="tracker-stage-hd" style="color:${stage.color}">${stage.label}<span style="color:var(--muted);font-size:9px;margin-left:6px;">${jobs.length}</span></div>`;
    jobs.forEach((j, rowIdx) => {
      const isDeadUrl = j.url && /[?&]error=true/i.test(j.url);
      const linkHtml = isDeadUrl
        ? `<span style="font-family:'Source Sans 3',sans-serif;font-size:10px;color:var(--danger);">expired</span>`
        : j.url ? `<a class="tracker-link" href="${escapeHtml(_webUrl(j.url))}" target="_blank">view →</a>` : '';
      const d = j._statusData || {};
      const detailId = `tdet-${stage.key}-${rowIdx}`;
      const safeUrl = _jsStr(j.url);
      const gone = WATCH_STAGES.includes(stage.key) ? watch[j.url]?.missingSince : 0;
      const goneHtml = gone ? `<span class="tracker-gone" title="Not on the company's job board in your scan of ${escapeHtml(new Date(gone).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }))}, while its other jobs were.">posting gone</span>` : '';
      const copyHtml = gone && j.description ? `<details class="tracker-copy" open><summary>Saved copy of the posting</summary><div>${escapeHtml(j.description)}</div></details>` : '';
      html += `<div class="tracker-row">
        <div class="tracker-title" title="${escapeHtml(j.title || '')}">${escapeHtml(j.title || j.url)}</div>
        <div class="tracker-co" title="${escapeHtml(j.company || '')}">${escapeHtml(j.company) || '—'}</div>
        <div class="tracker-score">${j.score || ''}</div>
        ${goneHtml}${linkHtml}
        ${statusSelectHtml(stage.key, `changeStatusTracker('${safeUrl}', this.value)`)}
        <button class="tracker-expand" onclick="document.getElementById('${detailId}').classList.toggle('open');this.textContent=document.getElementById('${detailId}').classList.contains('open')?'▴':'▾'">▾</button>
      </div>
      ${copyHtml}
      <div class="tracker-detail" id="${detailId}">
        <div class="tracker-detail-grid">
          <div class="tracker-field">
            <label>Date applied</label>
            <input type="date" value="${d.dateApplied || ''}" onchange="saveStatusField('${safeUrl}','dateApplied',this.value)">
          </div>
          <div class="tracker-field">
            <label>Contact / recruiter</label>
            <input type="text" placeholder="Name, email, LinkedIn..." value="${escapeHtml(d.contact || '')}" onchange="saveStatusField('${safeUrl}','contact',this.value)">
          </div>
          <div class="tracker-field">
            <label>Follow-up date</label>
            <input type="date" value="${d.followUpDate || ''}" onchange="saveStatusField('${safeUrl}','followUpDate',this.value);renderFollowupBanner()">
          </div>
          <div class="tracker-field">
            <label>Notes</label>
            <textarea onchange="saveStatusField('${safeUrl}','notes',this.value)">${escapeHtml(d.notes || '')}</textarea>
          </div>
        </div>
      </div>`;
    });
    html += '</div>';
  });
  html += '</div>';
  document.getElementById('results').innerHTML = html;
  updateTabCounts();
}

function changeStatusTracker(url, val) {
  setStatus(url, val);
  renderTracker();
  renderFollowupBanner();
}

function renderFollowupBanner() {
  const banner = document.getElementById('followupBanner');
  const itemsEl = document.getElementById('followupItems');
  if (!banner || !itemsEl) return;
  const statusMap = LS.get(KEYS.status) || {};
  const today = new Date().toISOString().split('T')[0];
  const savedDetails = LS.get(KEYS.savedDetails) || {};
  const due = Object.entries(statusMap).filter(([url, d]) => {
    if (typeof d !== 'object') return false;
    if (!d.followUpDate) return false;
    if (['rejected','no_response','offer'].includes(d.status)) return false;
    return d.followUpDate <= today;
  }).map(([url, d]) => {
    const job = currentJobs.find(j => j.url === url) || savedDetails[url] || {};
    return { url, title: job.title || url, company: job.company || '', followUpDate: d.followUpDate };
  });
  if (!due.length) { banner.classList.remove('show'); return; }
  itemsEl.innerHTML = due.map(j =>
    `<span class="followup-item"><a href="${escapeHtml(_webUrl(j.url))}" target="_blank" style="color:var(--accent);text-decoration:none;">${escapeHtml(j.title)}${j.company ? ' @ ' + escapeHtml(j.company) : ''}</a> <span style="font-family:'Source Sans 3',sans-serif;font-size:10px;color:var(--muted);">(${escapeHtml(j.followUpDate)})</span></span>`
  ).join(' &nbsp;·&nbsp; ');
  banner.classList.add('show');
}

// Free/throwaway web-hosting domains seen used to impersonate real companies in fake job
// postings (e.g. "Senior Analyst, Consumer Insights @ Netflix" served from
// athomejobs5.10001mb.com — an invalid-cert free host, not anything Netflix operates). No
// legitimate company posts its own job listings on ultra-free shared hosting like this, so a
// match here is treated as a likely scam/impersonation and hard-dropped rather than just
// flagged, regardless of how well the listing otherwise scores. Extend this list the same way
// as the dead-slug lists — add a domain here as soon as a real instance like this is confirmed.
const SUSPICIOUS_HOST_RE = /(^|\.)10001mb\.com$/i;
function isSuspiciousHostDomain(url) {
  if (!url) return false;
  try { return SUSPICIOUS_HOST_RE.test(new URL(url).hostname); }
  catch { return false; }
}

// Aggregator/recruiting platforms that post OTHER companies' listings through one shared ATS
// board — not a scam, but "company" is wrong for every single job on the board, which breaks
// industry/company-tier scoring and hides who the real employer actually is. Found via a real
// example: jobs.lever.co/jobgether carries 4,767 jobs (clinical data engineering, software
// engineering, a numbered "#49426 Video Annotation" ticket — completely unrelated roles no single
// employer would post), all attributed to "company: Jobgether" by AI search, which just took the
// board's branding at face value. Jobgether itself is a real, legitimate 200k+-listing remote job
// aggregator (jobgether.com) — the issue is attribution, not fraud, hence a separate list/check
// from SUSPICIOUS_HOST_RE rather than folding it into the scam-domain one.
const AGGREGATOR_BOARD_RE = /jobs\.lever\.co\/jobgether\b/i;
function isAggregatorBoardUrl(url) {
  if (!url) return false;
  return AGGREGATOR_BOARD_RE.test(url);
}

// Detect search-result / listing pages vs actual job-posting URLs. Module-level (was local to
// runSearch) so loadCache can purge already-cached junk with the same rules, no rescan needed.
const KNOWN_ATS_RE = /rippling\.com|jobs\.gem\.com|pinpointhq\.com|applytojob\.com|ultipro\.com|greenhouse\.io|lever\.co|ashbyhq\.com|workday\.com|icims\.com|taleo\.com|bamboohr\.com|smartrecruiters\.com|jobvite\.com|wellfound\.com|amazon\.jobs/i;
// A company's whole job board on a hosted ATS (e.g. ats.rippling.com/quavo-inc/jobs), not one posting.
// Web search sometimes returns these as if they were the job; the bare-/jobs rule in isSearchUrl
// missed them because the company slug sits in front of /jobs.
function isAtsBoardIndex(url) {
  if (!url) return false;
  try {
    const u = new URL(url);
    const h = u.hostname.toLowerCase();
    const seg = u.pathname.toLowerCase().split('/').filter(Boolean);
    if (/[?&](gh_jid|jobid|job_id)=/i.test(u.search)) return false;
    if (h === 'ats.rippling.com') return seg.length <= 2 && (seg.length < 2 || seg[1] === 'jobs');
    if (/(^|\.)greenhouse\.io$/.test(h)) return seg.length <= 1 || (seg.length === 2 && seg[1] === 'jobs');
    if (h === 'jobs.lever.co' || h === 'jobs.eu.lever.co' || h === 'jobs.ashbyhq.com' || h === 'jobs.gem.com' || h === 'jobs.smartrecruiters.com') return seg.length <= 1;
    if (h === 'apply.workable.com') return seg.length <= 1 || (seg.length === 2 && seg[1] === 'jobs');
    if (/\.myworkdayjobs\.com$/.test(h)) return !seg.includes('job');
    if (h === 'recruiting.ultipro.com') return !seg.includes('opportunitydetail');
    if (/\.(bamboohr\.com|breezy\.hr|recruitee\.com|teamtailor\.com|pinpointhq\.com|applytojob\.com|jobs\.personio\.(de|com))$/.test(h)) return seg.length === 0 || (seg.length === 1 && /^(careers|jobs|postings|en|apply)$/.test(seg[0]));
  } catch {}
  return false;
}
const _isDirectJob = j => j._raw === true || / Direct$/.test(j.source || '');
const _companyKey = c => String(c || '').toLowerCase().replace(/[,.]|\b(inc|llc|ltd|corp|co)\b/g, '').replace(/\s+/g, ' ').trim();

function isSearchUrl(url) {
  if (!url) return false;
  if (isAtsBoardIndex(url)) return true;
  try {
    const u = new URL(url);
    const p = u.pathname.toLowerCase().replace(/\/$/, '');
    const q = u.search.toLowerCase();
    const h = u.hostname.toLowerCase();
    // A URL carrying a specific job id is a posting, never a search page. Stripe's Greenhouse links look
    // like stripe.com/jobs/search?gh_jid=7118945 — the "/search" path tripped the rule below and every
    // Stripe job (25 in one scan, all verified direct from the board) was dropped as a "junk URL".
    if (/[?&](gh_jid|jvi|jobid|job_id)=\d/.test(q)) return false;
    // Search result patterns
    if (p.includes('/search') && q) return true;
    if (q.includes('search=') || q.includes('?q=') || q.includes('&q=')) return true;
    if (q.includes('keywords=') || q.includes('query=')) return true;
    if (q.includes('sort=newest') || q.includes('sort=date')) return true;
    // Bare careers/jobs homepages — path ends at /careers or /jobs with nothing specific after.
    // Exempt when a job-identifying query param is present: companies that self-host a
    // Greenhouse board on a custom domain (e.g. pinterestcareers.com/jobs/?gh_jid=7890197)
    // put the actual job identity ENTIRELY in the query string — every posting shares the
    // identical bare /jobs path, so without this exemption every single job at such a
    // company (not just AI-search duplicates lacking a real URL) was being dropped as a
    // "generic search page," even when url_verified:true from a direct ATS fetch.
    const hasJobIdParam = /[?&](gh_jid|jvi|jobid|job_id|gh_src)=/.test(q);
    if (!hasJobIdParam && (/^(\/[a-z-]{2,5})?\/careers$/.test(p) || /^(\/[a-z-]{2,5})?\/jobs$/.test(p))) return true;
    // careers.company.com with no specific job path
    if (h.startsWith('careers.') && p.length < 3) return true;
    // Indeed — real postings live at /viewjob?jk=…, /rc/clk?jk=…, /pagead/clk, /job/…; anything
    // else on the domain is a search, company page, or SEO landing page (e.g. the static
    // /q-personalization-l-remote-jobs.html format, which the old &l=-only check missed — AI
    // search returned one as a "posting" and clicking it just dumped the user on Indeed search).
    if (h.includes('indeed.com')) {
      if (q.includes('&l=') || p.includes('/cmp/')) return true;
      if (!/^\/(m\/)?(viewjob|rc\/clk|pagead\/clk|job\/)/.test(p) && !/[?&]v?jk=/.test(q)) return true;
    }
    // LinkedIn — /jobs/search and keyword landing pages (/jobs/personalization-jobs); real
    // postings are /jobs/view/<id>
    if (h.includes('linkedin.com') && (p.includes('/jobs/search') || /^\/jobs\/[^/]+-jobs$/.test(p))) return true;
    // Glassdoor — SEO search pages end in -jobs-SRCH_…htm; real postings use /job-listing/ or ?jl=
    if (h.includes('glassdoor.') && /-jobs-srch_/.test(p)) return true;
  } catch { return false; }
  return false;
}

// ── Render results ─────────────────────────────────────────────────────────
// Background dead-link checker — runs after render, doesn't block UI
async function checkDeadLinks(jobs, signal, { liveOnly = false } = {}) {
  // Check every non-direct-fetch job — _raw (direct ATS) jobs were just confirmed live by
  // the fetch itself, so checking them again is redundant. Everything from AI web search gets
  // checked regardless of its self-reported url_verified flag: that flag only means "the model
  // believes this looks like a direct posting URL," not that it actually confirmed the URL
  // resolves — AI search routinely returns confident "verified" URLs for postings that 404 or
  // were never live (e.g. a hallucinated/stale Lever slug). Previously this only spot-checked
  // 10 "verified" jobs and used a direct browser fetch, which silently no-ops on any host without
  // an Access-Control-Allow-Origin header (most hosted ATS job pages, including Lever's) — so the
  // check was effectively a no-op for the majority of AI-search results. Routing through the local
  // proxy does the HEAD request server-to-server, where CORS doesn't apply.
  // builtin.com was previously excluded here alongside linkedin/indeed/glassdoor, but unlike
  // those three (confirmed live: LinkedIn 404s, Indeed 401s, Glassdoor 403s on the proxy check —
  // real bot-blocking), BuiltIn returns a clean 200 with readable body text through the exact
  // same proxy path. Found via a real example: an ElevenLabs "Content Operations" listing that
  // had been removed from BuiltIn back in January was still showing as "seen today" / "strong
  // match" in August with no dead-link badge at all, purely because it was never checked.
  const toCheck = jobs
    .filter(j => j.url && (liveOnly || !j._raw) && j._deadLink !== true)
    .filter(j => !/linkedin\.com|indeed\.com|glassdoor\.com/i.test(j.url));
  if (!toCheck.length) return;

  // Postings that are actually closed often still return 200 with a banner rather than a real
  // 404/410 — status-code-only checking misses these entirely.
  const closedTextRe = /no longer accepting applications|position has (?:been\s+)?filled|this (?:job|position|role) is no longer (?:available|active)|posting has closed|this posting is closed|application(?:s)? (?:are|is) closed|job has expired|no longer open|this role has been closed|this job (?:was|has been) removed|sorry,?\s*this job was removed/i;

  // Some companies' Greenhouse boards redirect their vanity job URL through their own
  // Cloudflare-protected careers domain (e.g. seatgeek.com/jobs/N?gh_jid=N), which returns a
  // bot-challenge 403 to any non-browser fetch — no amount of header spoofing gets past a real
  // Cloudflare Managed Challenge. But the underlying boards-api.greenhouse.io JSON endpoint (the
  // same one our own direct-fetch already trusts) is unprotected and CORS-open, and gives
  // *structured* location/status data — strictly better than scraping page text even when the
  // vanity page itself is reachable. When a URL carries a gh_jid, use that instead of the proxy.
  const ghSlugLookup = new Map(ghSlugs.map(([n, s]) => [n.toLowerCase(), s]));
  try {
    const customGh = JSON.parse(localStorage.getItem('jf_custom_slugs') || '{}').gh || [];
    customGh.forEach(([n, s]) => ghSlugLookup.set((n || '').toLowerCase(), s));
  } catch { /* malformed custom-slugs storage — ignore, fall back to built-ins only */ }

  // Ashby job URLs are self-describing (jobs.ashbyhq.com/{slug}/{jobId}) -- no company-name
  // lookup needed, unlike Greenhouse's gh_jid. Same CORS-open, structured-data logic: found via a
  // real example (an AI-search-sourced Ashby job self-reported with a full location score despite
  // the actual posting being on-site New York) -- Ashby's own posting-api confirms isRemote:false,
  // workplaceType:"OnSite" for that job, so hitting it directly beats trusting Claude's self-report.
  const ashbyUrlRe = /jobs\.ashbyhq\.com\/([^\/]+)\/([0-9a-f-]{36})/i;

  // Modern Greenhouse job-board URLs (job-boards.greenhouse.io/{slug}/jobs/{id}) are
  // self-describing like Ashby's — no company-name→slug lookup needed, unlike the legacy
  // gh_jid= query-param style below. Found via a real example: an AI-search-sourced SoundCloud
  // listing (job-boards.greenhouse.io/soundcloud71/jobs/8624637002) self-reported as remote-
  // friendly despite the real posting being hybrid-only ("This role is not remote eligible.") —
  // the gh_jid regex never matched this URL shape at all, so it never got the structured-data
  // cross-check that legacy gh_jid= URLs and Ashby URLs already receive.
  const ghModernUrlRe = /(?:job-)?boards\.greenhouse\.io\/([^\/]+)\/jobs\/(\d+)/i;

  await Promise.allSettled(toCheck.map(async j => {
    try {
      const ghJidMatch = j.url.match(/[?&]gh_jid=(\d+)/);
      const ghSlug = ghJidMatch ? ghSlugLookup.get((j.company || '').toLowerCase()) : null;
      const ghModernMatch = j.url.match(ghModernUrlRe);
      const ashbyMatch = j.url.match(ashbyUrlRe);

      let status, bodyText = '', ghLocation = null;
      if (ghJidMatch && ghSlug) {
        const gr = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(ghSlug)}/jobs/${ghJidMatch[1]}`, { signal });
        status = gr.status;
        if (gr.ok) {
          const gd = await gr.json();
          ghLocation = gd.location?.name || null;
          bodyText = stripHtml(gd.content || '');
        }
      } else if (ghModernMatch) {
        const gr = await fetch(`https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(ghModernMatch[1])}/jobs/${ghModernMatch[2]}`, { signal });
        status = gr.status;
        if (gr.ok) {
          const gd = await gr.json();
          ghLocation = gd.location?.name || null;
          bodyText = stripHtml(gd.content || '');
        }
      } else if (ashbyMatch) {
        const ar = await fetch(`https://api.ashbyhq.com/posting-api/job-board/${encodeURIComponent(ashbyMatch[1])}`, { signal });
        status = ar.ok ? 200 : ar.status;
        if (ar.ok) {
          const ad = await ar.json();
          const job = (ad.jobs || []).find(x => x.id === ashbyMatch[2]);
          if (!job) { status = 404; } // job existed on the board response but not this specific ID — likely removed/delisted
          else {
            ghLocation = job.isRemote ? null : (job.location || null); // only correct when it's NOT self-reported remote
            bodyText = stripHtml(job.descriptionHtml || job.descriptionPlain || '');
          }
        }
      } else {
        const r = await fetch(`${BACKEND}/proxy/check-url?url=${encodeURIComponent(j.url)}`, { signal });
        if (!r.ok) return;
        ({ status, bodyText } = await r.json());
      }
      const idx = currentJobs.findIndex(c => c.url === j.url);
      if (idx < 0) return;
      const card = document.getElementById(`job-${idx}`);
      const titleEl = card ? card.querySelector('.job-title') : null;

      // Structured location from the Greenhouse/Ashby APIs is higher-confidence than any regex
      // scan of raw page text — apply it directly rather than running it through the heuristic below.
      if (ghLocation && !liveOnly && !currentJobs[idx]._locFlaggedByContentCheck) {
        const alreadyReflected = (currentJobs[idx].location || '').toLowerCase().includes(ghLocation.toLowerCase());
        currentJobs[idx] = {
          ...currentJobs[idx],
          _locFlaggedByContentCheck: true,
          ...(!alreadyReflected ? { location: ghLocation, _locCorrectedThisPass: true } : {}),
        };
      }

      // A job an earlier check couldn't verify (403) is checked again each scan; if it answers now, the old mark goes.
      if (status !== 403 && currentJobs[idx]._deadLink === 'blocked') {
        const { _deadLink, ...rest } = currentJobs[idx]; currentJobs[idx] = rest;
        card?.querySelector('.badge-blocked')?.remove();
      }
      if (liveOnly && status === 403) return; // the recheck only acts on a clear "gone"
      if (status === 404 || status === 410 || status === 403) {
        // _locCorrectedThisPass is the existing "needs a full re-score + re-render, not just a
        // badge" trigger (see the end of this function) — reused here (not just for the 403/
        // 'blocked' case, which isn't a confirmed-dead verdict) so normalizeJobScore's new
        // _deadLink==true zeroing above actually takes effect in the tier badge/sort/button
        // styling immediately, not just on the next full page reload.
        currentJobs[idx] = { ...currentJobs[idx], _deadLink: status === 403 ? 'blocked' : true, ...(status !== 403 ? { _locCorrectedThisPass: true } : {}) };
        if (titleEl && !titleEl.querySelector('.dead-badge')) {
          const badge = document.createElement('span');
          badge.className = status === 403 ? 'dead-badge badge-blocked' : 'dead-badge';
          badge.title = status === 403 ? 'URL blocked (403). The site refused the check; that doesn\'t necessarily mean the posting is gone. Verify manually.' : 'Link returned 404/410. Posting likely removed.';
          badge.textContent = status === 403 ? '? unverified' : '✕ dead link';
          titleEl.appendChild(badge);
        }
        return;
      }

      // Content-based checks below only make sense on a live 200 page whose body we could read.
      if (!bodyText) return;

      if (closedTextRe.test(bodyText)) {
        currentJobs[idx] = { ...currentJobs[idx], _deadLink: true, _locCorrectedThisPass: true };
        if (titleEl && !titleEl.querySelector('.dead-badge')) {
          const badge = document.createElement('span');
          badge.className = 'dead-badge';
          badge.title = 'Posting page says the role is closed/filled, even though the URL itself returned 200';
          badge.textContent = '✕ closed';
          titleEl.appendChild(badge);
        }
        return; // a closed posting's location doesn't matter — skip the location check below
      }
      if (liveOnly) return; // the page-load recheck only asks whether the posting is still up

      // A genuinely remote-eligible posting almost always says so somewhere on the page (a
      // location field, an intro blurb, a benefits list) — found via a real example: a Meta
      // posting ("Product Content Engineer") self-reported as Remote in our data despite its
      // real location field reading "Menlo Park, CA +2 locations" and the word "remote" not
      // appearing ANYWHERE on the entire page. Meta isn't on a trackable ATS (no structured-data
      // bypass available like GH/Ashby), so this absence-of-evidence check is the only signal
      // available for career pages like it — if we claim Remote but the real page never once
      // uses the word, that disagreement is itself strong evidence the self-report is wrong.
      if (/remote/i.test(currentJobs[idx].location || '') && !/remote/i.test(bodyText) && !currentJobs[idx]._locFlaggedByContentCheck) {
        currentJobs[idx] = { ...currentJobs[idx], _locFlaggedByContentCheck: true, _locContradicted: true, _locCorrectedThisPass: true };
        if (titleEl && !titleEl.querySelector('.badge-loc-corrected, .badge-loc-check')) {
          const badge = document.createElement('span');
          badge.className = 'dead-badge badge-loc-check';
          badge.title = 'Self-reported as Remote, but the real posting never uses the word "remote" anywhere on the page — likely office-based. Worth a manual check.';
          badge.textContent = '⚠ remote unconfirmed';
          titleEl.appendChild(badge);
        }
        return;
      }

      // AI-search-sourced jobs (unlike direct-fetch ATS jobs) have no structured location field
      // to cross-check — Claude just self-reports whatever it inferred, and that's sometimes
      // wrong (e.g. self-reports bare "Remote" for a role that's actually UK/Mexico-only, which
      // then scores near-max on location since nothing in the wrong location string looks
      // non-US). This is the only place that content-checks the real posting for those jobs.
      //
      // _nonUsRe alone isn't enough here — it has no UK/EU terms (those are scored separately,
      // gated by the user's allowUKEU toggle), so on a real UK listing it can skip right past the
      // actual "Maidstone, United Kingdom" location line and instead match an unrelated later
      // mention (e.g. "Caseware is one of Canada's original Fintech companies" company-history
      // trivia) — confirmed against a real posting while building this. Combining with a UK/EU
      // regex and taking the EARLIEST match across both fixes that: every ATS-style page renders
      // title/location/department as the first real text block, so whichever pattern matches
      // first is overwhelmingly likely to be the actual location line, not incidental boilerplate
      // that tends to appear later (company description, footer, "similar jobs" widget).
      //
      // Rather than a blunt score-zeroing flag, this corrects the `location` FIELD itself and lets
      // the existing isNonUS/isUKEU branches in normalizeJobScore do the (already-correct, allowUKEU-
      // aware) scoring — so a confirmed-UK job still gets the UK/EU treatment the user asked for,
      // not a hard reject.
      const _ukEuRe = new RegExp(_LOC_UKEU, 'i');

      // The earliest-match heuristic above assumes the real location line is near the top of the
      // page — true for most ATS-hosted pages, but not for aggregator sites with heavy nav/menu
      // boilerplate before the actual content (found via a real example: jobgether.com renders
      // several KB of menu markup before its "Key facts: Remote from: United Kingdom" block, which
      // landed at character ~4400, far past any reasonable "early" cutoff). This checks for an
      // explicit location-field label ("Remote from:", "Location:", "Based in:", etc.) followed by
      // a job-type/seniority keyword — a much stronger structural signal than raw position in the
      // page, so it's trusted regardless of where in the page it falls.
      const labeledLocRe = /\b(?:remote from|location|based in|work location|must be (?:located|based) in|eligible to work in)\s*:\s*([a-z][a-z\s,.'-]{1,40}?)(?=\s+(?:full[\s-]?time|part[\s-]?time|contract|freelance|internship|senior|mid[\s-]?level|entry[\s-]?level|junior|\$|\d))/i;
      const labeledMatch = bodyText.match(labeledLocRe);
      const labeledLoc = labeledMatch && labeledMatch[1].trim();
      const labeledIsNonUS = labeledLoc && (_nonUsRe.test(labeledLoc) || _ukEuRe.test(labeledLoc));

      if (labeledIsNonUS && !currentJobs[idx]._locFlaggedByContentCheck) {
        const alreadyReflected = (currentJobs[idx].location || '').toLowerCase().includes(labeledLoc.toLowerCase());
        currentJobs[idx] = {
          ...currentJobs[idx],
          _locFlaggedByContentCheck: true,
          ...(!alreadyReflected ? { location: labeledLoc, _locCorrectedThisPass: true } : {}),
        };
        if (titleEl && !titleEl.querySelector('.badge-loc-corrected, .badge-loc-check')) {
          const badge = document.createElement('span');
          badge.className = 'dead-badge badge-loc-corrected';
          badge.title = `The posting explicitly labels its location as "${labeledLoc}". Score corrected to reflect it.`;
          badge.textContent = `📍 ${labeledLoc}`;
          titleEl.appendChild(badge);
        }
        return;
      }

      const nonUsMatch = bodyText.match(_nonUsRe);
      const ukEuMatch = bodyText.match(_ukEuRe);
      const earliest = [nonUsMatch, ukEuMatch].filter(Boolean).sort((a, b) => a.index - b.index)[0];

      if (earliest && !currentJobs[idx]._locFlaggedByContentCheck) {
        const isEarlyMatch = earliest.index < 1000;
        const alreadyReflected = (currentJobs[idx].location || '').toLowerCase().includes(earliest[0].toLowerCase());
        currentJobs[idx] = {
          ...currentJobs[idx],
          _locFlaggedByContentCheck: true,
          ...(isEarlyMatch && !alreadyReflected ? { location: `${currentJobs[idx].location || 'Remote'} (page indicates: ${earliest[0]})`, _locCorrectedThisPass: true } : {}),
        };
        if (titleEl && !titleEl.querySelector('.badge-loc-corrected, .badge-loc-check')) {
          const badge = document.createElement('span');
          badge.className = isEarlyMatch ? 'dead-badge badge-loc-corrected' : 'dead-badge badge-loc-check';
          badge.title = isEarlyMatch
            ? `The posting's own title/location summary mentions "${earliest[0]}". Score corrected to reflect it.`
            : `The posting page mentions "${earliest[0]}" later in its text. Could be the job's actual location, or could be unrelated (offices list, similar-jobs widget, etc). Worth a manual check.`;
          badge.textContent = isEarlyMatch ? `📍 ${earliest[0]}` : '⚠ check location';
          titleEl.appendChild(badge);
        }
      }
    } catch { /* proxy unreachable — silently skip */ }
  }));
  // Re-score and re-render once at the end so any location corrections above (from either the
  // Greenhouse-API path or the raw-text heuristic) actually show up in the score number/bar, not
  // just the badge. currentJobs is spread-copied on every correction above, so this flag never
  // persists into the next scan's fresh job objects — no need to clear it explicitly.
  const anyScoreCorrected = currentJobs.some(j => j._locCorrectedThisPass);
  if (anyScoreCorrected) {
    const minSal = parseInt(document.getElementById('minSal')?.value) || 100000;
    currentJobs = currentJobs.map(j => normalizeJobScore(j, minSal));
    applyView();
    // Without this, none of the above (dead-link zeroing included) survives a page reload — the
    // disk cache is only ever written right after the initial scan render, before this background
    // check has run, so a job confirmed dead here would look "fixed" for the current tab only and
    // revert to displaying alive again on next load, until a brand-new scan re-detects it.
    try {
      const _cached = LS.get(KEYS.cache);
      if (_cached?.jobs) {
        const _byUrl = new Map(currentJobs.filter(j => j.url).map(j => [j.url, j]));
        LS.set(KEYS.cache, { ..._cached, jobs: _cached.jobs.map(j => _byUrl.get(j.url) || j) });
        // Keep the scan snapshot in step with the corrected scores (dead-link zeroing, location fixes),
        // otherwise scan-to-scan diffs show scores the app itself later overrode.
        const _snap = LS.get('jf_scan_snapshot');
        if (_snap?.jobs) {
          currentJobs.forEach(j => { if (j.url && _snap.jobs[j.url]) _snap.jobs[j.url][1] = j.score; });
          LS.set('jf_scan_snapshot', _snap);
        }
      }
    } catch(e) { console.warn('Failed to persist dead-link/location corrections:', e?.message); }
  }
}

// Settings, added titles, blocked companies and the profile live only in this browser. A copy goes to the disk store
// (so the daily backup includes it), and a browser that has lost its data gets them back from that copy.
// The API key is never copied.
const _SETTINGS_SKIP = /^jf_(key|pool|seen|pulse|layoff_news|news_pause|board_empty|title_suggestions|last_title_check|link_recheck|last_scan|last_ats_scan|dead_slugs|dead_slugs_ts|bad_gh_slugs|discover_runs|scan_snapshot|scan_snapshot_prev)$|cache/;
function _browserSettings() {
  const out = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i), v = localStorage.getItem(k);
    if (k && k.startsWith('jf_') && !DISK_KEYS.has(k) && !_SETTINGS_SKIP.test(k) && v != null && v.length <= 300000) out[k] = v;
  }
  return out;
}
function syncBrowserSettings() {
  const s = _browserSettings();
  if (Object.keys(s).length < 5) return; // an emptied browser must not replace the copy
  LS.set('jf_browser_settings', s);
}
// Returns true when it put settings back (the page then reloads to use them).
function restoreBrowserSettings() {
  const saved = _diskOk ? _disk.jf_browser_settings : null;
  if (!saved || Object.keys(_browserSettings()).length >= 5) return false;
  let n = 0;
  for (const [k, v] of Object.entries(saved)) if (localStorage.getItem(k) == null && typeof v === 'string') { localStorage.setItem(k, v); n++; }
  return n > 0;
}

// Results sit for days between scans, and a posting can close in that time. When the page opens, the best results get
// a quick "is it still up?" check (at most every 4 hours); a confirmed-closed one is zeroed and drops out of the list.
const LINK_RECHECK_MS = 4 * 3600 * 1000, LINK_RECHECK_MIN_SCORE = 55, LINK_RECHECK_MAX = 80;
async function recheckTopLinks() {
  if (_scanRunning) return;
  const last = +localStorage.getItem('jf_link_recheck') || 0;
  if (Date.now() - last < LINK_RECHECK_MS) return;
  const top = currentJobs
    .filter(j => j.url && j.score >= LINK_RECHECK_MIN_SCORE && j._deadLink !== true && !/myworkdayjobs\.com/i.test(j.url))
    .sort((a, b) => b.score - a.score).slice(0, LINK_RECHECK_MAX);
  if (!top.length) return;
  localStorage.setItem('jf_link_recheck', Date.now());
  for (let i = 0; i < top.length; i += 10) {
    if (_scanRunning) return;
    await checkDeadLinks(top.slice(i, i + 10), undefined, { liveOnly: true });
  }
}

function renderJobs(jobs, minSal, filteredOut = []) {
  _ctxJobs = null; _ctx = null;
  // A job Claude scored 0 is a hard reject (wrong field, sales quota, license needed). It goes to the filtered-out list,
  // unless it is one you saved or applied to. Its verdict stays cached, so it is not scored again.
  {
    const keep = new Set([...getSet(KEYS.favs), ...getSet(KEYS.applied)]);
    const rejects = jobs.filter(j => j.score === 0 && j._haikuScored && !keep.has(j.url));
    if (rejects.length) {
      const gone = new Set(rejects);
      jobs = jobs.filter(j => !gone.has(j));
      filteredOut = [...filteredOut, ...rejects.map(j => ({ title: j.title, company: j.company, url: j.url, location: j.location, _dropReason: 'Hard reject: ' + String(j.score_flag || j.why || 'Claude scored it 0').slice(0, 140) }))];
    }
  }
  droppedJobs = filteredOut;
  // Strip any residual HTML from all fields injected raw into card template — defensive catch-all.
  // why and description are always stripped unconditionally (no detection guard) to guarantee
  // currentJobs never contains HTML even if the detection regex has a false-negative.
  const _needsStrip = s => !!s && (/<\/?[a-z]/i.test(s) || /&(?:lt|gt|amp|nbsp|mdash|ndash|quot|apos|#\d+|#x[0-9a-f]+);/i.test(s));
  jobs = jobs.map(j => {
    const _sw = j.why        ? stripHtml(j.why)                                            : j.why;
    const _sd = j.description ? stripHtml(j.description)                                   : j.description;
    const _sr = _needsStrip(j.score_reason) ? stripHtml(j.score_reason)                    : j.score_reason;
    const _sf = _needsStrip(j.score_flag)   ? stripHtml(j.score_flag)                      : j.score_flag;
    const cleanWhy    = _sw !== j.why          ? (_sw.slice(0, 280) + (_sw.length > 280 ? '…' : ''))  : j.why;
    const cleanDesc   = _sd !== j.description  ? _sd.slice(0, DESC_MAX)                                    : j.description;
    const cleanReason = _sr;
    const cleanFlag   = _sf;
    const changed = cleanWhy !== j.why || cleanDesc !== j.description || cleanReason !== j.score_reason || cleanFlag !== j.score_flag;
    return changed ? { ...j, why: cleanWhy, description: cleanDesc, score_reason: cleanReason, score_flag: cleanFlag } : j;
  });
  // Merge in any saved notes
  const allNotes = LS.get('jf_notes') || {};
  jobs = jobs.map(j => j.url && allNotes[j.url] ? { ...j, notes: allNotes[j.url] } : j);

  // Merge into persistent pool — only timestamps, not full job objects (keeps storage small)
  const dismissed = getSet(KEYS.dismissed);
  const pool = LS.get(KEYS.pool) || {};
  jobs.forEach(j => {
    if (j.url) pool[j.url] = {
      firstSeen: (pool[j.url] || {}).firstSeen || Date.now(),
      lastSeen: Date.now(),
    };
  });
  // Attach firstSeen back onto jobs so cards can show staleness badge
  jobs = jobs.map(j => j.url && pool[j.url]?.firstSeen ? { ...j, firstSeen: pool[j.url].firstSeen } : j);
  // Prune pool: keep dismissed out, drop entries older than 60 days
  const sixtyDays = 60 * 24 * 60 * 60 * 1000;
  Object.keys(pool).forEach(url => {
    if (dismissed.has(url)) delete pool[url];
    else if (Date.now() - (pool[url].lastSeen || 0) > sixtyDays) delete pool[url];
  });
  LS.set(KEYS.pool, pool);

  currentJobs = jobs;
  // Slimmed-down dropped-jobs list (title/company/url/reason only, not full description text) so
  // the "N filtered out — expand to peek" section and the progress log survive a page reload —
  // previously neither was persisted at all, only the surviving `jobs` were cached, so a hard
  // refresh (or just revisiting later) silently lost every "Dropped: .../ Score-capped: ..." line
  // even though the results themselves were still showing from cache.
  const droppedJobsSlim = filteredOut.map(j => ({ title: j.title, company: j.company, url: j.url, location: j.location, _dropReason: j._dropReason }));
  // Per-scan snapshot (url → company/score/title) kept for the current AND previous scan so
  // "what changed since last time?" (score swings, vanished boards) can be answered exactly.
  try {
    const prevSnap = LS.get('jf_scan_snapshot');
    if (prevSnap) LS.set('jf_scan_snapshot_prev', prevSnap);
    const snapJobs = {};
    jobs.forEach(j => { if (j.url) snapJobs[j.url] = [j.company, j.score, j.title, j.source, j._aiScore]; });
    LS.set('jf_scan_snapshot', { ts: Date.now(), jobs: snapJobs });
  } catch (e) { console.warn('scan snapshot failed', e); }
  LS.set(KEYS.cache, { jobs, minSal, ts: Date.now(), droppedJobsSlim });

  const favs = getSet(KEYS.favs);
  const applied = getSet(KEYS.applied);
  const savedDetails = LS.get(KEYS.savedDetails) || {};
  jobs.forEach(j => {
    if (j.url && (favs.has(j.url) || applied.has(j.url))) savedDetails[j.url] = j;
  });
  LS.set(KEYS.savedDetails, savedDetails);
  // Mark jobs as seen after 90s — long enough for user to review, short enough to keep New tab fresh on next search
  setTimeout(() => { jobs.forEach(j => j.url && markSeen(j.url)); }, 90000);
  document.getElementById('resultsToolbar').style.display = 'flex';
  renderIndustryChips();
  applyView();
}

// Module-level — shared by verifyCityOnlyLocations (live scan) and loadCache (hard refresh)

async function verifyCityOnlyLocations(jobs, apiKey, signal) {
  const cityOnly = jobs.filter(j => {
    const loc = (j.location || '').toLowerCase();
    const isVague = j.location_unverified && !/remote/i.test(loc) && !!loc && !/^(united.?states|usa?)$/i.test(loc.trim());
    const isAggregatorRemote = j.location_unverified && /remote/i.test(loc);
    return isVague || isAggregatorRemote;
  });

  if (!cityOnly.length) {
    logLine('No city-only listings to verify', 'done');
    return jobs;
  }

  logLine(`Verifying ${cityOnly.length} city-only listing${cityOnly.length > 1 ? 's' : ''}...`);
  // getHomeRe(): the user's home area (owner build: the owner's metro town list).

  const applyVerdict = (j, verdictLine) => {
    const line = (verdictLine || '').trim();
    const colonPos = line.indexOf(':');
    const verdictStr = (colonPos !== -1 ? line.slice(0, colonPos) : line).trim().toUpperCase();
    const cityStr = colonPos !== -1 ? line.slice(colonPos + 1).trim() : '';
    const verdict = verdictStr === 'HYBRID' ? 'hybrid' : verdictStr === 'ONSITE' ? 'onsite' : verdictStr === 'TIMEZONE' ? 'timezone' : 'remote';
    const isBoston = getHomeRe().test(cityStr);
    let newLocation = j.location, locNote = '';
    if (verdict === 'onsite') {
      newLocation = cityStr ? `On-site – ${cityStr}` : 'On-site';
      locNote = `⚠ on-site${cityStr ? ': ' + cityStr : ''}`;
      logLine(`${j.company}: on-site confirmed (${cityStr || 'unknown city'}), score adjusted`, 'filtered');
    } else if (verdict === 'hybrid') {
      newLocation = cityStr ? `Hybrid – ${cityStr}` : 'Hybrid';
      locNote = `${isBoston ? '✓' : '⚠'} hybrid${cityStr ? ': ' + cityStr : ''}`;
      logLine(`${j.company}: hybrid (${cityStr || 'unknown city'})${isBoston ? ' ✓ Boston' : ', score adjusted'}`, isBoston ? 'done' : 'filtered');
    } else if (verdict === 'timezone') {
      newLocation = cityStr ? `Remote (${cityStr})` : 'Remote (EST preferred)';
      locNote = `✓ remote (${cityStr || 'TZ pref'})`;
      logLine(`${j.company}: remote with timezone preference`, 'done');
    } else {
      newLocation = 'Remote';
      locNote = '✓ fully remote';
      logLine(`${j.company}: fully remote confirmed`, 'done');
    }
    return { ...j, location: newLocation, loc_verified: true, loc_note: locNote };
  };

  // Per-URL location cache — verified results reused across scans for 14 days
  const locCache = _loadAICache(_LOC_KEY);
  const nowTs = Date.now();
  const verifiedMap = new Map();

  // Apply cached verdicts immediately (no API call needed)
  // Exception: if cache says REMOTE but description now has in-office signals, invalidate and re-verify
  const needsVerify = cityOnly.filter(j => {
    if (j.url && locCache[j.url]) {
      const c = locCache[j.url];
      if (/\bremote\b/i.test(c.location || '') && j.description && inOfficeRequired(j.description)) {
        // Stale REMOTE verdict contradicted by description — drop cache and re-verify
        delete locCache[j.url];
        logLine(`${j.company}: cached "remote" contradicted by description, re-verifying`, 'filtered');
        return true;
      }
      verifiedMap.set(j.url, { ...j, location: c.location, loc_verified: true, loc_note: c.loc_note });
      return false;
    }
    return true;
  });
  const cachedCount = cityOnly.length - needsVerify.length;
  if (cachedCount) logLine(`${cachedCount} location${cachedCount !== 1 ? 's' : ''} from cache, skipping API calls`);
  if (!needsVerify.length) return jobs.map(j => verifiedMap.get(j.url) || j);

  // Jobs with fetched description text (Ashby, Lever, GH) → Haiku batch, no web_search (much cheaper)
  // Jobs without description (Workable, Teamtailor, some GH) → Sonnet+web_search as fallback
  const withDesc    = needsVerify.filter(j => (j.description || '').length > 100);
  const withoutDesc = needsVerify.filter(j => (j.description || '').length <= 100);

  const saveAndSet = (j, updated) => {
    verifiedMap.set(j.url, updated);
    if (j.url && updated.loc_verified) {
      // Store _desc_tail so loadCache can run _inOfficeRe against it on hard refresh,
      // catching jobs whose in-office requirement appears after the first 3000 chars
      const _desc_tail = (j.description || '').length > 400 ? (j.description || '').slice(-400) : undefined;
      locCache[j.url] = { location: updated.location, loc_note: updated.loc_note, _ts: nowTs, ...(_desc_tail ? { _desc_tail } : {}) };
    }
  };

  // ── Haiku batch: description text only, no web_search ────────────────────
  if (withDesc.length) {
    const BATCH = 15;
    for (let i = 0; i < withDesc.length; i += BATCH) {
      const batch = withDesc.slice(i, i + BATCH);
      try {
        const list = batch.map((j, idx) => {
          const desc = (j.description || '');
          // Send both the start and end of the description — location requirements often appear at the END
          // after a long boilerplate intro (company overview, benefits, etc.)
          const head = desc.slice(0, 800);
          const tail = desc.length > 800 ? '\n[...]\n' + desc.slice(-400) : '';
          return `${idx}. ${j.title} @ ${j.company}\nDescription: ${head}${tail}`;
        }).join('\n\n---\n');
        const res = await anthroFetch({
          model: HAIKU_DEFAULT,
          max_tokens: 600,
          messages: [{ role: 'user', content: `Determine the actual work arrangement for each job from its description. Location requirements and in-office mandates often appear NEAR THE END of job descriptions — check the full text carefully.\n\nReply with ONLY a JSON array (no other text), one entry per job in order:\n[{"v":"REMOTE"},{"v":"HYBRID:City, State"},{"v":"ONSITE:City, State"},{"v":"TIMEZONE:EST"},...]\n\nUse HYBRID or ONSITE if the description mentions any required in-office days, a specific office city, or a physical location requirement. Use TIMEZONE only if fully remote but a specific timezone is required. Use REMOTE only if no location or in-office requirement exists.\n\nJobs:\n${list}` }]
        }, signal);
        if (!res.ok) { batch.forEach(j => verifiedMap.set(j.url, j)); continue; }
        const data = await res.json();
        const text = data.content?.filter(b => b.type === 'text').map(b => b.text).join('') || '';
        const s = text.indexOf('['), e = text.lastIndexOf(']');
        if (s !== -1 && e !== -1) {
          const results = JSON.parse(text.slice(s, e + 1));
          batch.forEach((j, idx) => {
            const v = results[idx]?.v;
            saveAndSet(j, v ? applyVerdict(j, v) : j);
          });
        } else {
          batch.forEach(j => verifiedMap.set(j.url, j));
        }
      } catch { batch.forEach(j => verifiedMap.set(j.url, j)); }
    }
  }

  // ── Sonnet+web_search: only for jobs with no description text ─────────────
  if (withoutDesc.length) {
    await Promise.all(withoutDesc.map(async j => {
      try {
        const res = await anthroFetch({
          model: SONNET_MODEL,
          max_tokens: 150,
          tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
          messages: [{ role: 'user', content: `Fetch this job posting and find the actual work location. URL: ${j.url}\n\nReply with ONLY one of these (no other text):\nREMOTE\nTIMEZONE:EST\nHYBRID:City, State\nONSITE:City, State` }]
        }, signal);
        if (!res.ok) return;
        const data = await res.json();
        const rawText = data.content.filter(b => b.type === 'text').map(b => b.text).join('');
        const line = (rawText.trim().split('\n').find(l => /^(REMOTE|TIMEZONE|HYBRID|ONSITE)/i.test(l.trim())) || rawText.trim()).trim();
        saveAndSet(j, applyVerdict(j, line));
      } catch { /* keep original */ }
    }));
  }

  _saveAICache(_LOC_KEY, locCache);
  return jobs.map(j => verifiedMap.get(j.url) || j);
}

// ── Per-job AI result caches — skip re-scoring identical listings on repeat scans ──

async function analyzeResume() {
  const apiKey = getKey();
  if (!apiKey) return;
  const resumeText = getActiveResume();
  if (!resumeText) return;
  const statusEl = document.getElementById('resumeAnalysisStatus');
  if (statusEl) { statusEl.innerHTML = 'Analyzing resume…'; statusEl.style.color = 'var(--accent)'; }
  const prompt = `Extract job-matching keywords from this resume. Output ONLY valid JSON, no explanation.

STRICT RULES — read carefully:
1. Every keyword must be SHORT (1-3 words) and GENERIC enough to appear WORD-FOR-WORD in a job description at a company that has never heard of the candidate's employer
2. FORBIDDEN: any proper noun, product name, campaign name, internal tool name, or employer-specific phrase — e.g. a named campaign, an internal tool name, a product or feature brand, "BigQuery pipeline", "artist catalog management" are all FORBIDDEN because no other company would write these in a job posting
3. FORBIDDEN: 4+ word phrases — if you're tempted to write "recommendation quality scoring framework", write "recommendation quality" instead
4. REQUIRED: test each keyword by asking "would a hiring manager at Netflix or Google write this exact phrase in a job description?" — if no, split it or drop it
5. CRITICAL DISTINCTION: if the resume mentions evaluating AI/LLM outputs, reviewing model-generated content, or building evaluation frameworks for AI systems — ALL of "llm evaluation", "ai evaluation", "model evaluation", "human evaluation" MUST appear in strong. These are DIFFERENT from "machine learning" (building models). Only put "machine learning" in poor if the candidate has NO AI/LLM evaluation experience at all.
6. NEVER put "product management", "project management", or "program management" in poor — quality analysts and evaluation specialists frequently apply to PM-adjacent roles and these are target-adjacent skills, not mismatches. Put them in good if they appear in the resume, otherwise omit.
7. The "poor" list is ONLY for true role-type mismatches that signal the wrong career track entirely (e.g. software engineering, devops, sales, marketing, cloud infrastructure). If a skill is simply absent from the resume but plausible for the role, omit it — do not penalize it.
8. "ground truth" MUST appear in strong or good if the candidate has any data labeling, annotation, evaluation, or taxonomy work.
9. "recommendation systems" and "content strategy" MUST appear in good if they appear anywhere in the resume skills or bullets.
10. "gcs" should appear in good if Google Cloud Storage is mentioned in the resume.
11. Do NOT cap the lists artificially — if the resume has 14 strong keywords, use 14.

GOOD examples: "llm evaluation", "ai evaluation", "model evaluation", "human evaluation", "ground truth", "content quality", "data quality", "taxonomy", "personalization", "recommendation quality", "metadata", "sql", "bigquery", "gcs", "search quality", "content curation", "a/b testing", "data analysis", "quality framework", "evaluation framework", "product management", "project management", "recommendation systems", "content strategy", "content classification"
BAD examples: "podcast genre taxonomy" (too specific — use "taxonomy"), "smart assistant response review" (internal product — use "llm evaluation"), "holiday campaign strategy" (internal — drop entirely), "bigquery data pipeline" (too long — use "bigquery")

{
  "strong": [],  // 8-14 keywords (1-3 words each) — skills the person clearly demonstrated, generic enough to appear in any job posting
  "good": [],    // 8-14 keywords — broader adjacent skills, 1-3 words
  "poor": []     // 4-8 keywords — TRUE role-type mismatches only (e.g. "software engineering", "devops", "sales", "marketing"). Never penalize adjacent or absent-but-plausible skills.
}

Resume:
${resumeText}`;
  try {
    const res = await anthroFetch({ model: document.getElementById('modelSelect')?.value || HAIKU_DEFAULT, max_tokens: 1500, ..._samplingFor(document.getElementById('modelSelect')?.value || HAIKU_DEFAULT), messages: [{ role: 'user', content: prompt }] });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const text = _respText(data);
    const m = text.match(/\{[\s\S]*\}/);
    if (!m) throw new Error('No JSON in response');
    const kws = JSON.parse(m[0]);
    localStorage.setItem('jf_resume_keywords', JSON.stringify(kws));
    localStorage.setItem('jf_resume_hash', resumeHashFn(resumeText));
    _resumeKwsCache = kws; // refresh card-level cache immediately
    const total = (kws.strong?.length || 0) + (kws.good?.length || 0);
    if (statusEl) { statusEl.innerHTML = resumeStatusHtml(kws); statusEl.style.color = 'var(--accent2)'; }
    renderKwBar();
  } catch(e) {
    console.error('[Resume] Analysis failed:', e);
    if (statusEl) { statusEl.innerHTML = `Analysis failed: ${e.message}`; statusEl.style.color = 'var(--danger)'; }
  }
}

function resumeStatusHtml(kws) {
  const total = (kws.strong?.length || 0) + (kws.good?.length || 0);
  const strongTags = (kws.strong || []).map(t => `<span style="background:rgba(62,201,232,0.15);color:var(--accent);padding:1px 5px;border-radius:3px;margin:1px 2px;display:inline-block;">${t}</span>`).join('');
  const goodTags   = (kws.good  || []).map(t => `<span style="background:rgba(52,211,153,0.12);color:var(--accent2);padding:1px 5px;border-radius:3px;margin:1px 2px;display:inline-block;">${t}</span>`).join('');
  const poorTags   = (kws.poor  || []).map(t => `<span style="background:rgba(248,113,113,0.12);color:var(--danger);padding:1px 5px;border-radius:3px;margin:1px 2px;display:inline-block;">${t}</span>`).join('');
  return `✓ Resume analyzed, ${total} keywords active &nbsp;<button onclick="document.getElementById('resumeKwPanel').style.display=document.getElementById('resumeKwPanel').style.display==='none'?'block':'none'" style="background:none;border:none;color:var(--accent);cursor:pointer;font-family:'Source Sans 3',sans-serif;font-size:10px;padding:0;text-decoration:underline;">view →</button>
<div id="resumeKwPanel" style="display:none;margin-top:8px;line-height:2;">
  <div style="margin-bottom:4px;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted);">Strong match</div>
  <div style="margin-bottom:8px;">${strongTags || '<em style="color:var(--muted)">none</em>'}</div>
  <div style="margin-bottom:4px;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted);">Good match</div>
  <div style="margin-bottom:8px;">${goodTags || '<em style="color:var(--muted)">none</em>'}</div>
  <div style="margin-bottom:4px;font-size:9px;letter-spacing:0.1em;text-transform:uppercase;color:var(--muted);">Poor fit (penalized)</div>
  <div>${poorTags || '<em style="color:var(--muted)">none</em>'}</div>
</div>`;
}

function renderKwBar() {
  const bar = document.getElementById('resumeKwBar');
  if (!bar) return;
  let kws = null;
  try { const s = localStorage.getItem('jf_resume_keywords'); if (s) kws = JSON.parse(s); } catch {}
  if (!kws || (!(kws.strong || []).length && !(kws.good || []).length)) { bar.style.display = 'none'; return; }
  const pill = (t, bg, col) => `<span style="background:${bg};color:${col};padding:1px 6px;border-radius:3px;margin:1px 3px;display:inline-block;">${t}</span>`;
  const strong = (kws.strong || []).map(t => pill(t, 'rgba(62,201,232,0.15)', 'var(--accent)')).join('');
  const good   = (kws.good   || []).map(t => pill(t, 'rgba(52,211,153,0.12)', 'var(--accent2)')).join('');
  const poor   = (kws.poor   || []).map(t => pill(t, 'rgba(248,113,113,0.12)', 'var(--danger)')).join('');
  const sep1   = (strong && good)  ? `<span style="margin:0 4px;color:var(--border);">·</span>` : '';
  const sep2   = ((strong || good) && poor) ? `<span style="margin:0 6px;color:var(--border);">—</span>` : '';
  bar.innerHTML = `<span style="text-transform:uppercase;letter-spacing:0.08em;color:var(--muted);margin-right:6px;font-size:9px;">resume keywords</span>${strong}${sep1}${good}${sep2}${poor ? `<span style="font-size:9px;color:var(--muted);margin-right:3px;">penalises:</span>${poor}` : ''}`;
  bar.style.display = 'block';
}

function checkResumeAnalysis() {
  const resumeText = getActiveResume();
  if (!resumeText) return;
  const storedHash = localStorage.getItem('jf_resume_hash');
  const storedKws  = localStorage.getItem('jf_resume_keywords');
  const statusEl   = document.getElementById('resumeAnalysisStatus');
  const currentHash = resumeHashFn(resumeText);
  if (!storedKws || storedHash !== currentHash) {
    if (getKey()) {
      analyzeResume();
    } else if (statusEl) {
      statusEl.innerHTML = 'Add API key to enable resume-guided scoring';
      statusEl.style.color = 'var(--muted)';
    }
  } else {
    try {
      const kws = JSON.parse(storedKws);
      if (statusEl) { statusEl.innerHTML = resumeStatusHtml(kws); statusEl.style.color = 'var(--accent2)'; }
      renderKwBar();
    } catch {}
  }
}


function getIndustryPriorities() {
  const _kwMap = new Map();
  for (const s of INDUSTRY_SUGGESTIONS) {
    if (s.keywords && !_kwMap.has(s.label)) _kwMap.set(s.label, s.keywords);
  }
  // Defaults override suggestions — they're the curated, intentional set
  for (const d of INDUSTRY_PRIORITY_DEFAULTS) {
    if (d.keywords) _kwMap.set(d.label, d.keywords);
  }
  const s = localStorage.getItem('jf_industry_priorities');
  if (s) {
    try {
      const list = JSON.parse(s);
      let changed = false;
      const patched = list.map(item => {
        if (!item.keywords && _kwMap.has(item.label)) { changed = true; return { ...item, keywords: _kwMap.get(item.label) }; }
        return item;
      });
      if (changed) localStorage.setItem('jf_industry_priorities', JSON.stringify(patched));
      return patched;
    } catch {}
  }
  return INDUSTRY_PRIORITY_DEFAULTS.map(x => ({ ...x }));
}
function saveIndustryPriorities(list) {
  localStorage.setItem('jf_industry_priorities', JSON.stringify(list));
  if (typeof currentJobs !== 'undefined' && currentJobs && currentJobs.length) {
    const minSal = parseInt(document.getElementById('minSal')?.value) || 140000;
    currentJobs = currentJobs.map(j => normalizeJobScore(j, minSal));
    applyView();
  }
}
function loadIndustryPriorities() { renderIndustryList(); }

let _indDragSrc = -1;
function _indDragStart(e, i) {
  _indDragSrc = i;
  e.dataTransfer.effectAllowed = 'move';
  setTimeout(() => e.currentTarget.style.opacity = '0.4', 0);
}
function _indDragOver(e, i) {
  e.preventDefault();
  e.dataTransfer.dropEffect = 'move';
  document.querySelectorAll('.ind-row').forEach((r, j) => {
    r.style.background = j === i && j !== _indDragSrc ? 'var(--tag-bg)' : '';
    r.style.borderTop = j === i && j !== _indDragSrc ? '2px solid var(--accent)' : '';
  });
}
function _indDragEnd() {
  _indDragSrc = -1;
  document.querySelectorAll('.ind-row').forEach(r => { r.style.opacity = ''; r.style.background = ''; r.style.borderTop = ''; });
}
function _indDrop(e, i) {
  e.preventDefault();
  if (_indDragSrc === -1 || _indDragSrc === i) return;
  const list = getIndustryPriorities();
  const [moved] = list.splice(_indDragSrc, 1);
  list.splice(i, 0, moved);
  saveIndustryPriorities(list);
  renderIndustryList();
}

function renderIndustryList() {
  const el = document.getElementById('industryPriorityList');
  if (!el) return;
  const list = getIndustryPriorities();
  const BUILT_IN = new Set(INDUSTRY_PRIORITY_DEFAULTS.map(x => x.label));
  el.innerHTML = list.map((item, i) => {
    const score = industryScoreByRank(i);
    const sc = score >= 17 ? 'var(--accent2)' : score >= 13 ? 'var(--accent)' : 'var(--muted)';
    const isCustom = !BUILT_IN.has(item.label);
    return `<div class="ind-row" draggable="true"
      ondragstart="_indDragStart(event,${i})" ondragover="_indDragOver(event,${i})"
      ondrop="_indDrop(event,${i})" ondragend="_indDragEnd()"
      style="cursor:grab;">
      <span style="color:var(--muted);font-size:13px;padding:0 4px;cursor:grab;user-select:none;">⠿</span>
      <span style="font-family:'Source Sans 3',sans-serif;font-size:10px;color:var(--muted);min-width:18px;text-align:right;">${i+1}</span>
      <span style="flex:1;font-size:13px;color:var(--text);">${item.label}${item.keywords ? `<span style="font-family:'Source Sans 3',sans-serif;font-size:9px;color:var(--muted);margin-left:7px;">${item.keywords}</span>` : ''}${isCustom ? `<span style="font-family:'Source Sans 3',sans-serif;font-size:9px;color:var(--accent);background:var(--tag-bg);padding:1px 6px;border-radius:8px;margin-left:6px;">custom</span>` : ''}</span>
      <span style="font-family:'Source Sans 3',sans-serif;font-size:11px;color:${sc};min-width:34px;text-align:right;">${score}pt</span>
      <button onclick="removeIndustry(${i})" title="Remove" style="background:none;border:none;cursor:pointer;color:var(--muted);font-size:14px;padding:2px 5px;transition:color 0.15s;" onmouseover="this.style.color='var(--danger)'" onmouseout="this.style.color='var(--muted)'">x</button>
    </div>`;
  }).join('');
}
function removeIndustry(idx) {
  const list = getIndustryPriorities();
  list.splice(idx, 1);
  saveIndustryPriorities(list);
  renderIndustryList();
}

let _indSuggestIdx = -1;

function showIndustrySuggestions(val) {
  const box = document.getElementById('indSuggestBox');
  const input = document.getElementById('newIndLabel');
  if (!box || !input) return;
  const q = val.trim().toLowerCase();
  if (!q) { box.style.display = 'none'; return; }

  const current = new Set(getIndustryPriorities().map(x => x.label.toLowerCase()));
  const matches = INDUSTRY_SUGGESTIONS.filter(s =>
    !current.has(s.label.toLowerCase()) &&
    (s.label.toLowerCase().includes(q) || (s.keywords || '').toLowerCase().includes(q))
  ).slice(0, 8);

  if (!matches.length) { box.style.display = 'none'; return; }

  _indSuggestIdx = -1;
  box.innerHTML = matches.map((s, i) =>
    `<div class="ind-suggest-item" data-idx="${i}" data-label="${s.label}" data-kw="${s.keywords || ''}"
      onmousedown="selectIndustrySuggestion('${s.label.replace(/'/g,"\\'")}','${(s.keywords||'').replace(/'/g,"\\'")}')">
      <span style="color:var(--text)">${s.label}</span>
      ${s.keywords ? `<span class="ind-suggest-kw">${s.keywords}</span>` : ''}
    </div>`
  ).join('');

  // Position fixed relative to viewport so parent overflow:hidden doesn't clip it
  const rect = input.getBoundingClientRect();
  box.style.position = 'fixed';
  box.style.top = (rect.bottom + 4) + 'px';
  box.style.left = rect.left + 'px';
  box.style.width = rect.width + 'px';
  box.style.display = 'block';
}

function hideIndustrySuggestions() {
  const box = document.getElementById('indSuggestBox');
  if (box) box.style.display = 'none';
  _indSuggestIdx = -1;
}

function selectIndustrySuggestion(label, keywords) {
  const lEl = document.getElementById('newIndLabel');
  const kEl = document.getElementById('newIndKeywords');
  if (lEl) lEl.value = label;
  if (kEl && keywords && !kEl.value) kEl.value = keywords;
  hideIndustrySuggestions();
  addIndustry();
}

function handleIndKey(e) {
  const box = document.getElementById('indSuggestBox');
  if (!box || box.style.display === 'none') {
    if (e.key === 'Enter') addIndustry();
    return;
  }
  const items = box.querySelectorAll('.ind-suggest-item');
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    _indSuggestIdx = Math.min(_indSuggestIdx + 1, items.length - 1);
  } else if (e.key === 'ArrowUp') {
    e.preventDefault();
    _indSuggestIdx = Math.max(_indSuggestIdx - 1, -1);
  } else if (e.key === 'Enter') {
    e.preventDefault();
    if (_indSuggestIdx >= 0 && items[_indSuggestIdx]) {
      const el = items[_indSuggestIdx];
      selectIndustrySuggestion(el.dataset.label, el.dataset.kw);
    } else {
      addIndustry();
    }
    return;
  } else if (e.key === 'Escape') {
    hideIndustrySuggestions(); return;
  }
  items.forEach((el, i) => el.classList.toggle('active', i === _indSuggestIdx));
}

function addIndustry() {
  const lEl = document.getElementById('newIndLabel');
  const kEl = document.getElementById('newIndKeywords');
  const label = (lEl?.value || '').trim();
  if (!label) { lEl?.focus(); return; }
  const list = getIndustryPriorities();
  if (list.some(x => x.label.toLowerCase() === label.toLowerCase())) {
    if (lEl) { lEl.style.borderColor = 'var(--danger)'; setTimeout(() => { lEl.style.borderColor = ''; }, 1500); }
    return;
  }
  const keywords = (kEl?.value || '').trim();
  list.push({ label, ...(keywords ? { keywords } : {}) });
  saveIndustryPriorities(list);
  renderIndustryList();
  if (lEl) lEl.value = '';
  if (kEl) kEl.value = '';
}
function refreshIndustryKeywords() {
  const kwMap = new Map();
  for (const s of INDUSTRY_SUGGESTIONS) {
    if (s.keywords && !kwMap.has(s.label)) kwMap.set(s.label, s.keywords);
  }
  for (const d of INDUSTRY_PRIORITY_DEFAULTS) {
    if (d.keywords) kwMap.set(d.label, d.keywords);
  }
  const list = getIndustryPriorities().map(item => ({
    ...item,
    ...(kwMap.has(item.label) ? { keywords: kwMap.get(item.label) } : {}),
  }));
  saveIndustryPriorities(list);
  renderIndustryList();
}
function resetIndustryPriorities() {
  localStorage.removeItem('jf_industry_priorities');
  renderIndustryList();
  if (typeof currentJobs !== 'undefined' && currentJobs && currentJobs.length) {
    const minSal = parseInt(document.getElementById('minSal')?.value) || 140000;
    currentJobs = currentJobs.map(j => normalizeJobScore(j, minSal));
    applyView();
  }
}

// Returns {score:0-20, label:string, tier:'tier1'|'tier2'|'tier3'}
function scoreIndustry(co, aiIndustry) {
  const priorities = getIndustryPriorities();
  // AI search results sometimes return industry as a list (["Fintech","Gaming"]) — `(x || '').toLowerCase()` then threw
  // "toLowerCase is not a function" and aborted the whole scan.
  const _str = v => Array.isArray(v) ? v.filter(x => typeof x === 'string').join(' ') : (typeof v === 'string' ? v : (v == null ? '' : String(v)));
  const coLower = _str(co).toLowerCase();
  const aiLower = _str(aiIndustry).toLowerCase();

  for (let i = 0; i < priorities.length; i++) {
    const { label, keywords } = priorities[i];
    let matched = false;

    // Built-in regex
    const builtInFn = _industryRegexMap[label];
    if (builtInFn && builtInFn(co)) matched = true;

    // Custom keyword match against company name or AI-returned industry string
    if (!matched && keywords) {
      const kws = keywords.split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
      matched = kws.some(k => coLower.includes(k) || aiLower.includes(k));
    }

    // Fuzzy: label appears inside AI-returned industry string
    if (!matched && aiLower && aiLower.includes(label.toLowerCase())) matched = true;

    if (matched) {
      const score = industryScoreByRank(i);
      const tier = _tier1Cos.test(co) ? 'tier1' : score >= 14 ? 'tier2' : 'tier3';
      return { score, label, tier };
    }
  }

  // Tier 1 fallback — salary tier matters even if user has not prioritized big tech
  if (_tier1Cos.test(co)) return { score: 12, label: 'Tech', tier: 'tier1' };

  return { score: 8, label: 'Tech', tier: 'tier3' };
}

// Shared title-classification checks used by both normalizeJobScore (the authoritative scorer)
// and the ATS pre-sort scorer (a lighter heuristic whose output is immediately overwritten by a
// normalizeJobScore pass right after — see atsFetch). Previously each kept its own copy of these
// same regex literals, which already caused two real scoring bugs (VRChat, Twilio) where a fix
// applied to one copy silently never reached the other. Only the pattern itself is shared here,
// not the full scoring branches — those two scorers are intentionally different in scope/detail,
// so merging everything would be a much bigger, riskier change than the actual recurring risk
// (this one pattern drifting) calls for.
function _isBareEngineerTitle(t) {
  return !_isUserTitle(t) && /\b(sr\.?|senior|staff|principal|lead|associate|jr\.?|junior|i{1,3}|1|2|3)?\s*(software|backend|frontend|front[- ]?end|full[- ]?stack|platform|infrastructure|devops|site[- ]?reliability|sre|mobile|ios|android|cloud|security|network|systems?)?\s*(engineer|engineering|developer)\b/i.test(t)
    && !/content|quality|curation|editorial|annotation|integrity|taxonomy|metadata|governance|moderat|labeling|trust.and.safety/.test(t);
}
// Stored description cap. Was 5000, which cut off the requirements and compensation sections of ~35% of
// postings (long company intros come first), so salary and Python/R requirements were never seen.
const DESC_MAX = 9000;
// Bump when the AI scorer's input or prompt changes materially: cached verdicts from an older version are
// ignored, so those jobs are re-read. (v2: scorer now sees the requirements section, not just the first 1500 chars.)
// A job is dropped when its best posted salary is under this share of the minimum salary setting (e.g. 0.90 of $100k = $90k):
// a posted top slightly under the minimum is still workable, since offers can be negotiated up.
const SALARY_FLOOR_FRACTION = 0.90;
// AI web-search prompts for general mode — targeted at the user's own profile titles.
function _genericSearchRules({ minSalFmt, _etInstr, _geoExclude, _employer }) {
  const home = getHomeLabel();
  const tz = { eastern: 'Eastern', central: 'Central', mountain: 'Mountain', pacific: 'Pacific' }[getHomeTz()];
  const ex = getExclusions();
  const no = [];
  if (ex.has('intern')) no.push('internships/co-ops');
  if (ex.has('exec')) no.push('Director/VP/executive roles');
  if (ex.has('engineering')) no.push('software/ML/data engineering roles');
  if (ex.has('design')) no.push('design roles');
  if (ex.has('sales')) no.push('quota-carrying sales roles');
  if (ex.has('gov')) no.push('defense/government contractor roles or roles requiring security clearance');
  if (ex.has('gambling')) no.push('gambling/sports betting companies');
  if (ex.has('crypto')) no.push('crypto/web3 companies');
  const sharedFilters = `EXCLUDE: ${no.length ? no.join('; ') + '; ' : ''}hybrid or on-site ${home ? 'outside the ' + home + ' area' : 'roles'}${tz ? '; roles that require a time zone other than ' + tz : ''}; confirmed salary max below ${minSalFmt}; ${_etInstr}${_geoExclude}jobtogether.net;${_employer ? ' ' + _employer + ' (candidate currently employed there);' : ''} LOCATION ACCURACY: verify each job is US-based (or matches the candidate's region) — if you cannot confirm the location, exclude it.`;
  const schema = `Return ONLY a raw JSON array (no markdown). Each item: {"title","company","location","type":"Full-time"|"Contract"|"Part-time","status":"open"|"recent"|"old","status_detail","salary_min":n|null,"salary_max":n|null,"salary_note":"listed in posting"|"Glassdoor estimate"|"Levels.fyi"|"estimated","why":"2 sentences referencing candidate's background and experience","score_reason":"1 sentence on biggest strength","score_flag":"1 sentence on biggest concern or null","company_tier":"tier1"|"tier2"|"tier3","source","industry","tags":[],"url":"direct URL from search or ''","url_verified":bool,"score":0-100,"score_role":0-25,"score_skills":0-20,"score_industry":0-20,"score_seniority":0-20,"score_location":0-20,"score_salary":0-10}
Scoring: role(25=matches one of the candidate's PERFECT titles, 18=STRONG title, 12=ADJACENT, 0=unrelated); skills(20=all key skills match); industry(20=one of the candidate's target industries, lower otherwise); seniority(20=matches candidate's level, 14=one step off, 2=far off); salary(10=listed+meets min, 6=estimated OK, 3=unlisted, 0=listed below min); location(20=fully remote or in the candidate's home area, 0=elsewhere). Sort by score desc.`;
  return { sharedFilters, schema };
}
function _genericSearches({ SYS, skillsSummary, baseCtx, dateHint }) {
  const pt = getProfileTitles();
  const titles = [...pt.perfect, ...pt.strong, ...pt.adjacent].filter((t, i, a) => a.indexOf(t) === i);
  if (!titles.length) titles.push(...(getRoleSearchMeta().atsTerms.match(/"([^"]+)"/g) || []).map(t => t.replace(/"/g, '')));
  const groups = [];
  for (let i = 0; i < Math.min(titles.length, 12); i += 4) groups.push(titles.slice(i, i + 4).map(t => '"' + t + '"'));
  const remote = getHomeLabel() ? '(remote OR "' + getHomeLabel().split(',')[0] + '")' : 'remote';
  const sweep = terms => {
    const q = boards => boards + ' ' + terms.join(' OR ') + ' ' + remote;
    return { sys: SYS, msg: `${skillsSummary}\n\n${baseCtx}\n\nRun EXACTLY these 3 searches, one per search slot, using the query text as written (do not lengthen or combine them). These search whole public ATS job-board indexes, so results can come from ANY company:\n1. ${q('site:boards.greenhouse.io')}\n2. ${q('site:jobs.ashbyhq.com')}\n3. ${q('site:jobs.lever.co')}\nFor each result: include the company name and role. Return up to 30 — include the best URL available (direct posting link preferred; careers homepage is fine, set url_verified:false). Prioritize companies we might not have thought of.` };
  };
  const open = { sys: SYS, msg: `${skillsSummary}\n\n${baseCtx}\n\n${dateHint} Run 3 broad web searches with NO site: restriction — just the candidate's best-fit job titles (from the profile above) plus ${remote}. Surface roles at any company, including ones on their own careers sites. Return up to 30 — direct posting URL preferred; careers homepage is fine, set url_verified:false.` };
  return [...groups.map(sweep), open];
}
// AI scoring prompt for general mode — built from the user's own profile, location and exclusions.
function _genericScoringPrompt({ profile, minSal, sym, code, floorK, n, list }) {
  const ex = getExclusions();
  const hard = [];
  if (ex.has('people-mgmt')) hard.push('Role requires managing direct reports (people manager) — the candidate wants individual-contributor roles');
  if (ex.has('exec')) hard.push('Director / VP / executive titles');
  if (ex.has('engineering')) hard.push('Software / ML / data engineering role requiring production code');
  if (ex.has('coding')) hard.push('Role REQUIRES hands-on programming (Python, R, etc.) — score 0–35 and say so in concern; listed as nice-to-have is fine');
  if (ex.has('design')) hard.push('Design roles (UX, product, visual design)');
  if (ex.has('sales')) hard.push('Sales role (quota-carrying, AE, SDR, BDR)');
  if (ex.has('pm')) hard.push('Product management roles that require prior product-management experience');
  const home = getHomeLabel();
  const tz = getHomeTz();
  const tzName = { eastern: 'Eastern', central: 'Central', mountain: 'Mountain', pacific: 'Pacific' }[tz];
  const locLine = (home ? home + ' area (hybrid / on-site there is fine)' : 'no fixed city') + ', or fully remote' + (tzName ? ' in the ' + tzName + ' time zone' : ' in the US');
  return `Candidate profile: ${profile || '(no profile yet — judge from the job titles alone)'}
Salary: the candidate wants about ${sym}${minSal / 1000}k/yr (${code}). A posted range whose TOP is ${sym}${floorK}k or more is acceptable — only mention salary as a concern when the posted maximum is below ${sym}${floorK}k.
Candidate location: ${locLine}
${hard.length ? '\nCRITICAL CONSTRAINTS — score 0–20 for any of these:\n• ' + hard.join('\n• ') + '\n' : ''}
SCORING GUIDE — use these anchors, judging against the PERFECT / STRONG / ADJACENT titles and skills in the profile:
• 85–100: Title matches a PERFECT title AND the description confirms the candidate's skills
• 70–84: STRONG or ADJACENT title with clear skills overlap in the description
• 55–69: Relevant background applies but title, level or domain is a stretch
• 30–54: Weak overlap — the candidate could do parts of it but it's not a natural fit
• 0–29: Constraint violation or unrelated role

Write "why" and "concern" to the candidate as "you" / "your" (never "he", "she", "they" or "the candidate").

Score these ${n} job listings 0–100 for fit. Also write a 1-sentence "why" — a positive-framed sentence on the candidate's biggest strength/overlap for this specific role, even if the overall score is low.

IMPORTANT — concern: set to a short 1-sentence string if there's a real mismatch or gap worth flagging (missing required skill, seniority stretch, poor domain fit) — otherwise null. Keep "why" positive and put any mismatch here instead. Descriptions are shortened excerpts (cuts are marked […]): never flag a description as missing, truncated or short, and never lower a score for that.

IMPORTANT — loc_flag: set to a short warning string if the description requires something the candidate's location rules out — on-site or hybrid outside ${home || 'their area'}, relocation${tzName ? ', working hours in a time zone other than ' + tzName : ''}, or a non-US region only — otherwise null. Do NOT flag remote-US or unspecified US time zones${home ? ', or hybrid/in-office in the ' + home + ' area' : ''}.

Jobs:
${list}

Return ONLY a JSON array with EXACTLY one object per job, in order, each: {"i":<the n from the [JOB n] marker>,"t":"<the first 4 words of that job's title, copied exactly>","score":N,"why":"...","concern":null|"short concern sentence","loc_flag":null|"short location warning"}
Be specific — reference actual requirements from the description and the candidate's background in both "why" and "concern".`;
}
const SCORING_CAP = 2500; // max jobs sent to the AI scorer per scan
const HAIKU_VER = 6 + (TUNED ? 0 : 1000); // v6: salary guidance (top of range >= floor is fine); v5: scorer told AI-assisted scripting/SQL is not a gap, Principal/Staff fine outside PM/eng // v3: scoring moved to Haiku 5.5 — verdicts from another model are re-made once so scores are comparable
// Job scoring model. Haiku 5.5 is ~10x cheaper than 4.5 ($0.10/$0.50 vs $1/$5 per MTok). If the API rejects it for any reason
// (400/404) the scan falls back to 4.5 and says so, rather than failing every batch.
const SCORING_MODEL = HAIKU_DEFAULT;
const SCORING_MODEL_FALLBACK = HAIKU_PREV;
let _scoringModelInUse = SCORING_MODEL;
// The 5-series models reject a temperature setting (400); older models accept it.
const _samplingFor = model => /^claude-(haiku|sonnet|opus)-5/.test(model || '') ? {} : { temperature: 0.2 };
const AI_CEILING_BUFFER = 8; // points a job's score may exceed the AI scorer's own holistic score
const _EXCERPT_FLAG_RE = /no (?:detailed )?(?:job )?description|description (?:is|was) (?:missing|not provided|truncated)|(?:posting|description) is truncated|truncated (?:posting|description)/i; // verdicts that blamed our own excerpt; re-read once
// Web-search finds copied onto a third-party listing site (Indeed, showbizjobs, a job-board clone) are hidden
// unless they came with a real description: their pay, place and open/closed status can't be trusted, and
// the app can't read those pages. A find on the company's own site or hosted job board stays, because its
// link is the employer's own. "Own site" = the address contains a word from the company's name
// (jobs.netflix.com, paramountcareers.com), which holds for any company without a list of sites.
const _onCompanySite = j => {
  let host = '';
  try { host = new URL(j.url).hostname.toLowerCase().replace(/[^a-z0-9.]/g, ''); } catch { return false; }
  const words = String(j.company || '').toLowerCase().replace(/\([^)]*\)/g, ' ').split(/[^a-z0-9]+/).filter(w => w.length >= 4 && !/^(inc|llc|ltd|corp|group|company|the|and|labs|studios?|media|games?|digital)$/.test(w));
  return words.some(w => host.includes(w));
};
const _isUnconfirmedWebFind = j => !_isDirectJob(j) && !KNOWN_ATS_RE.test(j.url || '') && !_onCompanySite(j) && (j.description || '').length < 200;
const _SAYS_EXPIRED_RE = /(?:appears?|listing|posting|position|job)(?: (?:is|was|has been|to be))? (?:expired|closed|filled)|no longer (?:accepting|available|open)|posted (?:roughly |about |over )?(?:[3-9]\d\d|\d{4,}) days/i;
const NO_LIST_DESC_RE = /Workday|Personio|SuccessFactors|Eightfold|iCIMS/; // sources whose job list has no description text
// What the AI scorer reads per job: the opening, then the part of the posting that starts at the
// requirements/qualifications heading (skipping boilerplate), plus any salary range. Was just the first 1500 chars.
function _descExcerpt(d) {
  d = String(d || '');
  if (d.length <= 2400) return d;
  const rel = d.slice(500).search(/\b(requirements?|qualifications?|what you['’]?ll (?:bring|need)|what we['’]re looking for|who you are|about you|you have|minimum qualifications|basic qualifications|skills (?:and|&) experience)\b/i);
  let out = d.slice(0, 700);
  const start = rel >= 0 ? 500 + rel : 700;
  out += ' […] ' + d.slice(Math.max(700, start), Math.max(700, start) + 1600);
  const sal = d.match(/.{0,60}\$\s?\d[\d,.]*\s?[kK]?\s*(?:-|–|—|to)\s*\$?\s?\d[\d,.]*\s?[kK]?.{0,60}/);
  if (sal && !out.includes(sal[0])) out += ' […] ' + sal[0];
  return out;
}

// Global keyword baseline, merged into the per-browser resume keywords at scoring time. These match
// the job title + description (unlike industry keywords, which only match the company name), so
// topic/skill terms belong here. 'strong' = specific to the candidate's core work; 'good' = broader.
const _BASE_KWS = {
  strong: ['ground truth', 'golden set', 'llm-as-judge', 'llm as a judge', 'model evaluation', 'prompt evaluation', 'human data', 'labeling operations', 'ddex'],
  good: ['entity resolution', 'knowledge graph', 'content understanding', 'metadata operations', 'royalt', 'label services', 'audio recognition']
};
let _baseKwsMerged = null, _baseKwsSrc, _extraKwsCache = null;
// User-editable global keywords (Settings > Global keywords); defaults to _BASE_KWS.
function getExtraKws() {
  if (_extraKwsCache) return _extraKwsCache;
  let saved = null;
  try { saved = JSON.parse(localStorage.getItem('jf_extra_keywords') || 'null'); } catch {}
  _extraKwsCache = (saved && Array.isArray(saved.strong) && Array.isArray(saved.good)) ? saved : { strong: [..._BASE_KWS.strong], good: [..._BASE_KWS.good] };
  return _extraKwsCache;
}
function _withBaseKws(k) {
  if (_baseKwsMerged && _baseKwsSrc === k) return _baseKwsMerged;
  _baseKwsSrc = k;
  const x = getExtraKws();
  const u = (a, b) => [...new Set([...(a || []), ...b])];
  _baseKwsMerged = { ...(k || {}), strong: u(k && k.strong, x.strong), good: u(k && k.good, x.good), poor: (k && k.poor) || [] };
  return _baseKwsMerged;
}
function renderExtraKeywords() {
  const x = getExtraKws();
  const s = document.getElementById('extraKwStrong'), g = document.getElementById('extraKwGood');
  if (s) s.value = x.strong.join(', ');
  if (g) g.value = x.good.join(', ');
}
function _rescoreAll() {
  if (typeof currentJobs !== 'undefined' && currentJobs && currentJobs.length) {
    const minSal = parseInt(document.getElementById('minSal')?.value) || 140000;
    currentJobs = currentJobs.map(j => normalizeJobScore(j, minSal));
    applyView();
  }
}
function saveExtraKeywords() {
  const parse = id => (document.getElementById(id)?.value || '').split(',').map(k => k.trim().toLowerCase()).filter(Boolean);
  _extraKwsCache = { strong: parse('extraKwStrong'), good: parse('extraKwGood') };
  try { localStorage.setItem('jf_extra_keywords', JSON.stringify(_extraKwsCache)); } catch {}
  _baseKwsMerged = null;
  _rescoreAll();
}
function resetExtraKeywords() {
  try { localStorage.removeItem('jf_extra_keywords'); } catch {}
  _extraKwsCache = null; _baseKwsMerged = null;
  renderExtraKeywords();
  _rescoreAll();
}
window.saveExtraKeywords = saveExtraKeywords;
window.resetExtraKeywords = resetExtraKeywords;

function _isPmOrTpmTitle(t) {
  return /\bproduct\s+manager\b|\btechnical\s+program\s+manager\b|\btpm\b/i.test(t);
}

// Re-score a single job using current weights — called on cache load so scoring changes take effect immediately
// Postings that REQUIRE hands-on Python/R (or similar) coding. The candidate works in SQL/BigQuery/
// Tableau and experiment design, not statistical programming, so these are roles they can't do no
// matter how good the domain fit is (found via Wikimedia "Senior Data Scientist, Safety & Security":
// scored 88 with "domain-perfect fit" while the posting required "Fluency in R or Python ... for
// statistical modeling"). Sentences mentioning preferred/nice-to-have/familiarity are ignored, and
// basic/some proficiency is a mild ('some') signal instead of a hard one. SQL alone never triggers.
// Regex source made case-insensitive by hand: older browsers can't read the (?-i:...) modifier, and one unreadable regex
// stops the whole app from loading. Escapes, character classes and group openers are left alone.
const _ci = src => {
  let out = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (c === '\\') { out += c + (src[++i] ?? ''); }
    else if (c === '[') { let j = i + 1; while (j < src.length && src[j] !== ']') { if (src[j] === '\\') j++; j++; } out += src.slice(i, j + 1); i = j; }
    else if (c === '(' && src[i + 1] === '?') { const g = src.slice(i).match(/^\(\?(?:[:=!]|<[=!])/)[0]; out += g; i += g.length - 1; }
    else if (/[a-z]/i.test(c)) out += '[' + c.toLowerCase() + c.toUpperCase() + ']';
    else out += c;
  }
  return out;
};
const _CODE_LANG = '(?:' + _ci(String.raw`\b(?:python|pyspark|pandas|numpy|scikit-?learn|tensorflow|pytorch|scala|java|c\+\+|golang|rust|julia)\b`) + '|' + String.raw`\bR\b` + '(?=' + _ci(String.raw`\s*(?:,|/|or\b|and\b|programming|\)|for\b|studio)`) + '))';
const _CODE_STRONG = _ci(String.raw`(?:fluen\w+|proficien\w+|strong|advanced|expert\w*|deep|extensive|solid|hands[- ]on|demonstrated|significant)`);
const _CODE_STRONG_RE = new RegExp(`${_CODE_STRONG}[^.;]{0,80}${_CODE_LANG}|${_CODE_LANG}[^.;]{0,60}${_CODE_STRONG}`);
const _CODE_EXP_RE = new RegExp(_ci(String.raw`(?:experience|skills?|ability|proficiency|knowledge|programming|coding|scripting)`) + '[^.;]{0,60}' + _ci(String.raw`\b(?:in|with|using|of)\b`) + '[^.;]{0,30}' + _CODE_LANG);
const _CODE_SOFT_RE = /prefer\w*|nice[- ]to[- ]have|bonus|\ba plus\b|\bplus\b:|is a plus|are a plus|desirable|good to have|familiar\w*|exposure|not required|optional|would be great|ideally/i;
const _CODE_WEAK_RE = /\b(?:basic|some|light|working knowledge|beginner)\b/i;
// PM/TPM postings that explicitly require N+ years of product-management experience. The candidate has
// none (see the seniority note in normalizeJobScore), so these can't present as good matches however well
// the domain fits (Suno "Product Manager, ML Research" scored 95 while requiring "6+ years of product
// management experience"). Preferred/nice-to-have sentences are ignored.
const _PM_TERM = '(?:' + _ci(String.raw`\bproduct (?:management|manager)\b`) + '|' + String.raw`\bPM\b` + ')';
const _PM_N_YEARS = _ci(String.raw`\b\d{1,2}\s*\+?\s*(?:or more\s+)?years?\b`);
const _PM_YEARS_RE = new RegExp(_PM_N_YEARS + '[^.;]{0,45}' + _PM_TERM + '|' + _PM_TERM + '[^.;]{0,30}' + _ci(String.raw`\b\d{1,2}\s*\+?\s*years?\b`));
function pmExperienceRequired(desc) {
  if (!desc || desc.length < 300) return false;
  for (const sent of desc.replace(/\s+/g, ' ').split(/(?<=[.;!?])\s+|\s•\s|\s-\s(?=[A-Z])/)) {
    if (_CODE_SOFT_RE.test(sent)) continue;
    if (_PM_YEARS_RE.test(sent)) return true;
  }
  return false;
}
// "Talent community" / general-application placeholders that are listed like jobs but aren't openings (Welo "AI Trainers
// Network" scored 80; its text says "This is not an active job opening"). Narrow on purpose: phrases like "build pipeline"
// or "future opportunities" appear in real postings.
const _TALENT_POOL_TITLE_RE = /\b(talent (pool|community|network)|general application|join (our|the) (talent|network|community)|expression of interest|open application|evergreen)\b/i;
const _TALENT_POOL_DESC_RE = /not an active (job )?opening|this is not (a|an) (active|current|open) (job|position|role|opening)|join(ing)? our talent (community|pool|network)|not (currently )?hiring for this/i;
const _NOISE_TITLE_RE = /(call|contact)\s+cent(er|re)|people\s+(operations|partner|business\s+partner|ops)|human\s+resources|\bhr\b|talent\s+(acquisition|partner|management)|\brecruit(er|ing|ment)\b/i;
// The title filters below come from the owner's preferences. For anyone else they only apply when their own
// resume and profile show no sign of that line of work (an HR or bilingual job seeker must keep those roles).
const _ownText = () => (getActiveResume() + ' ' + (localStorage.getItem('jf_profile_summary') || '')).toLowerCase();
function _noiseTitle(title) {
  if (!_NOISE_TITLE_RE.test(title)) return false;
  return TUNED || !_NOISE_TITLE_RE.test(_ownText());
}
function _otherLanguageTitle(title) {
  const m = _LANGUAGE_TITLE_RE.exec(title);
  return !!m && (TUNED || !_ownText().includes(m[1].toLowerCase()));
}
function isTalentPoolPosting(job) {
  return _TALENT_POOL_TITLE_RE.test(job.title || '') || _TALENT_POOL_DESC_RE.test(String(job.description || '').slice(0, 3000));
}
// Roles defined by a non-English language ("Swedish Content Specialist", "Dutch Sports Localization Specialist") need
// native-level fluency the candidate doesn't have.
const _LANGUAGE_TITLE_RE = /^\s*(swedish|dutch|hebrew|japanese|polish|portuguese|italian|german|french|spanish|korean|chinese|mandarin|cantonese|arabic|turkish|russian|danish|norwegian|finnish|czech|greek|hindi|thai|vietnamese|indonesian|bulgarian|romanian|hungarian|ukrainian|tagalog|urdu|bengali|swahili|catalan|croatian|serbian|slovak|slovenian|lithuanian|latvian|estonian|persian|farsi|malay)\b/i;
// For titles squarely in the candidate's own field (quality / evaluation / annotation / taxonomy / trust & safety), a strong-Python
// sentence that is about scripting / automated checks is a mild signal, not the hard cap: he does AI-assisted scripting but cannot do
// statistical modeling. Anywhere else (e.g. a plain "Data Analyst" needing "advanced SQL and strong Python") the hard cap stays,
// and so does it for any sentence that mentions modeling-type work or a data-scientist / ML title.
const _CODE_FIELD_TITLE_RE = /quality|evaluat|annotat|taxonom|curat|metadata|trust|safety|human data|data operations|content op|ai train/i;
const _CODE_MODEL_RE = /\b(?:statistic\w*|model(?:l?ing|s)?|machine[- ]learning|\bml\b|deep learning|regression|forecast\w*|predictive|econometric\w*|algorithm\w*|production[- ]grade|production code|software engineering|data scien\w+|a\/b test\w*|causal|bayesian)\b/i;
const _CODE_MODEL_TITLE_RE = /data scien|machine learning|\bml\b|research|applied scien|software|backend|full.?stack|quantitative/i;
function codingRequirement(desc, title) {
  if (!desc || desc.length < 300) return null;
  let level = null;
  const _keepStrong = _CODE_MODEL_TITLE_RE.test(title || "") || !_CODE_FIELD_TITLE_RE.test(title || "");
  for (const sent of desc.replace(/\s+/g, ' ').split(/(?<=[.;!?])\s+|\s•\s|\s-\s(?=[A-Z])/)) {
    if (_CODE_SOFT_RE.test(sent)) continue;
    const weak = _CODE_WEAK_RE.test(sent);
    if (_CODE_STRONG_RE.test(sent)) { if (!weak && (_keepStrong || _CODE_MODEL_RE.test(sent))) return 'strong'; if (weak) level = 'some'; }
    else if (_CODE_EXP_RE.test(sent)) level = 'some';
  }
  return level;
}

// The AI scorer flags a job as location-restricted only when it found a concrete red flag (non-EST city, Pacific/Mountain hours,
// non-US region ...) and writes that warning into the job's notes. A restriction with NO location wording in the notes on a posting
// whose location is plainly "Remote, United States" is a stale/misfired flag (56 of 98 flagged jobs were like this; e.g. Reddit
// "Staff Program Manager, Human & LLM Data Annotation" was held at 55 by a location 0), so it is ignored.
const _LOC_NOTE_RE = /time ?zone|\b(?:pst|pdt|mst|mdt|cst|cdt|est|edt|pt|ct)\b|pacific|mountain|central|eastern|chicago|denver|austin|seattle|san francisco|los angeles|new york|nyc|atlanta|toronto|philadelphia|relocat|on-?site|in-?office|in-?person|latam|apac|region|reside|eligib|non-us|not boston|hybrid|canada|colombia|authoriz|visa\b|located in|based in|jurisdiction|\boffice\b/i;
const _CLEAN_REMOTE_US_WORDS = new Set(['remote', 'fully', 'united', 'states', 'usa', 'us', 'u', 's', 'a', 'america', 'of', 'in', 'the', 'work', 'from', 'home']);
function _isCleanRemoteUS(loc, requireUS = false) {
  const w = String(loc || '').toLowerCase().replace(/[^a-z]+/g, ' ').trim().split(' ').filter(Boolean);
  return w.length > 0 && w.includes('remote') && w.every(x => _CLEAN_REMOTE_US_WORDS.has(x))
    && (!requireUS || w.some(x => x === 'us' || x === 'usa' || x === 'united' || x === 'states' || x === 'u'));
}
function _unexplainedLocRestriction(j) {
  return !!j._haikuLocRestricted && !j._locContradicted && !j._locStale && _isCleanRemoteUS(j.location) && !_LOC_NOTE_RE.test(String(j.score_flag || ''));
}

// ── What the app learns from your dismissals, and what companies pay ───────────────────────────────────
// Dismissing with a reason leaves a signal. Two similar dismissals with the same reason start ranking that kind lower.
// Pay seen at a company's other postings stands in when a posting hides its salary.
const _levelOf = t => /\b(intern|junior|jr\.?|associate|entry|assistant|coordinator)\b/i.test(t) ? 'junior'
  : /\b(vp|vice president|chief|head of|svp|evp|director)\b/i.test(t) ? 'executive'
  : /\b(principal|staff|distinguished|fellow)\b/i.test(t) ? 'principal'
  : /\b(senior|sr\.?|lead)\b/i.test(t) ? 'senior' : 'mid';
// Companies often post pay by level (Manager $165k, Senior Manager $219k), so estimates only borrow from the same level.
const _payLevel = t => {
  const w = String(t || '').toLowerCase();
  const parts = [/\b(intern|internship)\b/, /\bassociate\b/, /\bmanager\b/, /\b(director|head of)\b/, /\b(vp|vice president|svp|evp|chief)\b/, /\bprincipal\b/, /\bstaff\b/, /\b(senior|sr\.?)\b/, /\blead\b/, /\b(junior|jr\.?)\b/]
    .map((re, i) => re.test(w) ? i : -1).filter(i => i >= 0);
  return parts.join('.');
};
const _titleKey = t => _normSkipTitle(String(t || '')).split(/[,–—-]/)[0].replace(/\s+/g, ' ').trim();
let _ctx = null, _ctxJobs = null;
// A scan passes the jobs it is scoring, so their pay counts too. Otherwise the saved results are used.
function setScoringContext(jobs) { _ctxJobs = jobs; _ctx = null; }
const _dismissSignals = () => LS.get('jf_dismiss_signals') || [];
function _scoringCtx() {
  const src = _ctxJobs || (typeof currentJobs !== 'undefined' && currentJobs) || [];
  const signals = _dismissSignals();
  if (_ctx && _ctx.src === src && _ctx.nSignals === signals.length) return _ctx;
  const counts = { fit: new Map(), level: new Map(), comp: new Map() };
  const bump = (m, k) => { if (k) m.set(k, (m.get(k) || 0) + 1); };
  for (const s of signals) {
    if (s.r === 'fit') bump(counts.fit, s.tk);
    else if (s.r === 'seniority') bump(counts.level, s.lv === 'mid' ? '' : s.lv);
    else if (s.r === 'comp') bump(counts.comp, s.co);
  }
  const pay = new Map();
  for (const j of src) {
    if (!(j.salary_max > 0) || !j.company) continue;
    const k = j.company.toLowerCase();
    if (!pay.has(k)) pay.set(k, []);
    pay.get(k).push([j.salary_min || j.salary_max, j.salary_max, _payLevel(j.title)]);
  }
  return (_ctx = { src, counts, pay, nSignals: signals.length });
}
// The typical posted range at this company for this level, from at least two of its other postings.
function _payGuess(j) {
  const lv = _payLevel(j.title);
  if (!lv) return null; // no level word in the title: its pay could be anything at that company
  const list = (_scoringCtx().pay.get((j.company || '').toLowerCase()) || []).filter(p => p[2] === lv);
  if (list.length < 2) return null;
  const med = a => [...a].sort((x, y) => x - y)[(a.length - 1) >> 1]; // the lower middle, so a guess errs low
  return { min: med(list.map(p => p[0])), max: med(list.map(p => p[1])), n: list.length };
}
const LEARN_FIT = [12, 18], LEARN_LEVEL = 10, LEARN_COMP = 10, LEARN_CAP = 20;
function learnedAdjustment(j) {
  const { counts } = _scoringCtx();
  if (!counts.fit.size && !counts.level.size && !counts.comp.size) return { pts: 0, why: '' };
  let pts = 0; const why = [];
  const nFit = counts.fit.get(_titleKey(j.title));
  if (nFit >= 2) { pts += nFit >= 3 ? LEARN_FIT[1] : LEARN_FIT[0]; why.push('similar title dismissed'); }
  const lv = _levelOf(j.title || '');
  if (lv !== 'mid' && counts.level.get(lv) >= 2) { pts += LEARN_LEVEL; why.push(lv + ' level dismissed'); }
  if (counts.comp.get((j.company || '').toLowerCase()) >= 2 && !(j.salary_max > 0)) { pts += LEARN_COMP; why.push('low pay dismissed here'); }
  return { pts: -Math.min(pts, LEARN_CAP), why: why.join(', ') };
}
function _recordDismissSignal(url, reasonKey) {
  const j = (typeof currentJobs !== 'undefined' && currentJobs || []).find(x => x.url === url);
  if (!j || !reasonKey) return;
  const sigs = _dismissSignals();
  sigs.push({ r: reasonKey, co: (j.company || '').toLowerCase(), tk: _titleKey(j.title), lv: _levelOf(j.title || ''), ts: Date.now() });
  LS.set('jf_dismiss_signals', sigs.slice(-300));
  _ctx = null;
}
// "Not this company" means every job there, now and in later scans: it joins the blocked-companies list.
function blockCompanyFromNowOn(name) {
  const co = String(name || '').trim(); if (!co) return 0;
  const raw = localStorage.getItem('jf_blocked_companies') || '';
  if (!raw.split('\n').some(s => s.trim().toLowerCase() === co.toLowerCase())) {
    const v = (raw.replace(/\s*$/, '') ? raw.replace(/\s*$/, '') + '\n' : '') + co;
    localStorage.setItem('jf_blocked_companies', v);
    const el = document.getElementById('blockedCompanies'); if (el) el.value = v;
  }
  const dismissed = getSet(KEYS.dismissed); let n = 0;
  for (const x of currentJobs) {
    if (x.url && (x.company || '').toLowerCase() === co.toLowerCase() && !dismissed.has(x.url) && !getStatus(x.url)) { dismissed.add(x.url); n++; }
  }
  saveSet(KEYS.dismissed, dismissed);
  return n;
}
const _LEVEL_NAMES = { junior: 'Junior', senior: 'Senior', principal: 'Principal / Staff', executive: 'Director and above' };
function renderLearnedRules() {
  const el = document.getElementById('learnedRules'); if (!el) return;
  const { counts } = _scoringCtx(), rows = [];
  counts.fit.forEach((n, k) => { if (n >= 2) rows.push(['fit', k, `Titles like "${k}": −${n >= 3 ? LEARN_FIT[1] : LEARN_FIT[0]} (dismissed ${n} times as not a fit)`]); });
  counts.level.forEach((n, k) => { if (n >= 2) rows.push(['level', k, `${_LEVEL_NAMES[k] || k} roles: −${LEARN_LEVEL} (dismissed ${n} times as the wrong level)`]); });
  counts.comp.forEach((n, k) => { if (n >= 2) rows.push(['comp', k, `${k}, when pay isn't listed: −${LEARN_COMP} (dismissed ${n} times for low pay)`]); });
  el.innerHTML = rows.length
    ? rows.map(([kind, key, text]) => `<div class="learned-row"><span>${_escH(text)}</span><button class="btn-util" onclick="forgetLearned('${_jsStr(kind)}','${_jsStr(key)}')">Forget</button></div>`).join('')
    : '<div class="opt-muted">Nothing yet. After you dismiss two similar jobs for the same reason, similar jobs rank lower.</div>';
}
function forgetLearned(kind, key) {
  const reason = { fit: 'fit', level: 'seniority', comp: 'comp' }[kind], field = { fit: 'tk', level: 'lv', comp: 'co' }[kind];
  LS.set('jf_dismiss_signals', _dismissSignals().filter(s => !(s.r === reason && s[field] === key)));
  _ctx = null; renderLearnedRules(); _rescoreAll();
}
window.forgetLearned = forgetLearned;

function normalizeJobScore(j, minSal) {
  const t = (j.title || '').toLowerCase();
  // Re-derive role fit and skills from title so regex changes take effect on cached jobs
  let score_role = j.score_role || 12;
  // A bare engineering title (Staff/Senior/Principal Engineer, Software Developer, etc.) must
  // never score well on role fit just because an unrelated buzzword shows up elsewhere in the
  // title — found via a real example: "Staff Engineer - Recommendations" @ VRChat scored 18/25
  // role fit purely because "Recommendations" matched the personalization-analyst branch below,
  // despite this being an ML engineering role (production coding), not an analyst role. The
  // candidate is explicitly not an engineer and cannot write production code (see sharedFilters),
  // so this check runs FIRST and wins over any later buzzword match in the same title. Titles
  // that pair "engineer" with an explicit quality/content qualifier fall through to the branches
  // below instead, since "Data Quality Engineer" is a real (if imperfect) analyst-adjacent title.
  const isBareEngineerTitle = _isBareEngineerTitle(t);
  let score_skills = j.score_skills || 13; // default: these jobs passed keyword filter, assume moderate skills match
  if (TUNED) {
  if (isBareEngineerTitle) score_role = 3;
  else if (/quality.anal|product.qual|content.qual|data.qual|llm.eval|ai.eval|rlhf.eval|curation.anal|curation.spec|search.qual|relevance.anal|editorial.qual|personali.anal|recommendation.anal|discovery.qual|feed.qual|ranking.qual|ai.quality|evaluat.spec|fact.check|insights.{1,20}anal|consumer.insight|product.insight|market.insight|audience.insight|anal.{0,8}(quality|curation|content|data)|quality.{0,8}spec/.test(t)) score_role = 24;
  else if (/safeguard|enforcement.{0,3}(anal|lead|spec)|model.policy|product.policy|\binsights?\b|(community|competitive|customer|market|narrative|client).intelligence|measurement.(succ|sci|anal)|\bai.{0,3}(programs?|operations?|ops|automation|analyst)\b|automation.anal|product.op(s|eration)|content.op|ops.manag|personali|recommendation|metadata|annotation|labeling|taxonomy|knowledge.graph|content.integr|content.policy|catalog.qual|trust.and.safety|integrity.anal|information.arch|insights.manag|ai.train|ai.govern|responsible.ai|knowledge.manag|content.review|annotation.lead|eval.spec|data.ops.anal|rlhf|evaluat|data.govern|data.steward|moderat|classif|red.team|ground.truth|benchmark.anal|\bcurator\b|content.manag.{0,6}(qual|integr|ops)|data.{0,6}steward/.test(t)) score_role = 18;
  else if (_addedTitleRe('strong')?.test(t)) score_role = 18;
  else if (_addedTitleRe('good')?.test(t)) score_role = 14;
  // Plain "Data Analyst" / "Analytics Analyst" — one of the candidate's own PERFECT-fit titles
  // (per their search profile), but didn't match any branch above since none of those require
  // the bare word "analyst" without a quality/curation/personalization qualifier attached. Was
  // falling through to the generic 12-point default — the same score generic mismatched titles
  // (Sales Ops, Product Marketing) land on — making it impossible to distinguish a confirmed
  // strong fit from a confirmed bad one using score_role alone.
  else if (/\bdata\s+analyst\b|\banalytics\s+analyst\b|\bsenior\s+data\s+analyst\b|\bproduct\s+performance\s+analyst\b/.test(t)) score_role = 20;
  else if (/curatorial|editorial.manag|digital.content.manag|content.strat|operations.spec|data.ops|rights.manag|playlist|locali.qual|transcri.qual|content.coord|content.spec/.test(t)) score_role = 14;
  // Quality-specific program/ops managers — scored higher than generic PM since domain is the fit
  else if (/quality.{0,10}(program|ops|operations|initiative|lead)|eval.{0,6}(program|lead|manag)/.test(t)) score_role = 14;
  else if (/quality.assur/.test(t) && !/(data|content|ai|llm|editorial|catalog|curation)/.test(t)) score_role = 7;
  else if (/program.manag|product.manag|product.anal/.test(t)) score_role = 10;
  else if (/\boperations?.?(manager|director|lead)\b/i.test(t) && !/(data.op|content.op|quality.op|quality|search.op|ai.op|curation|annotation|editorial|trust.and.safety|catalog|recommendation|integrity|eval)/.test(t)) score_role = 8;
  if (isBareEngineerTitle) score_skills = 4;
  else if (/llm.eval|ai.eval|data.qual|annotation.qa/.test(t)) score_skills = 20;
  else if (/quality.assur/.test(t) && /(data|content|ai|llm|editorial|catalog|curation)/.test(t)) score_skills = 18;
  else if (/content.qual|curation|metadata|ontology|labeling|trust.and.safety/.test(t)) score_skills = 17;
  else if (/content.op|personali|recommendation|catalog|ops.manag/.test(t)) score_skills = 14;
  else if (/program.manag|product.anal|data.anal/.test(t)) score_skills = 11;
  else if (/quality.assur/.test(t) && !/(data|content|ai|llm|editorial|catalog|curation)/.test(t)) score_skills = 10;
  } else {
    // General mode: role fit from the user's own target titles (search profile), not the owner's career track.
    const _pt = getProfileTitles();
    const reP = _titleListRe(_pt.perfect), reS = _titleListRe(_pt.strong), reA = _titleListRe(_pt.adjacent);
    if (excl('engineering') && isBareEngineerTitle) { score_role = 3; score_skills = 4; }
    else if (reP && reP.test(t)) { score_role = 24; score_skills = 17; }
    else if (reS && reS.test(t)) { score_role = 18; score_skills = 15; }
    else if (reA && reA.test(t)) { score_role = 14; score_skills = 13; }
    else { score_role = 12; score_skills = 13; }
  }
  const loc = _expandLocCountryCode((j.location || '').toLowerCase());
  const isUKEU = new RegExp(_LOC_UKEU, 'i').test(loc);
  // A location field that plainly says "Remote, US" is authoritative: a foreign office or city named somewhere in the company blurb
  // (Vanta "Tel Aviv", etc.) must not zero it. Bare "Remote" still gets the description scan ("remote in Colombia").
  const isNonUS = _nonUsRe.test(loc) || (!_isCleanRemoteUS(j.location, true) && descSaysNonUS(j.description));
  const allowUKEU = getRegion().ukeu;
  const isBoston = getHomeRe().test(loc);
  let sLoc;
  if (j._locContradicted) sLoc = 0;       // in-office signals found in description — definitely not remote
  else if (j._locStale) sLoc = 14;        // no remote signal found in desc — uncertain, show at reduced score pending re-scan
  else if (j._haikuLocRestricted && !_unexplainedLocRestriction(j)) sLoc = 0;
  else if (isNonUS) sLoc = 0;
  else if (isUKEU && !allowUKEU) sLoc = 0;
  else if (isUKEU && allowUKEU) {
    if (/remote/i.test(loc)) sLoc = 22;      // EU/UK remote — solid but not EST-optimal
    else if (/hybrid/i.test(loc)) sLoc = 12; // EU/UK hybrid — moderate
    else sLoc = 8;                            // EU/UK on-site — low but surfaced
  // "eastern" excludes a following "europe(an)" via negative lookahead — "Remote (Eastern European
  // timezone)" was matching this US-EST branch and scoring 35/35 (max) purely because "eastern"
  // is a substring of "Eastern European", a real example found live (Nimble Gravity, isUKEU didn't
  // catch it either since \beurope\b doesn't match the adjective "European" — now fixed above by
  // adding europe(an) to _LOC_UKEU, so this case resolves via the isUKEU branch instead).
  } else if (TUNED && /remote.*(\b(?:est|edt)\b|\beastern(?!\s*europe)|\bus.?only\b)/.test(loc)) sLoc = 35;
  else if (TUNED && /remote/.test(loc) && !/\b(pst|pdt|mst|cst|pacific|mountain|central|west.?coast|uk|europe|latam|apac|emea)\b/.test(loc)) sLoc = 30;
  // General mode: the user's own time zone (or "any") instead of the owner's Eastern-only rule
  else if (!TUNED && /remote/.test(loc) && /\b(uk|europe|latam|apac|emea)\b/.test(loc)) sLoc = 0;
  else if (!TUNED && /remote/.test(loc) && remoteWrongTz(loc)) sLoc = 0;
  else if (!TUNED && /remote/.test(loc)) sLoc = (remoteHomeTz(loc) || /us.?only|us-only/.test(loc)) ? 35 : 30;
  else if (/remote/.test(loc)) sLoc = 0;
  else if (isBoston && /hybrid/.test(loc)) sLoc = 26; // hybrid Boston — partial commute, beats full in-office
  else if (isBoston) sLoc = 22; // in-office Boston — commutable but daily grind
  else if (/hybrid/.test(loc)) sLoc = 0;
  else if (/on.?site|in.?office/.test(loc)) sLoc = 0;
  else if (!loc || /^(united states( of america)?|usa?|\s*)$/i.test(loc.trim())) sLoc = 20; // ambiguous US location — likely flexible/remote
  else sLoc = 0;
  // "Remote-Friendly (Travel-Required)" with 2+ specific required cities isn't the same as
  // genuinely fully remote — a listing like "Remote-Friendly (Travel-Required) | San Francisco,
  // CA | Washington, DC; San Francisco, CA | New York City, NY" was matching the plain /remote/
  // branch above and scoring 30/35, almost max, despite explicitly requiring travel between
  // multiple physical offices. Penalize down to a level that still surfaces the listing (it may
  // be a fine fit) but no longer implies frictionless full-remote.
  if (sLoc > 15) {
    const hasTravelFlag = /travel.?required|requires?\s+travel|frequent\s+travel/i.test(loc);
    const cityMatches = loc.match(/\b[a-z][a-z.\s]*,\s*[a-z]{2}\b/gi) || [];
    const distinctCities = new Set(cityMatches.map(c => c.trim().toLowerCase()));
    if (hasTravelFlag || distinctCities.size >= 2) sLoc = 15;
  }
  // Re-derive industry + tier first — needed by salary scoring below.
  // Slug annotation (_slugIndustry) wins over regex when the company name is ambiguous.
  const indFromRe = (() => {
    if (j._slugIndustry) {
      const priorities = getIndustryPriorities();
      const rank = priorities.findIndex(p => p.label === j._slugIndustry);
      if (rank >= 0) {
        const score = industryScoreByRank(rank);
        return { score, label: j._slugIndustry, tier: _tier1Cos.test(j.company || '') ? 'tier1' : score >= 14 ? 'tier2' : 'tier3' };
      }
    }
    // Direct-from-board jobs have no independent industry signal: j.industry there is just the label
    // this function wrote on a previous pass, so feeding it back made any wrong label permanent
    // (Instacart stuck on "Music" with a 20/20 industry score). Classify those from the company only.
    return scoreIndustry(j.company || '', j._raw === true ? '' : (j.industry || ''));
  })();
  // Don't let a stale stored industry score keep a job's industry points up after reclassification.
  const _staleIndScore = j._raw === true ? 0 : (j.score_industry || 0);
  let sIndustry2 = Math.min(20, Math.max(indFromRe.score, _staleIndScore));
  // Web results with no description: the industry is the search model's guess from the title alone
  // (Quavo, a fintech, came back as "Music" and scored 20/20). Cap the guess at half marks; a match on
  // the company name itself still counts in full.
  if (j._raw !== true && !j._slugIndustry && (j.description || '').length < 200) {
    sIndustry2 = Math.max(Math.min(sIndustry2, 10), scoreIndustry(j.company || '', '').score);
  }
  const company_tier = indFromRe.tier === 'tier1' ? 'tier1'
    : (indFromRe.score >= 14) ? 'tier2'
    : j.company_tier || indFromRe.tier;
  // Graduated penalty: at 9/20 industry score the hit is 1.2pts; at 0 it's 2.4pts max.
  // Flat -3 was too punishing on startups/smaller companies not in the curated tier lists.
  const industryPenalty = sIndustry2 >= 9 ? 0 : Math.round((9 - sIndustry2) * 0.3);
  // Salary scoring
  let sSalary2 = 4;
  let salMin = j.salary_min || 0, salMax = j.salary_max || 0;
  if (j.description) {
    // Best posted band across the whole text (see parseSalaryFromText) — upgrades a stored first-range value that was just the lowest tier.
    const _b = parseSalaryFromText(j.description);
    if (_b.salary_max && _b.salary_max > salMax) { salMin = _b.salary_min; salMax = _b.salary_max; }
  }
  const _guess = (!salMin && !salMax) ? _payGuess(j) : null;
  // Only hard-zero when salary is clearly below minimum (85% threshold gives some wiggle room —
  // a job at $120k with equity/bonus could still meet $140k total comp).
  // No-salary-listed is always better than a clearly-too-low stated salary.
  if (salMax > 0 && salMax < minSal * SALARY_FLOOR_FRACTION) sSalary2 = 0;
  else if (salMin >= minSal * 1.2) sSalary2 = 18;
  else if (salMin >= minSal) sSalary2 = 15;
  else if (salMax >= minSal) sSalary2 = 12;
  else if (salMax > 0 && salMax < minSal) sSalary2 = 3; // stated but below min — below no-salary fallback
  else if (!salMin && !salMax) {
    sSalary2 = company_tier === 'tier1' ? 10 : company_tier === 'tier2' ? 8 : 3;
    // Not posted: the company's other postings say what it likely pays.
    if (_guess) {
      if (_guess.max >= minSal * 1.2) sSalary2 = Math.max(sSalary2, 12);
      else if (_guess.max >= minSal) sSalary2 = Math.max(sSalary2, 10);
      else if (_guess.max < minSal * SALARY_FLOOR_FRACTION) sSalary2 = 1;
    }
  }
  // Stale penalty / freshness bonus
  let stalePenalty = 0;
  let freshnessBonus = 0;
  // Open 6+ months: usually an always-open or forgotten listing. Taken off the final score (after the
  // AI ceiling) so it can't be absorbed by a cap; replaces the smaller in-sum penalty.
  let oldPenalty = 0;
  if (j.posted_at) {
    const daysOld = Math.floor((Date.now() - new Date(j.posted_at).getTime()) / 86400000);
    if (daysOld > 180) oldPenalty = 15;
    else if (daysOld > 60) stalePenalty = 8;
    else if (daysOld > 30) stalePenalty = 4;
    else if (daysOld <= 7) freshnessBonus = 3; // recently posted — more likely still active
  } else {
    const staleMatch = (j.status_detail || '').toLowerCase().match(/(\d+)\s*(week|month)/);
    if (staleMatch) {
      const days = staleMatch[2].startsWith('month') ? parseInt(staleMatch[1]) * 30 : parseInt(staleMatch[1]) * 7;
      if (days > 180) oldPenalty = 15;
      else if (days > 60) stalePenalty = 8;
      else if (days > 30) stalePenalty = 4;
    }
  }
  // Re-derive seniority from title
  let score_seniority = j.score_seniority || 14;
  // Product Manager / TPM titles are scoped out of the normal "any seniority word = full credit"
  // rule — the candidate has no product-management experience at any level, so Senior/Staff/Lead/
  // Principal-level PM seniority is a bigger stretch than the same words in the candidate's own
  // track (quality/content/data analysis, reflected by a high score_role). Deliberately scoped
  // narrowly to PM/TPM titles per explicit instruction — other off-track titles (Program Manager,
  // Operations Manager, etc.) still get full transferable-seniority credit as before. Found via two
  // real examples at Twilio: "Principal Product Manager - Product Catalog" and "Staff, Data Product
  // Manager" both scoring seniority 20/20 despite no PM-track experience, while "Staff/Principal
  // Product Quality Analyst" (the candidate's actual track) should still score the full 20/20.
  const isPmOrTpmTitle = _isPmOrTpmTitle(t);
  if (/\b(senior|lead|sr|staff|principal|head\sof|director|vp\b|vice.pres)\b/.test(t)) {
    score_seniority = (excl('pm') && isPmOrTpmTitle && score_role < 14) ? 10 : 20;
  }
  // "intern(?:ship)?" not "\bintern\b" — the plain word-boundary version doesn't match "Internship"
  // at all (no boundary between "intern" and "ship"), so an internship title fell through to the
  // 14/20 mid-level default instead of the correct 4/20. Found via a real example: WGBH's "Audio-
  // Visual Metadata and Training Data Internship — Summer 2026" scored as if it were mid-seniority.
  else if (/\b(junior|jr|associate|entry.level|intern(?:ship)?)\b/.test(t)) score_seniority = 4;
  else if (typeof j.score_seniority !== 'number') score_seniority = 14;
  if (j._seniorityCap !== undefined) score_seniority = Math.min(score_seniority, j._seniorityCap);
  const sSeniority2 = Math.min(20, Math.max(0, Math.round(score_seniority)));
  // Generic operations manager (not domain-specific) — resume keyword boosts are capped
  const isGenericOpsTitle = /\boperations?.?(manager|director|lead)\b/i.test(t) && !/(data.op|content.op|quality.op|quality|search.op|ai.op|curation|annotation|editorial|trust.and.safety|catalog|recommendation|integrity|eval)/.test(t);
  // Resume keyword scoring — use module-level cache to avoid redundant LS reads on every call
  if (!_resumeKwsCache) {
    try { const s = localStorage.getItem('jf_resume_keywords'); if (s) _resumeKwsCache = JSON.parse(s); } catch {}
  }
  const resumeKws = _withBaseKws(_resumeKwsCache);
  if (resumeKws) {
    const searchText = t + ' ' + (j.description || '').toLowerCase().slice(0, DESC_MAX);
    const strongHit = (resumeKws.strong || []).some(kw => searchText.includes(kw.toLowerCase()));
    const goodHit   = (resumeKws.good   || []).some(kw => searchText.includes(kw.toLowerCase()));
    const poorHit   = (resumeKws.poor   || []).some(kw => searchText.includes(kw.toLowerCase()));
    if (strongHit)               { score_role = Math.max(score_role, isGenericOpsTitle ? 12 : 20); score_skills = Math.max(score_skills, 17); }
    else if (goodHit)            { score_role = Math.max(score_role, isGenericOpsTitle ? 8  : 15); score_skills = Math.max(score_skills, isGenericOpsTitle ? 11 : 13); }
    if (poorHit && !strongHit)   { score_role = Math.min(score_role, 8);  score_skills = Math.min(score_skills, 8); }
  }
  const descBonus = (resumeKws && j.description) ? getDescriptionScore(j.description, resumeKws) : 0;
  // Respect search-time score caps (sales, senior PM, eng manager) — prevents resume keyword boosts from undoing them
  if (j._roleCap !== undefined) score_role = Math.min(score_role, j._roleCap);
  // Clamp final role/skills after resume adjustment
  const sRole2   = Math.min(25, Math.max(0, Math.round(score_role)));
  const sSkills2 = Math.min(20, Math.max(0, Math.round(score_skills)));
  // Industry-role coupling: industry bonus is discounted when role fit is low.
  // A company being in AI/ML doesn't make a generic ops role a better fit.
  // Exception: domain-specific roles (quality/content/curation/ops) are tightly coupled to industry
  // and should get full credit — a Content Quality Analyst at a streaming service IS a music industry fit.
  const _isDomainRole = TUNED ? /quality|curation|content|editorial|catalog|trust|insights|annotation|eval|moderat|taxonomy/.test(t) : sRole2 >= 18;
  const sIndustry2eff = _isDomainRole ? sIndustry2 : Math.round(sIndustry2 * Math.min(1, sRole2 / 15));
  const W = getScoreWeights();
  const rawSum = sRole2*W.role + sSkills2*W.skills + sIndustry2eff*W.industry + sSeniority2*W.seniority + sLoc*W.location + sSalary2*W.salary - industryPenalty - stalePenalty + descBonus + freshnessBonus;
  // Weighted divisor: scales with user multipliers so 0–100 range is preserved.
  // At all-default (1×): 25+20+20+20+35+18=138; 138*(120/138)=120 (same as before).
  const BASE_MAX = 138; // sum of component maxes at weight=1
  const weightedMax = 25*W.role + 20*W.skills + 20*W.industry + 20*W.seniority + 35*W.location + 18*W.salary;
  const divisor = Math.max(1, weightedMax * (120 / BASE_MAX));
  let normalized = Math.round(Math.min(100, Math.max(0, (rawSum / divisor) * 100)));
  // Confirmed-dead postings (404/410/real "closed" page text — NOT the 403/'blocked' case, which
  // means the check itself got refused, not that the posting is gone) previously only got a small
  // title badge from checkDeadLinks with the score/tier left completely untouched — a job could be
  // detected as dead and still display as "strong match" at its original score, keeping its normal
  // sort position and blue primary-action button styling. Found via a real example: a dead
  // NBCUniversal BuiltIn posting (confirmed 404 on the actual page) still showing "strong match"
  // at 76 with an active-looking "View posting" button, the dead-link badge easy to miss among the
  // other pills. Zeroing here makes the tier badge, sort order, and button styling (all driven off
  // `score`) correctly reflect it everywhere at once instead of needing a parallel UI-only fix.
  // Web-search finds: the search often reports the listing as expired yet still returns it. Treat that
  // like a dead link (hidden, and dropped on the next load unless you saved or applied to it).
  if (!_isDirectJob(j) && (_SAYS_EXPIRED_RE.test(j.status_detail || '') || (j.status === 'old' && +(/(\d+) days/.exec(j.status_detail || '') || [])[1] >= 180))) j = { ...j, _deadLink: true };
  if (j._deadLink === true) normalized = 0;
  // Direct-fetch jobs that never actually got Claude's semantic read (either past the top-100
  // description-richness cutoff in scoreATSJobsWithClaude, or a Haiku batch call that errored and
  // got pushed back unscored) have no _aiScore, so the ceiling above this comment block never
  // applies to them — they're running on pure title/keyword regex matching with zero sanity check,
  // the same root problem that caused the SeatGeek "Senior Data Analyst, Risk Analytics" card to
  // need a real semantic read to catch (it needed hands-on ML/stats work the regex couldn't see).
  // Capping below "strong match" tier (75) here means an unverified job can still surface and rank
  // reasonably, but can't present as a top-tier match until it's actually been checked.
  const _neverAiScored = !j._haikuScored; // AI-search-found jobs too: they used to skip scoring entirely and rank on rule scores alone
  if (_neverAiScored) normalized = Math.min(70, normalized);
  // Web-search finds on a company board that came with no description: only the title has been judged.
  if (!_isDirectJob(j) && (j.description || '').length < 200) normalized = Math.min(60, normalized);
  // Cap health/pharma/biotech industry jobs — strong title fit doesn't overcome domain mismatch
  const _isHealthIndustry = /health(care)?|medical|clinical|pharma|biotech|hospital/i.test(j.industry || '') ||
    /health(care)?|medical|clinical|pharma|biotech/i.test(j.company || '');
  if (TUNED && _isHealthIndustry) normalized = Math.min(62, normalized);   // the owner's preference, not every user's
  // Constraint-violation ceiling: capping score_role/score_seniority alone wasn't enough —
  // location (35 max) + salary (15 max) + industry (20 max) can still total ~70 points on their
  // own, letting a hard-mismatched role land at 80+ "strong match" even with role/seniority
  // correctly suppressed. _roleCap is set by the search-time cap blocks (10 for PM, 8 for product
  // marketing/generic manager, 6 for engineering manager, 5 for sales, 4 for director/VP/head).
  //
  // Tried gating this on sRole2 (raw role-fit score) directly instead of _roleCap, so it would
  // apply to EVERY job rather than just named-pattern matches — but the deterministic role-fit
  // regex chain above doesn't actually distinguish a confirmed great fit from a confirmed bad
  // one in a lot of cases: "Senior Data Analyst, Product" (an explicit PERFECT-title match) and
  // "Sales Ops Analyst" (a confirmed mismatch) both fell through to the same 12-point generic
  // default, since neither matched any specific branch. A ceiling keyed on that number punished
  // the good fit exactly as hard as the bad one. Until the role-fit regex itself has full
  // coverage, gating on _roleCap (set only by patterns we've explicitly confirmed are violations)
  // is the safer mechanism — it won't touch jobs we haven't verified are actually a bad fit.
  if (typeof j._roleCap === 'number') {
    const baseCeiling = j._roleCap * 4;
    const skillsBonus = Math.round((sSkills2 / 20) * 15);
    const industryBonus = Math.round((sIndustry2 / 20) * 10);
    const ceiling = Math.min(65, baseCeiling + skillsBonus + industryBonus);
    normalized = Math.min(normalized, ceiling);
  }
  // AI-assessed ceiling: Claude Haiku reads the actual job description against the CRITICAL
  // CONSTRAINTS prompt and produces a holistic score — this used to be discarded entirely and
  // replaced with the regex-only "normalized" value above, which is why so many mismatched
  // titles we'd never manually pattern-matched (Sales Ops, Product Marketing, Safeguards
  // Enforcement, Analytics Engineer) kept scoring 80-90+ despite the AI's own "why" text
  // correctly identifying them as poor fits. A +15 buffer accounts for the AI being somewhat
  // conservative on genuinely strong adjacent fits, while still catching the cases where its
  // judgment and the regex score diverge sharply — self-correcting for future novel titles
  // instead of needing a new hand-written pattern every time one slips through.
  // Buffer was +15; lowered to +8 because the rule-based score (heavy location/salary weights) could lift a job a
  // full 15 points above the AI's own read of the posting (ServiceNow CS Program Manager: AI 68, shown 83 "strong match").
  if (typeof j._aiScore === 'number') normalized = Math.min(normalized, j._aiScore + AI_CEILING_BUFFER);
  // Definite location mismatch (on-site/hybrid in another city, restricted region, flagged in-office):
  // location is the heaviest weight but a 0 still left these ranking 69-75 (Nike on-site Oregon,
  // Reddit, Live Nation), above remote roles the candidate can actually take. Keep below "strong match".
  if (sLoc === 0) normalized = Math.min(normalized, 55);
  // Coding-requirement ceiling (see codingRequirement). 'strong' = posting requires Python/R
  // fluency: cap well below the "good match" tier. 'some' = mentioned as a skill: small penalty.
  // Principal/Staff/Group/Director-level PM or TPM roles: the candidate has no product-management
  // experience at any level (see the seniority note above), so these can't present as strong matches.
  // Principal/Staff/Group/Director-level PM roles are well beyond what the candidate could do (no PM experience at any level) — held
  // down in the 40s, below anything worth opening. "Lead" PM roles are a smaller stretch.
  if (isPmOrTpmTitle && /\b(principal|staff|group|director|head\sof|vp\b|vice.pres)/.test(t)) normalized = Math.min(normalized, 45);
  else if (isPmOrTpmTitle && /\blead\b/.test(t)) normalized = Math.min(normalized, 55);
  else if (isPmOrTpmTitle) normalized = Math.min(normalized, 58); // plain and Senior PM titles too: no PM experience, so they sit below the analyst and evaluation roles
  const _pmExpReq = excl('pm') && isPmOrTpmTitle && pmExperienceRequired(j.description);
  if (_pmExpReq) normalized = Math.min(normalized, 60);
  const _codeReq = excl('coding') ? codingRequirement(j.description, j.title) : null;
  if (_codeReq === 'strong') normalized = Math.min(normalized, 45);
  else if (_codeReq === 'some') normalized = Math.max(0, normalized - 8);
  if (oldPenalty) { normalized = Math.max(0, normalized - oldPenalty); stalePenalty = oldPenalty; }
  const _learned = learnedAdjustment(j);
  if (_learned.pts) normalized = Math.max(0, normalized + _learned.pts);
  const _CODE_FLAG = 'Requires strong Python/R coding (per posting)';
  const _flagWithCode = (_codeReq === 'strong' && !(j.score_flag || '').includes(_CODE_FLAG))
    ? (j.score_flag && j.score_flag !== 'null' ? j.score_flag + ' · ' : '') + _CODE_FLAG
    : j.score_flag;
  // Generate a data-driven score breakdown for display (replaces generic ATS placeholder)
  const _parts = [];
  if (sLoc >= 30) _parts.push(`Remote${sLoc >= 35 ? ' EST' : ''} +${sLoc}`);
  else if (sLoc === 22 && isUKEU) _parts.push(`EU/UK remote +${sLoc}`);
  else if (sLoc >= 22) { const _city = (j.location || '').split(/[,\-–]/)[0].trim() || 'Boston'; _parts.push(`${_city} ${sLoc >= 26 ? 'hybrid' : 'on-site'} +${sLoc}`); }
  else if (sLoc > 0) _parts.push(`${isUKEU ? 'EU/UK ' : ''}Location +${sLoc}`);
  else _parts.push('Location: 0 ⚠');
  _parts.push(`Role ${sRole2}/25`);
  const _indLabel = indFromRe.label !== 'Tech' ? ` (${indFromRe.label})` : '';
  const _indEffLabel = sIndustry2eff < sIndustry2 ? `→${sIndustry2eff}` : '';
  _parts.push(`Industry ${sIndustry2}/20${_indEffLabel}${_indLabel}`);
  _parts.push(`Skills ${sSkills2}/20`);
  const _estLabel = _guess ? ` est. ~$${Math.round(_guess.max / 1000)}k` : '';
  if (sSalary2 >= 12) _parts.push(`Salary ✓${_estLabel} ${sSalary2}/18`);
  else _parts.push(`Salary${_estLabel} ${sSalary2}/18`);
  if (stalePenalty > 0) _parts.push(`Stale −${stalePenalty}`);
  if (freshnessBonus > 0) _parts.push(`Fresh +${freshnessBonus}`);
  if (descBonus > 0) _parts.push(`Desc +${descBonus}`);
  else if (descBonus < 0) _parts.push(`Desc ${descBonus}`);
  if (_learned.pts) _parts.push(`Learned ${_learned.pts} (${_learned.why})`);
  const computedScoreReason = (j._deadLink === true ? '✕ Confirmed dead/closed — ' : '')
    + (_neverAiScored ? '⚠ Not yet AI-verified (keyword match only) — ' : '')
    + (_pmExpReq ? '⚠ Requires PM experience — ' : '')
    + (_codeReq === 'strong' ? '⚠ Requires Python/R coding — ' : _codeReq === 'some' ? 'Mentions Python/R −8 — ' : '')
    + _parts.join(' · ');
  // Always use the first segment as the base — prevents computed breakdown from accumulating on repeated re-scores
  const baseReason = j.score_reason ? j.score_reason.split('  |  ')[0] : '';
  // The " | before · after" format is meant to surface a genuine correction (e.g. a scoring-logic
  // fix changing this job's numbers between one load and the next) — useful signal when the two
  // halves differ. But loadCache recomputes every cached job on every page load regardless of
  // whether anything actually changed, and when nothing did, computedScoreReason comes out byte-
  // for-byte identical to baseReason every single time, permanently showing "X | X" duplicated
  // text on any job that's survived more than one load — found via a real example flagged live.
  // Only concatenate when there's an actual difference to show.
  const isGenericReason = !baseReason || /^Fetched directly from ATS/i.test(baseReason) || baseReason === computedScoreReason;
  // Previously this concatenated into one always-visible "before | after" string whenever the two
  // differed — technically informative, but in practice just noise: e.g. "...Desc +6 | ...Desc +6"
  // minus the +6, wrapping to two near-duplicate lines on the card. score_reason now always shows
  // just the current, correct reason; the prior version (when it actually differs) is kept
  // separately so the UI can offer it as an optional "what changed" toggle instead of always-on.
  const finalScoreReason = computedScoreReason;
  const prevScoreReasonForDiff = isGenericReason ? null : baseReason;
  // Write back salary fields when derived from description — needed so hard-drop filter and belowMin badge work correctly
  const salWriteback = (salMin && salMax !== (j.salary_max || 0)) ? { salary_min: salMin, salary_max: salMax, salary_note: 'listed in posting' } : {};
  // score_role/score_skills write-back — without this, the recomputed sRole2/sSkills2 fed the
  // total score and score_reason text correctly, but the per-dimension bars in the job card
  // (which read j.score_role/j.score_skills directly) kept showing the stale pre-recompute
  // value forever, since neither field was ever included in this return object. Found while
  // verifying the bare-engineer-title fix: "Staff Engineer - Recommendations" @ VRChat's total
  // score and score_reason correctly dropped after the fix, but its Role fit/Skills dim bars
  // still showed the old 18/25 and 14/20 even after a hard reload.
  // Same write-back bug as score_role/score_skills above, different field: indFromRe.label is the
  // canonical industry label (from _slugIndustry or scoreIndustry()'s regex/keyword classifier),
  // already used to compute sIndustry2 just above — but without also writing it back here, only
  // ATS-direct jobs ever show it correctly (they get it set once upstream before ever reaching
  // this function). AI-search jobs get a free-text `industry` string straight from Claude's own
  // JSON (no enum constraint in the prompt schema), so "AI/audio" or lowercase "entertainment"
  // would display forever, uncorrected on every reload, and never match the fixed set of industry
  // filter chips. Found via a real example: "Mobile Content & Strategy Operations" @ ElevenLabs
  // showing "AI/audio" as its own one-off category alongside the real "AI / ML".
  return { ...j, ...salWriteback, score_role: sRole2, score_skills: sSkills2, score_seniority: sSeniority2, score_location: sLoc, score_salary: sSalary2, score_industry: sIndustry2, industry: indFromRe.label, company_tier, industry_penalty: industryPenalty, stale_penalty: stalePenalty, freshness_bonus: freshnessBonus, score_desc_bonus: descBonus, pay_guess_min: _guess?.min || null, pay_guess_max: _guess?.max || null, pay_guess_n: _guess?.n || null, score: normalized, score_flag: _flagWithCode, score_reason: finalScoreReason, score_reason_prev: prevScoreReasonForDiff };
}

function loadCache() {
  const cached = LS.get(KEYS.cache);
  if (!cached || !cached.jobs || !cached.jobs.length) return;
  const minSal = parseInt(document.getElementById('minSal')?.value) || 140000;
  // Migration: strip any raw HTML that survived in cached fields that are injected into card HTML.
  // Covers score_reason and score_flag (added later) in addition to description/why.
  let migrated = false;
  let haikuCacheForLoc = null; // loaded in the location audit below; reused when pre-warming the caches
  const _hasHtml = s => !!s && (/<\/?[a-z]/i.test(s) || /&(?:lt|gt|amp|nbsp|mdash|ndash|quot|apos|#\d+|#x[0-9a-f]+);/i.test(s));
  cached.jobs = cached.jobs.map(j => {
    let changed = false;
    const desc   = j.description  || '';
    const why    = j.why          || '';
    const reason = j.score_reason || '';
    const flag   = j.score_flag   || '';
    // Strip why/description when HTML is detected. Using _hasHtml here preserves the
    // whitespace of already-clean values so we don't write every entry back to LS on upgrade.
    // The truncated-tag fix in stripHtml() and _jSafe() at render time cover the remaining edge cases.
    const _sDesc      = _hasHtml(desc) ? stripHtml(desc) : desc;
    const cleanDesc   = _sDesc !== desc ? _sDesc.slice(0, DESC_MAX) : desc;
    const _sWhy       = _hasHtml(why)  ? stripHtml(why)  : why;
    const cleanWhy    = _sWhy !== why    ? (_sWhy.slice(0, 280) + (_sWhy.length > 280 ? '…' : '')) : why;
    const cleanReason = _hasHtml(reason) ? stripHtml(reason) : reason;
    const cleanFlag   = _hasHtml(flag)   ? stripHtml(flag)   : flag;
    if (cleanDesc !== desc || cleanWhy !== why || cleanReason !== reason || cleanFlag !== flag) { changed = true; migrated = true; }
    return changed ? { ...j, description: cleanDesc, why: cleanWhy, score_reason: cleanReason, score_flag: cleanFlag } : j;
  });
  if (migrated) { LS.set(KEYS.cache, cached); }
  // Audit cached "Remote" verdicts on every hard refresh. Two passes:
  //   1. _inOfficeRe fires on stored description → immediate _locContradicted (score 0)
  //   2. Job has BOTH location_unverified AND loc_verified → ATS-sourced Remote that Haiku AI-confirmed.
  //      These are unreliable (in-office requirements often appear after our 3000-char stored cutoff).
  //      Always zero and force Haiku to re-verify from scratch on the next scan.
  {
    const locCache = _loadAICache(_LOC_KEY);
    let locInvalidated = false;
    cached.jobs = cached.jobs.map(j => {
      if (!/\bremote\b/i.test(j.location || '')) return j;
      const locEntry = locCache[j.url];
      // Check stored _desc_tail if available (saved by verifyCityOnlyLocations for this exact purpose)
      const descText = (j.description || '') + ' ' + (locEntry?._desc_tail || '');
      const descContradicted = !!inOfficeRequired(descText);
      // Also catch non-US country names in description (e.g. "remote in Colombia" where j.location = "Remote")
      const descNonUS = descSaysNonUS(descText);
      if (descContradicted || descNonUS) {
        if (j.url && locEntry) { delete locCache[j.url]; locInvalidated = true; }
        if (descNonUS) console.info(`[cache] Non-US location in description for "${j.title}" @ ${j.company} — zeroing score`);
        else console.info(`[cache] Location contradicted for "${j.title}" @ ${j.company} — zeroing score`);
        return { ...j, loc_verified: false, location_unverified: true, _locContradicted: true, loc_note: '⚠ needs re-verification' };
      }
      // For GH Direct and Lever Direct: location_unverified means the *original* ATS location
      // was NOT "Remote" (it was a city or onsite/hybrid workplaceType). If Haiku then set
      // loc_verified:true and changed j.location to "Remote", that's almost certainly a misread.
      // GH almost never lists a city location for a genuinely remote role — if they want remote
      // they use "Remote" or "United States" as the location (neither of which sets location_unverified).
      // Ashby/aggregators use location_unverified differently (self-reported Remote that needs
      // AI confirmation), so we leave those alone.
      // We also check _atsLocation if stored, for future robustness.
      if (j.location_unverified && j.loc_verified) {
        const origLoc = (j._atsLocation || '').toLowerCase();
        const origWasCity = origLoc && /,\s*[a-z]{2}\b/.test(origLoc) && !/\bremote\b/i.test(origLoc);
        const isDirectCityAts = origWasCity || /^(greenhouse direct|lever direct)$/i.test(j.source || '');
        if (isDirectCityAts) {
          if (j.url && locEntry) { delete locCache[j.url]; locInvalidated = true; }
          console.info(`[cache] Haiku called city-based ATS job remote: "${j.title}" @ ${j.company} (${j._atsLocation || j.location}) — zeroing`);
          return { ...j, loc_verified: false, _locContradicted: true };
        }
      }
      return j;
    });
    if (locInvalidated) _saveAICache(_LOC_KEY, locCache);
    // Sync haikuCache _haikuLocRestricted with actual contradiction state.
    // Only jobs with _locStale or _locContradicted should be restricted.
    // Any previously-restricted jobs that are no longer flagged get the flag cleared,
    // so incorrectly-restricted jobs (e.g. from an overly-aggressive previous pass) recover.
    haikuCacheForLoc = _loadAICache(_HAIKU_KEY);
    let haikuLocUpdated = false;
    cached.jobs.forEach(j => {
      if (!j.url || !haikuCacheForLoc[j.url]) return;
      // _lf = the AI scorer itself raised a location/time-zone warning when it scored this job; the cleanup below used to
      // clear that restriction on the next page load (it only recognised stale/contradicted jobs), cancelling the warning.
      const shouldRestrict = !!(j._locStale || j._locContradicted || haikuCacheForLoc[j.url]._lf);
      const isRestricted   = !!haikuCacheForLoc[j.url]._haikuLocRestricted;
      if (shouldRestrict && !isRestricted) {
        haikuCacheForLoc[j.url] = { ...haikuCacheForLoc[j.url], _haikuLocRestricted: true };
        haikuLocUpdated = true;
      } else if (!shouldRestrict && isRestricted) {
        const { _haikuLocRestricted, ...rest } = haikuCacheForLoc[j.url];
        haikuCacheForLoc[j.url] = rest;
        haikuLocUpdated = true;
      }
    });
    if (haikuLocUpdated) _saveAICache(_HAIKU_KEY, haikuCacheForLoc);
  }
  // Re-score with current weights so any scoring changes take effect immediately
  const _cachedDirectCos = new Set(cached.jobs.filter(_isDirectJob).map(j => _companyKey(j.company)));
  // Confirmed-closed postings (404/410 or bounced back to the board) sat at score 0 at the bottom of the list
  // forever. Drop them, unless you saved, applied to or are tracking the job.
  const _keepClosed = new Set([...getSet(KEYS.favs), ...getSet(KEYS.applied), ...Object.keys(LS.get(KEYS.status) || {})]);
  setScoringContext(cached.jobs);
  currentJobs = cached.jobs.map(j => normalizeJobScore(j, minSal))
    .filter(j => {
      if (j._deadLink === true && !_keepClosed.has(j.url)) return false;
      if (_isUnconfirmedWebFind(j) && !_keepClosed.has(j.url)) return false; // saved or applied jobs stay
      if (!_isDirectJob(j) && isAtsBoardIndex(j.url) && _cachedDirectCos.has(_companyKey(j.company))) {
        console.info(`[cache] Dropping web result "${j.title}" @ ${j.company}: links to the job list of a board the direct scan covers`);
        return false;
      }
      // Hard-drop confirmed-below-minimum salary jobs (same rule as live search)
      if (j.salary_max >= 10000 && j.salary_max < minSal * SALARY_FLOOR_FRACTION) {
        console.info(`[cache] Dropping "${j.title}" @ ${j.company} — salary $${Math.round(j.salary_max/1000)}k max below minimum`);
        return false;
      }
      // Purge already-cached listings on a known scam/impersonation hosting domain — applied
      // here too (not just the live-scan filter) so an entry already sitting in cache from
      // before this check existed disappears on next load, no rescan required.
      if (isSuspiciousHostDomain(j.url)) {
        console.info(`[cache] Dropping likely-scam listing "${j.title}" @ ${j.company} (${j.url})`);
        return false;
      }
      if (isAggregatorBoardUrl(j.url)) {
        console.info(`[cache] Dropping aggregator-board listing "${j.title}" @ ${j.company} (${j.url}) — real employer unknown`);
        return false;
      }
      // Search-results pages posing as postings (same rule as the live-scan filter)
      if (isSearchUrl(j.url) && !KNOWN_ATS_RE.test(j.url)) {
        console.info(`[cache] Dropping search-page URL "${j.title}" @ ${j.company} (${j.url})`);
        return false;
      }
      if (isTalentPoolPosting(j)) return false;
      if (_otherLanguageTitle(j.title || '')) return false;
      if (/\.jobs\.personio\.\w+\/job\/?$/i.test(j.url || '')) return false; // old Personio links with no job id (always 404) — a scan re-adds them correctly
      if (_noiseTitle(j.title || '')) return false;
      if (!empTypeAllowsJob(j)) return false; // contract/part-time jobs already saved before the type check learned the posting's wording
      return true;
    });
  setScoringContext(null);
  // Pre-warm AI caches from stored results so the next ATS scan skips re-scoring jobs already seen.
  // Pass haikuCacheForLoc (already loaded above) to avoid a redundant LS read inside _prewarmAICaches.
  _prewarmAICaches(cached.jobs, haikuCacheForLoc);
  document.getElementById('resultsToolbar').style.display = 'flex';
  document.getElementById('footnote').style.display = 'block';
  const cacheAgeHours = cached.ts ? (Date.now() - cached.ts) / 3600000 : 0;
  const ageLabel = cacheAgeHours > 48 ? `, ${Math.round(cacheAgeHours / 24)} days ago. Run a scan to refresh` : '';
  document.getElementById('searchTime').textContent = new Date(cached.ts).toLocaleString('en-US', { weekday: 'long', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) + ageLabel;
  // Restore the dropped-jobs list and progress log persisted at scan-completion time — without
  // this, revisiting cached results (e.g. after a hard refresh) showed no "N filtered out" section
  // and no "expand log" link at all, even though the results themselves loaded fine from cache.
  droppedJobs = cached.droppedJobsSlim || [];
  const _logEl = document.getElementById('progress-log');
  const _sumEl = document.getElementById('progress-summary');
  if (cached.progressLogHtml && _logEl) { _logEl.innerHTML = cached.progressLogHtml; _logEl.style.display = 'none'; }
  if (cached.progressSummaryText && _sumEl) {
    _sumEl.textContent = cached.progressSummaryText;
    _sumEl.style.display = 'block';
    _sumEl.dataset.open = 'false';
  }
  _scanHealth = cached.scanHealth || [];
  renderScanHealth(cached.ts);
  renderTitleNote();
  renderHealNote();
  renderKwBar();
  applyView();
}

function _prewarmAICaches(jobs, existingHaikuCache) {
  const nowTs = Date.now();
  // Accept a pre-loaded haiku cache to avoid a redundant LS read when loadCache already loaded it.
  const haikuCache = existingHaikuCache || _loadAICache(_HAIKU_KEY);
  const locCache   = _loadAICache(_LOC_KEY);
  let hc = false, lc = false;
  for (const j of jobs) {
    if (!j.url) continue;
    if (!haikuCache[j.url] && j._haikuVer === HAIKU_VER && (j._haikuScored || j._haikuLocRestricted)) {
      haikuCache[j.url] = { why: stripHtml(j.why || ''), score_flag: j.score_flag || null, _haikuLocRestricted: !!j._haikuLocRestricted, _haikuScored: true, _aiScore: typeof j._aiScore === 'number' ? j._aiScore : null, _v: HAIKU_VER, _ts: nowTs };
      hc = true;
    }
    if (!locCache[j.url] && j.loc_verified) {
      locCache[j.url] = { location: j.location, loc_note: j.loc_note || '', _ts: nowTs };
      lc = true;
    }
  }
  if (hc) _saveAICache(_HAIKU_KEY, haikuCache);
  if (lc) _saveAICache(_LOC_KEY, locCache);
}

// ── Score ATS jobs with Claude Haiku ──────────────────────────────────────
async function scoreATSJobsWithClaude(jobs, signal) {
  if (!jobs.length) return jobs;
  const profile = localStorage.getItem('jf_profile_summary') || '';
  const minSal = parseInt(document.getElementById('minSal')?.value) || 140000;
  const BATCH = 20;
  const nowTs = Date.now();

  // Per-URL Haiku cache — skip re-scoring listings seen in recent scans.
  // Exception: if the cached entry had no description context (weak/fallback why) but the
  // job now has a real description, evict from cache and re-score with the new context.
  // Note: _loadAICache() itself already prunes any entry older than _AI_CACHE_TTL (14 days,
  // see utils.js) before returning the cache object below — so a wrong-but-plausible AI
  // response (e.g. the NVIDIA/Meta batch-misalignment mixup) can't persist indefinitely; it
  // ages out within 14 days regardless of how confident its why-text looks. An earlier pass
  // added a second, redundant TTL check directly in this function without noticing the cache
  // loader already handled it — removed to avoid two mechanisms doing the same thing.
  const _weakWhy = w => !w || /^Live listing from company ATS/i.test(w) || w.trim().length < 30;
  const haikuCache = _loadAICache(_HAIKU_KEY);
  const fromCache = jobs.filter(j => {
    if (!j.url || !haikuCache[j.url]) return false;
    const c = haikuCache[j.url];
    if (c._v !== HAIKU_VER) return false; // verdict from an older scorer version — re-read
    // Verdict made when this job had no description (platforms whose list view omits it) — re-read now that it does
    if (!c._d && NO_LIST_DESC_RE.test(j.source || '') && (j.description || '').length >= 400) return false;
    // Re-score if cached why is weak and job now has a description
    if (_weakWhy(c.why) && j.description && j.description.length > 100) return false;
    return true;
  }).map(j => {
    const c = haikuCache[j.url];
    const cachedWhy = c.why ? (/<\/?[a-z]/i.test(c.why) ? stripHtml(c.why) : c.why) : '';
    return { ...j, why: cachedWhy || j.why, score_flag: c.score_flag || null, _haikuLocRestricted: !!c._haikuLocRestricted || !!c._lf, _haikuScored: !!c._haikuScored, _aiScore: typeof c._aiScore === 'number' ? c._aiScore : j._aiScore, _haikuVer: c._v };
  });
  const needScore = jobs.filter(j => !j.url || !haikuCache[j.url] || haikuCache[j.url]._v !== HAIKU_VER || (_EXCERPT_FLAG_RE.test(haikuCache[j.url].score_flag || '') && (j.description || '').length >= 400) || (!haikuCache[j.url]._d && NO_LIST_DESC_RE.test(j.source || '') && (j.description || '').length >= 400) || (_weakWhy(haikuCache[j.url]?.why) && j.description && j.description.length > 100));
  if (fromCache.length) logLine(`${fromCache.length} ATS listing${fromCache.length !== 1 ? 's' : ''} loaded from Haiku cache`);
  if (!needScore.length) return fromCache;

  // Prioritize description-rich jobs: Haiku performs much better with context
  const top = [...needScore]
    .sort((a, b) => {
      const aHasDesc = a.description && a.description.length > 100 ? 1 : 0;
      const bHasDesc = b.description && b.description.length > 100 ? 1 : 0;
      if (bHasDesc !== aHasDesc) return bHasDesc - aHasDesc;
      return (b.score || 0) - (a.score || 0);
    })
    .slice(0, SCORING_CAP); // was 100 -> 300 -> 1000. A scan matches ~1,500 jobs before the later filters trim it, so 1000 left ~500 unscored (Workday first, since it
    // ranked lowest on the pre-AI score) after every scorer version bump. With Haiku 5.5 (~$0.10 per 1,000 jobs) the cap only has to stop runaway cost.
  const rest = needScore.filter(j => !top.includes(j));
  if (rest.length) logLine(`AI scoring: ${rest.length} of ${needScore.length} listings are beyond this scan's scoring cap and stay unscored until the next scan`, 'warn');
  const scoredTop = [];

  // Same 429/529/500 retry-with-backoff as the AI-search makeCall() — without it, a single
  // transient API hiccup permanently drops a whole 20-job batch to the unscored/70-cap bucket
  // for the rest of the scan (confirmed live: a failed batch dropped 16 jobs incl. several
  // Waymo/Welo/Zoox listings straight to the flat 70 floor with no real semantic score).
  // Adaptive pacing: once any batch is rate-limited (429), pause between the remaining batches (doubling, up to 15s) so the rest
  // of the scan doesn't keep hitting the limit and leaving jobs unscored.
  let _scoringPaceMs = 0;
  const _haikuCallWithRetry = async (body, attempt = 0) => {
    // 2-minute timeout per call: a request left dangling by laptop sleep or a network change would otherwise hang the scan forever
    let res;
    try {
      res = await anthroFetch(body, signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000));
      if ((res.status === 400 || res.status === 404) && body.model === SCORING_MODEL) {
        // The new model was rejected — switch to the previous Haiku for the rest of the scan instead of failing every batch.
        let why = ''; try { why = (await res.clone().json())?.error?.message || ''; } catch {}
        logLine(`AI scoring: ${SCORING_MODEL} was rejected (HTTP ${res.status}${why ? ': ' + why.slice(0, 120) : ''}) — using ${SCORING_MODEL_FALLBACK} for this scan`, 'warn');
        _scoringModelInUse = SCORING_MODEL_FALLBACK;
        body.model = SCORING_MODEL_FALLBACK; delete body.output_config;
        res = await anthroFetch(body, signal ? AbortSignal.any([signal, AbortSignal.timeout(120000)]) : AbortSignal.timeout(120000));
      }
    } catch (e) {
      if (signal && signal.aborted) throw e;            // user cancelled
      if (attempt < 2) { logLine(`AI scoring: call failed (${e.name || 'error'}), retrying…`, 'warn'); await new Promise(r => setTimeout(r, 3000)); return _haikuCallWithRetry(body, attempt + 1); }
      throw e;
    }
    if (!res.ok) {
      if (res.status === 429 && attempt < 4) {
        _scoringPaceMs = Math.min(15000, (_scoringPaceMs || 2000) * 2);
        const ra = parseInt(res.headers?.get?.('retry-after') || '', 10);
        const waitMs = Math.min(90000, (Number.isFinite(ra) && ra > 0 ? ra * 1000 : [20000, 40000, 60000, 90000][attempt]));
        logLine(`AI scoring: rate-limited, waiting ${Math.round(waitMs / 1000)}s…`, 'warn');
        await new Promise(r => setTimeout(r, waitMs));
        return _haikuCallWithRetry(body, attempt + 1);
      }
      if (res.status === 529 && attempt < 3) {
        const waitMs = [30000, 60000, 90000][attempt];
        await new Promise(r => setTimeout(r, waitMs));
        return _haikuCallWithRetry(body, attempt + 1);
      }
      if (res.status === 500 && attempt < 2) {
        const waitMs = [8000, 20000][attempt];
        await new Promise(r => setTimeout(r, waitMs));
        return _haikuCallWithRetry(body, attempt + 1);
      }
    }
    return res;
  };

  // A failed batch used to drop its jobs back to "unscored" — erasing any verdict they already had — and logged nothing.
  // Keep the previous verdict (even from an older scorer version) and say what failed.
  let _failedBatches = 0, _failedJobs = 0, _misalignedTotal = 0;
  const _failWhy = new Set();
  const _keepOld = j => {
    const c = haikuCache[j.url];
    return (c && c._haikuScored && c._v !== 3) ? { ...j, why: c.why || j.why, score_flag: c.score_flag || null, _haikuLocRestricted: !!c._haikuLocRestricted, _haikuScored: true, _aiScore: typeof c._aiScore === 'number' ? c._aiScore : j._aiScore, _haikuVer: c._v } : j;
  };
  const _failBatch = (batch, why) => { _failedBatches++; _failedJobs += batch.length; _failWhy.add(why); return batch.map(_keepOld); };
  // A failed batch is split in half and each half retried (down to single jobs), so a single posting the model won't answer about — Haiku 5.5's
  // safeguards can decline on security/red-team text — only costs itself, not the 19 jobs batched with it.
  const _queue = [];
  for (let i = 0; i < top.length; i += BATCH) _queue.push(top.slice(i, i + BATCH));
  let _done = 0, _splits = 0, _processed = 0;
  const _splitOrFail = (batch, why) => {
    if (batch.length > 1) { const mid = Math.ceil(batch.length / 2); _queue.unshift(batch.slice(0, mid), batch.slice(mid)); _splits++; return []; }
    return _failBatch(batch, why);
  };
  while (_queue.length) {
    const batch = _queue.shift();
    const i = _done; _done += batch.length;
    // Checkpoint every 3 batches so a refresh/crash mid-scan doesn't throw away verdicts already paid for
    if (_processed > 0 && _processed % 3 === 0) _saveAICache(_HAIKU_KEY, haikuCache);
    _processed++;
    if (_scoringPaceMs) await new Promise(r => setTimeout(r, _scoringPaceMs));
    if (top.length > BATCH && batch.length === BATCH && (i / BATCH) % 3 === 0) logLine(`AI scoring: ${i}/${top.length}…`);
    try {
      const list = batch.map((j, idx) => {
        const desc = _descExcerpt(j.description);
        return `[JOB ${idx}] ${j.title} @ ${j.company} (${j.location})${desc ? '\n   ' + desc : ''}`;
      }).join('\n');
      const _scoreCtx = { profile, minSal, sym: getCurrencySymbol(), code: getCurrencyCode(), floorK: Math.round(minSal * SALARY_FLOOR_FRACTION / 1000), n: batch.length, list };
      const body = {
        model: _scoringModelInUse,
        ...(_scoringModelInUse === SCORING_MODEL ? { output_config: { effort: 'low' } } : {}), // Haiku 5.5 thinks by default; scoring doesn't need it
        max_tokens: 6000,
        messages: [{
          role: 'user',
          content: (TUNED && OWNER?.scoringPrompt ? OWNER.scoringPrompt : _genericScoringPrompt)(_scoreCtx)
        }]
      };
      let res = await _haikuCallWithRetry(body);
      if (!res.ok) { scoredTop.push(..._splitOrFail(batch, `HTTP ${res.status}`)); continue; }
      let data = await res.json();
      let text = data.content?.filter(b => b.type === 'text').map(b => b.text).join('') || '';
      let s = text.indexOf('['), e = text.lastIndexOf(']');
      // One retry if the model's own output didn't parse or came back the wrong length —
      // a single re-ask often just works, and the alternative is silently giving up on the batch.
      if ((s === -1 || e === -1) || (() => { try { const r = JSON.parse(text.slice(s, e + 1)); return !Array.isArray(r) || (r.length !== batch.length && !r.every(x => Number.isInteger(x?.i))); } catch { return true; } })()) {
        res = await _haikuCallWithRetry(body);
        if (res.ok) {
          data = await res.json();
          text = data.content?.filter(b => b.type === 'text').map(b => b.text).join('') || '';
          s = text.indexOf('['); e = text.lastIndexOf(']');
        }
      }
      if (s !== -1 && e !== -1) {
        const results = JSON.parse(text.slice(s, e + 1));
        // Guard against index misalignment — if Claude returns a different number of results
        // than jobs sent (merges two into one, skips one, truncates), zipping by index silently
        // assigns the wrong "why"/score to every job after the point of misalignment (e.g. an
        // NVIDIA TPM posting ending up with "why" text describing a completely different Meta PM
        // posting). Length mismatch means we can't trust ANY position in this batch, so fall back
        // to leaving the whole batch unscored rather than risk corrupting the cache with
        // confidently-wrong reasoning that then displays and persists indefinitely.
        if (!Array.isArray(results)) {
          console.warn(`Haiku batch: expected a JSON array, got ${typeof results} — skipping this batch's scores`);
          scoredTop.push(..._splitOrFail(batch, 'reply was not a list'));
          continue;
        }
        // Match each result to its job by the echoed job number ("i"), NOT by list position. Positional
        // zipping was unsafe (a skipped/merged entry shifts every later job onto the wrong "why" — an
        // NVIDIA TPM once got a Meta PM's reasoning), so a count mismatch used to discard the WHOLE
        // batch: 14 brand-new jobs (near-identical "Senior/Staff/Principal Product Manager" titles)
        // all ended up unscored from one bad response. With explicit numbers a skipped entry only
        // costs that one job. Position is used only when there are no numbers AND the counts match.
        const byIdx = new Map();
        // A verdict is attached to a job only if the title the model echoed matches that job. Haiku 5.5 sometimes mis-numbered
        // answers (Instacart's PM role got a note about a QA AVP job, ~10% of verdicts); the echo makes that detectable.
        const _nt = x => String(x || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
        const _echoOk = (echo, job) => {
          const e = _nt(echo), t = _nt(job.title);
          if (!e) return true; // model omitted it — can't verify, accept
          if (t.includes(e.slice(0, 14)) || e.includes(t.slice(0, 14))) return true;
          const ew = new Set(e.split(' ').filter(w => w.length >= 4));
          return t.split(' ').filter(w => w.length >= 4 && ew.has(w)).length >= 2;
        };
        let _misaligned = 0;
        results.forEach((r, pos) => {
          const k = Number.isInteger(r?.i) ? r.i : (results.length === batch.length ? pos : -1);
          if (k < 0 || k >= batch.length || byIdx.has(k)) return;
          if (!_echoOk(r?.t, batch[k])) { _misaligned++; return; }
          byIdx.set(k, r);
        });
        if (_misaligned) { _misalignedTotal += _misaligned; console.warn(`Haiku batch: dropped ${_misaligned} verdict(s) whose echoed title didn't match the job`); }
        if (byIdx.size < batch.length) console.warn(`Haiku batch: matched ${byIdx.size}/${batch.length} jobs to results`);
        batch.forEach((j, idx) => {
          const r = byIdx.get(idx);
          if (r && typeof r.score === 'number') {
            const locFlag = r.loc_flag && r.loc_flag !== 'null' ? r.loc_flag : null;
            const concernFlag = r.concern && r.concern !== 'null' ? r.concern : null;
            // Both can legitimately apply (a location issue AND a skills-gap concern) — show both
            // rather than let one silently win; loc_flag first since it also drives the location
            // score zeroing below, so it's the more consequential one to see first.
            const combinedFlag = [locFlag, concernFlag].filter(Boolean).join(' Also: ') || null;
            // _aiScore preserves Claude's holistic read of the actual job description (it sees
            // the CRITICAL CONSTRAINTS prompt and full text, not just the title) — normalizeJobScore
            // used to silently discard this and recompute score from title regex alone, which is
            // exactly why so many mismatched titles (Sales Ops, Product Marketing, Safeguards
            // Enforcement) needed a hand-written pattern before they'd score correctly. Carrying
            // this through lets it act as a ceiling later, so novel mismatches the AI already
            // correctly identified in its "why" text can't still post a high score.
            const aiScore = Math.min(100, Math.max(0, Math.round(r.score)));
            const scored = {
              ...j,
              score: aiScore,
              _aiScore: aiScore,
              why: stripHtml(r.why || '') || j.why,
              score_flag: combinedFlag || j.score_flag || null,
              _haikuLocRestricted: !!locFlag,
              _haikuScored: true,
              _haikuVer: HAIKU_VER,
            };
            if (j.url) haikuCache[j.url] = { why: stripHtml(scored.why || ''), score_flag: scored.score_flag, _haikuLocRestricted: scored._haikuLocRestricted, _lf: !!locFlag, _haikuScored: true, _aiScore: aiScore, _v: HAIKU_VER, _d: (j.description || '').length >= 400, _ts: nowTs };
            scoredTop.push(scored);
          } else {
            scoredTop.push(_keepOld(j));
          }
        });
      } else {
        scoredTop.push(..._splitOrFail(batch, `no list in reply (stop=${data?.stop_reason || '?'}${data?.stop_details?.category ? '/' + data.stop_details.category : ''})`));
      }
    } catch (e) { if (e?.name === 'AbortError' && signal?.aborted) throw e; scoredTop.push(...(e?.name === 'SyntaxError' ? _splitOrFail(batch, 'invalid JSON in reply') : _failBatch(batch, e?.name || 'error'))); }
  }
  _saveAICache(_HAIKU_KEY, haikuCache);
  if (_misalignedTotal) logLine(`AI scoring: ${_misalignedTotal} verdict${_misalignedTotal > 1 ? 's' : ''} didn't match their job's title and were discarded (those jobs keep their previous score or retry next scan)`, 'warn');
  if (_splits) logLine(`AI scoring: ${_splits} batch${_splits > 1 ? 'es' : ''} failed once and ${_splits > 1 ? 'were' : 'was'} retried in smaller pieces`, 'warn');
  if (_failedBatches) logLine(`AI scoring: ${_failedBatches} batch${_failedBatches > 1 ? 'es' : ''} failed (${[..._failWhy].join(', ')}) — ${_failedJobs} jobs keep their previous score or stay unscored; the next scan retries them`, 'warn');
  return [...scoredTop, ...rest, ...fromCache];
}

// ── ATS slug lists — module-level so discoverCompanies can derive exclusions automatically ──
// Each entry: [displayName, atsSlug]. Adding here is the only thing needed — discover picks it up.
let ghSlugs = [..._ghSlugsBase];
let levSlugs = [..._levSlugsBase];
let ashbySlugs = [..._ashbySlugsBase];

let workableSlugs   = [..._workableSlugsBase];
let teamtailorSlugs = [..._teamtailorSlugsBase];
let eightfoldSlugs  = [..._eightfoldSlugsBase];
let icimsSlugs      = [..._icimsSlugsBase];
let jibeSlugs       = [..._jibeSlugsBase];
let successfactorsSlugs = [..._successfactorsSlugsBase];
let oracleSlugs     = [..._oracleSlugsBase];
let ripplingSlugs   = [..._ripplingSlugsBase];
let gemSlugs        = [..._gemSlugsBase];
let pinpointSlugs   = [..._pinpointSlugsBase];
let jazzhrSlugs     = [..._jazzhrSlugsBase];
let ukgSlugs        = [..._ukgSlugsBase];
let recruiteeSlugs  = [..._recruiteeSlugsBase];
let srSlugs         = [..._srSlugsBase];
let personiSlugs    = [..._personiSlugsBase];
let workdaySlugs    = [..._workdaySlugsBase];
let bamboohrSlugs   = [..._bamboohrSlugsBase];
let breezyhrSlugs   = [..._breezyhrSlugsBase];

// Registry for generic HTML-parsed ATSs (proxy returns { jobs: [{title,url,location,type}] }).
// To add a new platform: add server proxy + slug array in slugs.js, then add ONE entry here.
const GENERIC_ATS = [
  { key: 'bamboohr', label: 'BambooHR',  proxy: 'bamboohr', getSlugs: () => bamboohrSlugs },
  { key: 'breezyhr', label: 'Breezy HR', proxy: 'breezy',   getSlugs: () => breezyhrSlugs },
  { key: 'eightfold', label: 'Eightfold', proxy: 'eightfold', getSlugs: () => eightfoldSlugs },
  { key: 'icims', label: 'iCIMS', proxy: 'icims', getSlugs: () => icimsSlugs },
  { key: 'jibe', label: 'Jibe', proxy: 'jibe', getSlugs: () => jibeSlugs },
  { key: 'successfactors', label: 'SuccessFactors', proxy: 'successfactors', getSlugs: () => successfactorsSlugs },
  { key: 'oracle', label: 'Oracle', proxy: 'oracle', getSlugs: () => oracleSlugs },
  { key: 'rippling', label: 'Rippling', proxy: 'rippling', getSlugs: () => ripplingSlugs },
  { key: 'gem', label: 'Gem', proxy: 'gem', getSlugs: () => gemSlugs },
  { key: 'pinpoint', label: 'Pinpoint', proxy: 'pinpoint', getSlugs: () => pinpointSlugs },
  { key: 'jazzhr', label: 'JazzHR', proxy: 'jazzhr', getSlugs: () => jazzhrSlugs },
  { key: 'ukg', label: 'UKG', proxy: 'ukg', getSlugs: () => ukgSlugs },
];

// ── Main search ────────────────────────────────────────────────────────────
async function runSearch(dryRun = false, atsOnly = false) {
  // Check-and-set must happen together, synchronously, with no `await` in between — otherwise
  // two calls arriving back-to-back (e.g. a manual click racing the 24h auto-scan timer) both
  // pass the check before either sets the flag, and both proceed concurrently (confirmed live:
  // duplicate log lines from two overlapping scans before this ordering fix).
  if (_scanRunning && !dryRun) { logLine('Scan already in progress — skipping this trigger.'); return; }
  if (!dryRun) _scanRunning = true;
  await _diskReady; // ensure disk-backed keys are loaded before reading cache/pool
  const resume = getActiveResume();
  const location = describeLocationPref();
  const minSal = parseInt(document.getElementById('minSal').value) || 140000;
  const btn = document.getElementById(atsOnly ? 'atsScanBtn' : 'goBtn');
  const div = document.getElementById('results');

  _scanBtnsBusy(btn, dryRun ? 'Loading sample jobs…' : atsOnly ? 'Scanning…' : 'Searching the web…');
  document.getElementById('stopBtn').style.display = dryRun ? 'none' : 'block';
  div.innerHTML = '';
  clearLog();

  if (dryRun) {
    const sampleJobs = [
      { title: 'Senior Data Curation Analyst', company: 'Deezer', location: 'Remote (EST)', type: 'Full-time', status: 'open', status_detail: 'Posted 2 days ago', salary_min: 145000, salary_max: 175000, salary_note: 'listed in posting', score: 101, score_role: 24, score_skills: 19, score_industry: 20, score_seniority: 18, score_location: 20, score_salary: 10, why: 'Sample listing for testing the results view.', tags: ['Data curation', 'Personalization', 'SQL', 'Music tech'], url: 'https://jobs.lever.co/deezer' },
      { title: 'Content Quality Manager', company: 'SoundCloud', location: 'Remote', type: 'Full-time', status: 'recent', status_detail: 'Posted 1 week ago', salary_min: 140000, salary_max: 160000, salary_note: 'Glassdoor estimate', score: 89, score_role: 20, score_skills: 16, score_industry: 20, score_seniority: 13, score_location: 20, score_salary: 6, why: 'Sample listing for testing the results view.', tags: ['Content quality', 'LLM eval', 'Audio', 'Cross-functional'], url: 'https://careers.soundcloud.com' },
      { title: 'Personalization QA Lead', company: 'Netflix', location: 'Hybrid, New York NY', type: 'Full-time', status: 'open', status_detail: 'Posted 4 days ago', salary_min: 155000, salary_max: 200000, salary_note: 'Levels.fyi', score: 76, score_role: 22, score_skills: 17, score_industry: 12, score_seniority: 13, score_location: 9, score_salary: 10, why: 'Sample listing for testing the results view.', tags: ['Personalization', 'QA', 'Recommendation systems', 'Consumer tech'], url: 'https://jobs.netflix.com' },
      { title: 'Music Data Analyst', company: 'Beatport', location: 'On-site, Denver CO', type: 'Full-time', status: 'old', status_detail: 'Posted 6 weeks ago', salary_min: 120000, salary_max: 145000, salary_note: 'estimated', score: 45, score_role: 14, score_skills: 11, score_industry: 20, score_seniority: 3, score_location: 0, score_salary: 3, why: 'Strong industry fit but the role is more junior than your current level and requires on-site presence in Denver. Worth monitoring for a remote senior opening.', tags: ['Music', 'Data analysis', 'SQL'], url: 'https://beatport.com/careers' },
    ];
    setTimeout(() => {
      renderJobs(sampleJobs, minSal);
      document.getElementById('footnote').style.display = 'block';
      document.getElementById('searchTime').textContent = 'never (these are sample jobs)';
      _scanBtnsIdle();
    }, 600);
    return;
  }

  const startTime = Date.now();
  const phases = ['Starting up…', 'Firing parallel searches', 'Scanning job boards & company careers', 'Checking AI/ML, gaming & broad tech', 'Scoring & deduplicating matches', 'Almost done'];
  const timerEl = document.createElement('div');
  timerEl.style.cssText = 'font-family:"Source Sans 3",sans-serif;font-size:12px;color:var(--muted);padding:1.5rem 0;';
  timerEl.textContent = 'Starting up… 0s';
  div.appendChild(timerEl);
  // _estTotalSecs starts as a rough guess (single free ATS scan is ~60-90s) and gets replaced
  // once the actual search count is known below — a full "Search open roles" run fires ~16-20
  // paced AI searches at 25s apart plus per-call API latency, which realistically totals
  // 12-15+ minutes. The phase array used to advance on a fixed 5s-per-phase clock regardless of
  // scan size, so "Almost done" (the last phase) showed up at just 25 seconds and then sat there,
  // visibly wrong, for the remaining ~14 minutes of a real run. Phases now advance as a fraction
  // of the actual estimated total, and "Almost done" only appears once genuinely close to it.
  let _estTotalSecs = 75;
  // Live status from what is really happening: every job-board request that finishes is counted, and when
  // requests pause (scoring, searching) the latest log line is shown instead. The old text advanced on a
  // fixed clock, so it said "Almost done" while the scan was still fetching boards.
  let _boardsDone = 0, _boardsFailed = 0, _lastBoardTick = Date.now(), _keptPrevious = false;
  let _trackScan = null; // board tracking, run only once the scan is known to have succeeded
  const _failedBoards = new Set(); // companies whose job board didn't answer this scan
  _scanHealth = [];
  let _boardsTotal = 900;
  try { _boardsTotal = Math.max(50, _wizTrackedCount()); } catch {}
  _lastLogMsg = '';
  const _origFetch = window.fetch;
  const _BOARD_URL_RE = /\/proxy\/|greenhouse\.io|lever\.co|ashbyhq\.com|workable\.com|teamtailor\.com|personio\.|smartrecruiters\.com|recruitee\.com|himalayas\.app|remotive|remoteok|weworkremotely|jobicy|rostr/i;
  window.fetch = function (input, ...rest) {
    const p = _origFetch.call(this, input, ...rest);
    try {
      const u = typeof input === 'string' ? input : (input?.url || String(input));
      if (_BOARD_URL_RE.test(u) && !/anthropic\.com/.test(u)) { const tick = ok => { _boardsDone++; _lastBoardTick = Date.now(); if (!ok) _boardsFailed++; }; p.then(r => tick(r.status < 500), () => tick(false)); }
    } catch {}
    return p;
  };
  const liveTimer = setInterval(() => {
    const secs = Math.floor((Date.now() - startTime) / 1000);
    const mins = Math.floor(secs / 60), remSecs = secs % 60;
    const timeLabel = mins > 0 ? `${mins}m ${remSecs}s` : `${secs}s`;
    const boardsBusy = _boardsDone > 0 && Date.now() - _lastBoardTick < 6000;
    const what = boardsBusy ? (_boardsDone >= _boardsTotal * 0.95 ? `Checked ${_boardsDone.toLocaleString()} job boards` : `Checked ${_boardsDone.toLocaleString()} of about ${_boardsTotal.toLocaleString()} job boards`)
      : (_lastLogMsg || phases[Math.min(Math.floor(Math.min(1, secs / _estTotalSecs) * (phases.length - 2)), phases.length - 2)]);
    timerEl.textContent = `${what} · ${timeLabel}`;
  }, 250);

  abortController = new AbortController();
  const signal = abortController.signal;

  const apiKey = getKey();
  if (!apiKey) {
    clearInterval(liveTimer);
    window.fetch = _origFetch;
    _scanRunning = false;
    div.innerHTML = `<div class="err">There's no Anthropic key yet. Add one in Settings, under Claude, or run the setup again.</div>`;
    _scanBtnsIdle();
    document.getElementById('stopBtn').style.display = 'none';
    return;
  }

  const _curCode = getCurrencyCode();
  const _curSym = getCurrencySymbol();
  const minSalFmt = `${_curSym}${minSal / 1000}k${_curCode !== 'USD' ? ' ' + _curCode : ''}`;
  const yr = new Date().getFullYear();

  const _employer = getCurrentEmployer();
  const _et = getEmpTypes();
  const _etAllowed = [_et.full && 'Full-time', _et.part && 'Part-time', _et.contract && 'Contract'].filter(Boolean);
  const _etExclude = [!_et.part && 'part-time', !_et.contract && 'contract/freelance/temp'].filter(Boolean);
  const _etInstr = _etExclude.length ? `EXCLUDE ${_etExclude.join(' and ')} roles; ` : '';
  const _regionUKEU = getRegion().ukeu;
  const _geoExclude = _regionUKEU ? 'non-US/non-EU (exclude APAC, India, LATAM unless role is remote worldwide); ' : 'UK/Europe/non-US; ';
  let sharedFilters, schema;
  if (!sharedFilters) ({ sharedFilters, schema } = _genericSearchRules({ minSalFmt, _etInstr, _geoExclude, _employer }));

  const skillsSummary = localStorage.getItem('jf_profile_summary') || (TUNED && OWNER?.profileFallback) || '';

  const baseCtx = `Location: ${location} | Min salary: ${minSalFmt} | You MUST return ONLY a raw JSON array — no prose, no markdown, no explanation before or after. If you find no matching jobs return []. Include any role where the candidate has relevant transferable skills even if not a perfect match — scoring will handle ranking. For the "url" field: use the direct posting URL with a job ID when available; if only a careers search page or homepage is found, use it and set url_verified:false — do NOT omit the job just because you cannot find a direct URL.`;

  const _broadEl = document.getElementById('resumeBroad');
  const isBroadMode = _broadEl ? _broadEl.style.display === 'block' : false;

  const _cutoffDays = getFreshnessCutoff();
  const cutoff = new Date(); cutoff.setDate(cutoff.getDate() - _cutoffDays);
  const cutoffStr = cutoff.toISOString().split('T')[0];
  const SYS = `Job search assistant. You may perform up to 3 web searches — use each for a DIFFERENT angle (different company, site:, or title). If a search errors or returns only blog posts/articles (site:/OR-chain queries and the after: filter are the usual culprits), make your NEXT query a PLAIN one — just role keywords plus a company or industry name, no operators. Never repeat an identical query. If you found any plausible role at all, return it even if you could only find a careers page for it. For recency: try "after:${cutoffStr}" in your first search; if that search returns few or no relevant results, drop the date filter in subsequent searches and cast wider — it is far better to surface an older listing than to return []. For every job you consider returning: prefer listings posted within the last ${_cutoffDays} days, but include older listings if the role is a strong match and you have no evidence it is closed. For the URL: use the direct posting URL if available (e.g. https://job-boards.greenhouse.io/company/jobs/12345); if only a careers homepage or search page is available, use it and set url_verified:false — do NOT omit the job just because a direct URL is unavailable. Include any role where you have reasonable confidence it exists; scoring will handle ranking. ${sharedFilters} ${schema}`;

  const dateHint = `Try "after:${cutoffStr}" in your first search for recency; if results are sparse, drop the date filter and search without it.`;

  let searches;
  if (!searches) searches = _genericSearches({ SYS, skillsSummary, baseCtx, dateHint });
  // Real estimate now that the search count is known: ~25s pacing between calls plus ~20s
  // average API latency per call (web_search can take a few tool-use round trips).
  if (!atsOnly) _estTotalSecs = searches.length * 25; // was 45 — reflects the reduced inter-search pacing (25s -> 5s)

  const makeCall = async (sys, msg, attempt = 0) => {
    const res = await anthroFetch({
      model: document.getElementById('modelSelect')?.value || HAIKU_DEFAULT,
      // 8000 was still too tight, especially in broad mode where a single search prompt packs in
      // multiple sub-topics (more site: queries to digest across the same 3 web_search calls) —
      // the raw search-result text returned by the tool counts against this same budget alongside
      // intro text and the final JSON array, so denser prompts got cut off before ever emitting
      // JSON (confirmed live: response was only the model's opening sentence, nothing after).
      // Haiku 4.5 supports up to 64K output tokens, so this was an artificial ceiling, not a real
      // model limit — raised well clear of any realistic combined usage.
      max_tokens: 20000,
      ..._samplingFor(document.getElementById('modelSelect')?.value || HAIKU_DEFAULT),
      system: sys,
      tools: [{ type: 'web_search_20250305', name: 'web_search', max_uses: 3 }],
      messages: [{ role: 'user', content: msg }]
    }, signal);
    // Rate limit headers available via res.headers.get('anthropic-ratelimit-input-tokens-remaining') if needed for debugging
    if (!res.ok) {
      const body = await res.clone().json().catch(() => ({}));
      const msg2 = body?.error?.message || body?.message || '';
      console.error(`API ${res.status} — ${msg2 || JSON.stringify(body?.error || body)}`);
      logLine(`API error ${res.status}${msg2 ? ': ' + msg2 : ''}`, 'filtered');
      if (res.status === 429 && attempt < 2) {
        logLine(`Rate limited, waiting 15s then retrying (attempt ${attempt + 1}/2)...`);
        await new Promise(r => setTimeout(r, 15000));
        return makeCall(sys, msg, attempt + 1);
      }
      if (res.status === 529 && attempt < 5) {
        const waitMs = [30000, 60000, 90000, 120000, 180000][attempt];
        logLine(`Anthropic overloaded, waiting ${waitMs / 1000}s then retrying (attempt ${attempt + 1}/5)...`);
        await new Promise(r => setTimeout(r, waitMs));
        return makeCall(sys, msg, attempt + 1);
      }
      if (res.status === 500 && attempt < 2) {
        const waitMs = [8000, 20000][attempt];
        logLine(`Anthropic internal error, waiting ${waitMs / 1000}s then retrying (attempt ${attempt + 1}/2)...`);
        await new Promise(r => setTimeout(r, waitMs));
        return makeCall(sys, msg, attempt + 1);
      }
    }
    return res;
  };

  // Returns an array on success (possibly empty — a legitimate "no matches" from the model), or
  // null specifically when no JSON could be found at all (truncated/incomplete response) — the
  // caller uses that distinction to retry only the latter, not a genuinely-empty valid response.
  // Normalise the text fields of AI-returned jobs: the model occasionally returns a list or object where a string is
  // expected, and several later steps call string methods on these fields.
  const _sanitizeAiJob = j => {
    if (!j || typeof j !== 'object') return j;
    const out = { ...j };
    for (const k of ['title', 'company', 'location', 'industry', 'type', 'source', 'why', 'score_reason', 'score_flag', 'status', 'status_detail', 'salary_note', 'url', 'description']) {
      const v = out[k];
      if (v == null || typeof v === 'string') continue;
      out[k] = Array.isArray(v) ? v.filter(x => typeof x === 'string').join(', ') : (typeof v === 'number' ? String(v) : '');
    }
    return out;
  };
  const parseJobs = async (res, label) => {
    const r = await _parseJobsRaw(res, label);
    return Array.isArray(r) ? r.filter(j => j && typeof j === 'object').map(_sanitizeAiJob) : r;
  };
  const _parseJobsRaw = async (res, label) => {
    if (!res.ok) { logLine(`Search failed (${res.status})${label ? ': ' + label : ''}`, 'filtered'); return null; }
    const data = await res.json();
    const blockTypes = data.content.map(b => b.type);
    const searchBlocks = data.content.filter(b => b.type === 'tool_use' || b.type === 'server_tool_use' || b.type === 'tool_result' || b.type === 'mcp_tool_use');
    console.log(`[${label}] stop_reason=${data.stop_reason} blocks=${JSON.stringify(blockTypes)} tool_calls=${searchBlocks.length} usage=${JSON.stringify(data.usage)}`);
    data.content.forEach(b => {
      if ((b.type === 'tool_use' || b.type === 'server_tool_use' || b.type === 'mcp_tool_use') && b.input?.query) {
        logLine(`Searched: "${b.input.query}"`, 'done');
      }
    });
    // Why-did-this-come-back-empty diagnostics. An empty/unparseable search used to log only "Got 0
    // listings", with the real reason (tool errors, an early stop, the model refusing) visible only
    // in the browser console — a full scan once returned 5 listings from 21 searches with nothing
    // in the saved log to explain it. The web_search tool reports its own failures INSIDE a 200
    // response (error_code like too_many_requests / max_uses_exceeded), so they never hit the
    // HTTP-error path above.
    const _wsQueries = data.content.filter(b => b.type === 'server_tool_use').map(b => b.input?.query).filter(Boolean);
    const _wsErrors = data.content.filter(b => b.type === 'web_search_tool_result' && b.content && !Array.isArray(b.content) && b.content.error_code).map(b => b.content.error_code);
    const _diag = `web searches run: ${_wsQueries.length}${_wsErrors.length ? ` (tool errors: ${[...new Set(_wsErrors)].join(", ")})` : ""}, stop=${data.stop_reason}${_wsQueries[0] ? `, first query: "${_wsQueries[0].slice(0, 70)}"` : ""}`;
    const text = data.content.filter(b => b.type === 'text').map(b => b.text).join('\n');
    if (!text.trim()) { logLine(`No text response${label ? ' from ' + label : ''}, stop=${data.stop_reason} blocks=${JSON.stringify(blockTypes)}`, 'filtered'); return null; }
    const clean = text.replace(/```json\s*/gi, '').replace(/```\s*/g, '').trim();
    // Try to find a JSON array first
    const s = clean.indexOf('['), e = clean.lastIndexOf(']');
    if (s !== -1 && e !== -1 && e > s) {
      try {
        const jobs = JSON.parse(clean.slice(s, e + 1));
        if (Array.isArray(jobs)) {
          if (jobs.length === 0) console.log(`[${label}] Model returned [] — text: "${clean.slice(0, 300)}"`);
          if (jobs.length === 0) logLine(`Got 0 listings${label ? ' from ' + label : ''} — ${_diag} · model said: "${clean.slice(0, 120).replace(/\s+/g, ' ')}"`, 'warn');
          else logLine(`Got ${jobs.length} listings${label ? ' from ' + label : ''}`, 'done');
          return jobs;
        }
      } catch { /* fall through to object attempt */ }
    }
    // Claude sometimes wraps array in an object like {"jobs": [...]}
    const os = clean.indexOf('{'), oe = clean.lastIndexOf('}');
    if (os !== -1 && oe !== -1) {
      try {
        const obj = JSON.parse(clean.slice(os, oe + 1));
        const arr = obj.jobs || obj.results || obj.listings || obj.data || Object.values(obj).find(Array.isArray);
        if (Array.isArray(arr)) {
          logLine(`Got ${arr.length} listings (unwrapped)${label ? ' from ' + label : ''}`, 'done');
          return arr;
        }
      } catch { /* fall through */ }
    }
    logLine(`No JSON found${label ? ' from ' + label : ''} — ${_diag} · response: "${clean.slice(0, 120).replace(/\s+/g, ' ')}..."`, 'warn');
    return null;
  };

  // Hoisted out of atsFetch (which used to own this exclusively) so the AI-search loop below can
  // feed it too — found via a real example: Waymo, Zoox, Nuro, and Welo all showed up through AI
  // search at some point (real, relevant matches) but were never promoted to permanent tracking,
  // because this mining only ever ran on aggregator-feed text (Remotive/RemoteOK/Jobicy/Himalayas/
  // WWR/HN), never on AI search's own results — and even there, it only recognized BambooHR/
  // Breezy HR URLs, not the far more common Greenhouse/Lever/Ashby. A company AI search finds once
  // has no guarantee of being found again next scan; only the tracked slug list is reliable. This
  // closes both gaps: broader URL patterns, and a mining pass on AI-search results too (see below).
  const _atsDiscovered = { bamboohr: new Map(), breezyhr: new Map(), gh: new Map(), lever: new Map(), ashby: new Map(), rippling: new Map(), gem: new Map(), pinpoint: new Map(), jazzhr: new Map(), ukg: new Map() };
  // Boards whose slug doesn't match the company the search result was attributed to are usually staffing/recruiting agencies
  // posting for clients (lindawernerassociates -> "Facebook/Meta"). Track them, but label them as the board they are, not the
  // client — otherwise every job on the board is mislabelled with one company's name.
  const _normSlug = x => String(x || '').toLowerCase().replace(/[^a-z0-9]/g, '');
  // Only auto-add a board when its slug plausibly belongs to the company the result was attributed to.
  const _slugPlausible = (slug, company) => {
    const a = _normSlug(slug), b = _normSlug(company);
    if (!b || b === 'unknown') return true;
    const w = _normSlug(String(company).split(/[\s\/(,&-]/)[0]);
    return a.includes(b) || b.includes(a) || (w.length >= 3 && a.includes(w)) || (a.length >= 4 && b.includes(a.slice(0, 4)));
  };
  const _boardLabel = slug => { const w = String(slug).replace(/[-_.]+/g, ' ').trim(); return w.charAt(0).toUpperCase() + w.slice(1) + ' (agency board)'; };
  const _discover = (key, slug, company) => {
    _atsDiscovered[key].set(slug, _slugPlausible(slug, company) ? (company || 'Unknown') : _boardLabel(slug));
  };
  function _mineAtsUrls(text, company) {
    if (!text) return;
    for (const m of text.matchAll(/https?:\/\/([a-z0-9][a-z0-9-]{0,40})\.bamboohr\.com\/(?:careers|jobs)/gi))
      if (!_atsDiscovered.bamboohr.has(m[1])) _discover('bamboohr', m[1], company);
    for (const m of text.matchAll(/https?:\/\/([a-z0-9][a-z0-9-]{0,40})\.breezy\.hr\//gi))
      if (!_atsDiscovered.breezyhr.has(m[1])) _discover('breezyhr', m[1], company);
    for (const m of text.matchAll(/https?:\/\/(?:job-?boards?)\.greenhouse\.io\/([a-z0-9][a-z0-9-]{0,60})\//gi))
      if (!_atsDiscovered.gh.has(m[1])) _discover('gh', m[1], company);
    for (const m of text.matchAll(/https?:\/\/jobs\.lever\.co\/([a-z0-9][a-z0-9-]{0,60})\//gi))
      if (!_atsDiscovered.lever.has(m[1]) && m[1] !== 'jobgether') _discover('lever', m[1], company);
    for (const m of text.matchAll(/https?:\/\/jobs\.ashbyhq\.com\/([a-z0-9][a-z0-9-]{0,60})\//gi))
      if (!_atsDiscovered.ashby.has(m[1])) _discover('ashby', m[1], company);
    for (const m of text.matchAll(/https?:\/\/ats\.rippling\.com\/([a-z0-9][a-z0-9-]{0,80})\/jobs/gi))
      if (!_atsDiscovered.rippling.has(m[1])) _discover('rippling', m[1], company);
    for (const m of text.matchAll(/https?:\/\/jobs\.gem\.com\/([a-z0-9][a-z0-9_-]{0,80})(?=[\/?#\s"'<>)]|$)/gi))
      if (!_atsDiscovered.gem.has(m[1])) _discover('gem', m[1], company);
    for (const m of text.matchAll(/https?:\/\/([a-z0-9][a-z0-9-]{0,60})\.pinpointhq\.com\//gi))
      if (!['www', 'workwithus', 'trends', 'help'].includes(m[1]) && !_atsDiscovered.pinpoint.has(m[1])) _discover('pinpoint', m[1], company);
    for (const m of text.matchAll(/https?:\/\/([a-z0-9][a-z0-9-]{0,60})\.applytojob\.com\//gi))
      if (!['www', 'app', 'jobs', 'help'].includes(m[1].toLowerCase()) && !_atsDiscovered.jazzhr.has(m[1])) _discover('jazzhr', m[1], company);
    // A UKG board is named by tenant and board id, which says nothing about the company, so it is only kept with a company name.
    for (const m of text.matchAll(/https?:\/\/recruiting\.ultipro\.com\/([A-Za-z0-9]{3,24})\/JobBoard\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})/gi))
      if (company && company !== 'Unknown' && !_atsDiscovered.ukg.has(m[1] + '/' + m[2])) _atsDiscovered.ukg.set(m[1] + '/' + m[2], company);
  }

  // ── Direct ATS fetch (Greenhouse, Lever, Remotive) ──────────────────────
  const atsFetch = async () => {
    // Role preset drives keyword matching — user-configurable in Profile & Resume config
    const { key: _presetKey, kwRe: _kwRe0 } = getActiveRolePreset();
    // excludeRe: hard drops at the ATS keyword-filter stage (before Haiku scoring).
    // Keep this conservative — it's better to over-include and let Haiku score low than to
    // silently drop a real match. Only exclude roles that are unambiguously wrong:
    //   • engineering roles (SWE, MLE, data eng, infra)
    //   • people-manager roles for engineering/ML/science orgs
    //   • VP / Director / Head of (very senior people management)
    //   • internships — candidate is a 10+ year senior professional, not a fit at any title
    // "Content Manager", "Catalog Manager", "Operations Manager" etc. are NOT excluded here.
    // \bintern(?:ship)?\b (not \bintern\b) — the plain word-boundary version never matches
    // "Internship" (no boundary between "intern" and "ship"), same pitfall fixed elsewhere in
    // scoring this session; used here too so it doesn't just fail to match this exclusion silently.
    // (?:recommendation|search|ranking).{0,10}eng only catches that word order ("Recommendation
    // Engineer") — many real titles reverse it ("Staff Engineer - Recommendations", "Senior
    // Engineer, Search"), found via a real example (VRChat's "Staff Engineer - Recommendations"
    // slipping through this filter entirely and scoring 92 before the fix in normalizeJobScore).
    // \b(staff|senior|principal|sr\.?|lead|associate)\s+engineer\b below catches that reversed
    // form directly regardless of what domain word follows the title.
    const _excludeRe0 = TUNED ? /software.eng|machine.learn.eng|ml.eng|data.eng|backend|frontend|full.?stack|platform.eng|infrastructure|devops|site.reliab|research.sci|applied.sci|research.eng|ux.res|user.res|architect|swe\b|sde\b|mle\b|part.?time|\bpt\b.{0,6}(role|job|position)|\(part|\bqa\b.{0,10}eng|test.{0,6}eng|automation.eng|systems.eng|reliability.eng|(?:recommendation|search|ranking).{0,10}eng|eng.{0,15}(?:recommendation|search|ranking)|\b(staff|senior|principal|sr\.?|lead|associate)\s+engineer\b(?!.{0,20}quality)|\bsdet\b|(?:product|software|hardware|platform|mobile|web|game|security|network|cloud|performance|load|release|field)\s+quality\s+eng|machine[\s-]?learning\s+manager|data[\s-]?science\s+manager|applied[\s-]?science\s+manager|\bml\s+manager\b|\bengineering\s+manager\b|\bvp\b|vice.president|\bdefense\b|\bhomeland\b|\bpublic[\s-]sector\b|\bgovernment\b|\bfederal\s+(agency|contractor|government)\b|\bclearance\b|\bdod\b|\bclinical\b|\bmedical\s+(record|cod|billing|terminol)|\behr\b|\bemr\b|\bpharmaco|\bintern(?:ship)?\b|supplier\s+quality|manufactur|\bmechanical\b|\belectrical\s+eng|\bsilicon\b|\basic\b|\bwafer|semiconductor|\bpcb\b|firmware|embedded\s+(software|systems|linux|firmware|eng)|\brtl\b|\banalog\b|\boptical\b|\bthermal\b|supply\s+chain|procurement|\bwarehouse|\blogistics\b|\bfacilities\b|financial\s+analyst|revenue\s+analyst|sales\s+(compensation|operations|enablement)|executive\s+assistant|\bpayroll\b|\baccountant\b|(call|contact)\s+cent(er|re)|people\s+(operations|partner|business\s+partner|ops)|human\s+resources|\bhr\b|talent\s+(acquisition|partner|management)|\brecruit(er|ing|ment)\b/i : buildExcludeRe();
    // A title the user added themselves is wanted even if a built-in exclusion word ("architect", "engineer") is in it.
    const excludeRe = { test: str => !_isUserTitle(str) && _excludeRe0.test(str) };
    const kwRe = _skipRecorder(_kwRe0, excludeRe); // counts skipped titles for "Find titles I'm missing"
    const nowLabel = new Date().toLocaleDateString('en-US', { month: 'short', year: 'numeric' });

    // Location filter — shared across all ATS fetchers (_LOC_UKEU imported from location-data.js)
    // Compute once per search run — called from 5+ ATS fetch paths, building a RegExp each time was wasteful
    const _buildLocRe = (() => { const re = getRegion().ukeu ? new RegExp(_LOC_NONUS, 'i') : new RegExp(_LOC_NONUS + '|' + _LOC_UKEU, 'i'); return () => re; })();

    // Merge in any user-added custom slugs (must be after all three arrays are declared)
    const _csDefaults = '{"gh":[],"lever":[],"ashby":[],"workable":[],"teamtailor":[],"recruitee":[],"sr":[]}';
    const customSlugs = JSON.parse(localStorage.getItem('jf_custom_slugs') || _csDefaults);
    for (const k of Object.keys(customSlugs)) if (Array.isArray(customSlugs[k]) && k !== 'workday') customSlugs[k] = customSlugs[k].map(e => (Array.isArray(e) && typeof e[1] === 'string' && !/agency board\)$/.test(e[0] || '') && !_slugPlausible(e[1], e[0]) && /associates|staffing|recruit|talent|search|partners$|solutions$/i.test(e[1])) ? [_boardLabel(e[1]), ...e.slice(1)] : e);
    if (!customSlugs.workable) customSlugs.workable = [];
    if (!customSlugs.teamtailor) customSlugs.teamtailor = [];
    if (!customSlugs.recruitee) customSlugs.recruitee = [];
    if (!customSlugs.sr) customSlugs.sr = [];
    if (!customSlugs.workday) customSlugs.workday = [];
    customSlugs.gh.forEach(([n,s,i]) => { if (!ghSlugs.some(([,x]) => x===s)) ghSlugs.push(i ? [n,s,i] : [n,s]); });
    customSlugs.lever.forEach(([n,s,i]) => { if (!levSlugs.some(([,x]) => x===s)) levSlugs.push(i ? [n,s,i] : [n,s]); });
    customSlugs.ashby.forEach(([n,s,i]) => { if (!ashbySlugs.some(([,x]) => x===s)) ashbySlugs.push(i ? [n,s,i] : [n,s]); });
    customSlugs.workable.forEach(([n,s]) => { if (!workableSlugs.some(([,x]) => x===s)) workableSlugs.push([n,s]); });
    customSlugs.teamtailor.forEach(([n,s]) => { if (!teamtailorSlugs.some(([,x]) => x===s)) teamtailorSlugs.push([n,s]); });
    customSlugs.recruitee.forEach(([n,s]) => { if (!recruiteeSlugs.some(([,x]) => x===s)) recruiteeSlugs.push([n,s]); });
    customSlugs.sr.forEach(([n,s]) => { if (!srSlugs.some(([,x]) => x===s)) srSlugs.push([n,s]); });
    customSlugs.workday.forEach(([n,t,b,w]) => { if (!workdaySlugs.some(([,x,y]) => x===t&&y===b)) workdaySlugs.push([n,t,b,w||5]); });
    GENERIC_ATS.forEach(a => {
      if (!customSlugs[a.key]) customSlugs[a.key] = [];
      const arr = a.getSlugs();
      customSlugs[a.key].forEach(([n,s]) => { if (!arr.some(([,x]) => x===s)) arr.push([n,s]); });
    });

    // Auto-discovery: mine aggregator job URLs for slugs we don't know about yet — _atsDiscovered
    // and _mineAtsUrls are now hoisted above (outside atsFetch) so the AI-search loop can feed the
    // same discovery map too, not just aggregator fetches.

    // Load cached dead slugs and filter before fetching to avoid known-404 requests.
    // Entries used to be permanent until manually cleared — but Workday 403/422 and generic-ATS
    // 403 are often temporary blocks, and companies also re-open boards, so a slug marked dead
    // once was skipped forever (32 companies in one real scan). The whole list is now wiped every
    // 14 days so everything gets a fresh check; re-checking costs a few dozen free HTTP calls.
    const _DEAD_TTL_MS = 14 * 86400000;
    const _deadTs = parseInt(localStorage.getItem('jf_dead_slugs_ts') || '0');
    if (!_deadTs || Date.now() - _deadTs > _DEAD_TTL_MS) {
      if (localStorage.getItem('jf_dead_slugs')) logLine('Re-checking previously dead slugs (14-day refresh)', 'filtered');
      localStorage.removeItem('jf_dead_slugs');
      localStorage.setItem('jf_dead_slugs_ts', String(Date.now()));
    }
    const _deadStore = JSON.parse(localStorage.getItem('jf_dead_slugs') || '{"gh":[],"lever":[],"ashby":[],"workday":[],"bamboohr":[],"breezyhr":[],"personio":[]}');
    const _deadGh = new Set(_deadStore.gh || []);
    const _deadLev = new Set(_deadStore.lever || []);
    const _deadAshby = new Set(_deadStore.ashby || []);
    const _deadWd = new Set(_deadStore.workday || []);
    const _deadPersonio = new Set(_deadStore.personio || []);
    const _newDeadGh = new Set(), _newDeadLev = new Set(), _newDeadAshby = new Set(), _newDeadWd = new Set(), _newDeadPersonio = new Set();
    const _retired = new Set(_healGet('jf_retired_boards', []));
    const _ghFetch = filterSlugsByIndustry(ghSlugs).filter(([, s]) => !_deadGh.has(s) && !_retired.has('gh:' + s));
    const _levFetch = filterSlugsByIndustry(levSlugs).filter(([, s]) => !_deadLev.has(s) && !_retired.has('lever:' + s));
    const _ashbyFetch = filterSlugsByIndustry(ashbySlugs).filter(([, s]) => !_deadAshby.has(s) && !_retired.has('ashby:' + s));
    // Generic ATS dead slug sets and fetch lists — derived from GENERIC_ATS registry
    const _gDead    = Object.fromEntries(GENERIC_ATS.map(a => [a.key, new Set(_deadStore[a.key] || [])]));
    const _gNewDead = Object.fromEntries(GENERIC_ATS.map(a => [a.key, new Set()]));
    const _gFetch   = Object.fromEntries(GENERIC_ATS.map(a => [a.key, filterSlugsByIndustry(a.getSlugs()).filter(([, s]) => !_gDead[a.key].has(s))]));
    const _gOk      = Object.fromEntries(GENERIC_ATS.map(a => [a.key, 0]));

    // ── Company job boards ──────────────────────────────────────────────────
    // Every reader below goes through _readBoards and uses the same keyword, place and record helpers, so a fix
    // made here reaches every board. Each reader holds only what is particular to that system.
    const _wanted = title => kwRe.test(title) && !excludeRe.test(title);
    // Remote, anywhere, just "United States", or not stated: could be done from anywhere.
    const _openPlace = place => {
      const p = (place || '').trim();
      return !p || /remote|anywhere|worldwide/i.test(p) || /^(united\s+states(\s+of\s+america)?|usa?|north\s+america)$/i.test(p);
    };
    const _reachable = place => _openPlace(place) || getHomeRe().test((place || '').trim());
    // The fields every listing read straight from a company board has.
    const _listing = (ats, company, fields) => ({
      _raw: true, company, ...fields,
      status: 'open', status_detail: `Active on ${ats} as of ${nowLabel}`, url_verified: true, score: 0,
    });
    const _payIn = text => {
      const sal = parseSalaryFromText(text);
      return sal.salary_min ? sal : {};
    };
    const _proxyUrl = (route, slug) => `${BACKEND}/proxy/${route}?slug=${encodeURIComponent(slug)}`;
    // Reads every board in `slugs` at once. A board that fails is noted in `failed` and yields nothing, so one board
    // can't sink the rest. `gone(response, entry)` returns true for a board that no longer exists (and remembers it).
    // Six boards at a time, which is what the browser sends to the backend at once. Starting them all together left most
    // waiting in line with their time limit already running, so a slow connection wrote healthy boards off unasked.
    const _BOARDS_AT_ONCE = 6;
    const _inTurn = async (list, fn) => {
      const out = new Array(list.length);
      let next = 0;
      await Promise.all(Array.from({ length: Math.min(_BOARDS_AT_ONCE, list.length) }, async () => { while (next < list.length) { const i = next++; out[i] = await fn(list[i]); } }));
      return out;
    };
    const _readBoards = async (slugs, { request, read, failed, gone }) => (await _inTurn(slugs, async entry => {
      try {
        // A board that never answers is given up on after 75s (the backend itself gives up at 45s), so one stuck board can't hold the scan.
        let timer;
        const work = (async () => {
          const r = await request(entry);
          if (gone?.(r, entry)) return [];
          if (!r.ok) { failed.push(`${entry[0]} (${r.status})`); _failedBoards.add(entry[0]); return []; }
          return await read(r, entry);
        })();
        work.catch(() => {});
        return await Promise.race([work, new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('timed out')), 75000); })]).finally(() => clearTimeout(timer));
      } catch (e) { if (e?.name !== 'AbortError') { failed.push(`${entry[0]} (${e?.message || 'error'})`); _failedBoards.add(entry[0]); } return []; }
    })).flat();
    const _firstFew = (list, n) => list.slice(0, n).join(', ') + (list.length > n ? '…' : '');
    const _logResponded = (label, ok, asked, matches, failed) => {
      _scanHealth.push({ label, ok, asked });
      logLine(`${label}: ${ok}/${asked} boards responded · ${matches} keyword matches${failed.length ? ` · ${failed.length} failed: ${_firstFew(failed, 5)}` : ''}`, ok === 0 ? 'warn' : 'done');
    };
    // Greenhouse, Lever and Ashby also report boards that have jobs but none matching, so that is visible rather than silent.
    // `stats` holds [board, jobsOnBoard, passedKeywordFilter].
    const _logRead = (label, stats, failed) => {
      _scanHealth.push({ label, ok: stats.length, asked: stats.length + failed.length });
      if (failed.length) logLine(`${label}: ${failed.length} board${failed.length > 1 ? 's' : ''} failed to fetch: ${_firstFew(failed, 8)}`, 'filtered');
      const tot = stats.reduce((a, s) => a + s[1], 0), kw = stats.reduce((a, s) => a + s[2], 0);
      const idle = stats.filter(s => s[1] > 0 && s[2] === 0);
      logLine(`${label}: ${stats.length} boards read, ${tot} jobs listed, ${kw} matched keywords; ${idle.length} board${idle.length === 1 ? '' : 's'} had jobs but no keyword match${idle.length ? ' (' + _firstFew(idle.map(s => `${s[0]} ${s[1]}`), 6) + ')' : ''}`, 'filtered');
    };
    const _matching = (stats, name, all, titleOf, postedOf) => {
      const kept = all.filter(j => _wanted(titleOf(j)));
      const cut = Date.now() - 30 * 86400000;
      const recent = postedOf ? all.filter(j => { const t = new Date(postedOf(j)).getTime(); return t > cut && t <= Date.now() + 86400000; }).length : null;
      stats.push([name, all.length, kept.length, recent]);
      return kept;
    };

    // Greenhouse — the list has no descriptions; they are fetched per job further down.
    const _ghFailed = [], _ghStats = [];
    const _readGreenhouse = slugs => _readBoards(slugs, {
      failed: _ghFailed,
      request: ([, slug]) => fetch(_proxyUrl('gh', slug), { signal }),
      gone: (r, [, slug]) => r.status === 404 && !!_newDeadGh.add(slug),
      read: async (r, [name, slug, ind]) => {
        const all = (await r.json()).jobs || [];
        return _matching(_ghStats, name, all, j => j.title, j => j.first_published)
          .filter(j => !_buildLocRe().test((j.location?.name || '').toLowerCase()))
          .filter(j => _reachable(j.location?.name))
          .map(j => {
            const ghLoc = j.location?.name || '';
            const ghIsRemote = /remote/i.test(ghLoc);
            return _listing('Greenhouse', name, {
              _ghSlug: slug, _ghId: j.id,
              title: j.title, location: ghLoc,
              // GH has no workplaceType field — flag non-remote so Haiku re-checks city/onsite signals
              location_unverified: !ghIsRemote,
              // Original ATS location, so loadCache can detect city-based misreads after Haiku writes "Remote"
              _atsLocation: ghIsRemote ? undefined : ghLoc,
              url: j.absolute_url || '', source: 'Greenhouse Direct', type: 'Full-time',
              posted_at: j.first_published || j.created_at || j.updated_at || null,
              _slugIndustry: ind || null,
            });
          });
      },
    });
    const rawGH = await _readGreenhouse(_ghFetch);
    _logRead('Greenhouse', _ghStats, _ghFailed);

    // Lever — descriptions come with the list.
    const _levFailed = [], _levStats = [];
    const _readLever = slugs => _readBoards(slugs, {
      failed: _levFailed,
      request: ([, slug]) => fetch(_proxyUrl('lever', slug), { signal }),
      gone: (r, [, slug]) => r.status === 404 && !!_newDeadLev.add(slug),
      read: async (r, [name, , ind]) => {
        const d = await r.json();
        return _matching(_levStats, name, Array.isArray(d) ? d : [], j => j.text, j => j.createdAt)
          .filter(j => {
            const t = getEmpTypes();
            const commit = (j.categories?.commitment || '').toLowerCase();
            if (/part.?time/i.test(commit)) return t.part;
            if (/\b(contract(or)?|freelanc\w*|temp|service.provider)\b/i.test(commit)) return t.contract;
            if (/internship/i.test(commit)) return false; // always drop internships
            return t.full;
          })
          // Lever gives an authoritative country, which catches "remote" roles that are really in another country.
          .filter(j => !j.country || /^(us|usa)$/i.test(j.country))
          .filter(j => {
            const wt = (j.workplaceType || '').toLowerCase();
            return wt === 'remote' || !wt || _reachable(j.categories?.location);
          })
          .map(j => {
            const wt = (j.workplaceType || '').toLowerCase();
            const catLoc = (j.categories?.location || '').trim();
            // workplaceType is more reliable than categories.location for remote/onsite
            const location = wt === 'remote' ? (catLoc && !/^remote/i.test(catLoc) ? `Remote – ${catLoc}` : 'Remote')
              : wt === 'hybrid' ? (catLoc ? `Hybrid – ${catLoc}` : 'Hybrid')
              : wt === 'onsite' ? (catLoc || 'On-site')
              : catLoc;
            // Requirements and pay often live in the extra "lists" sections, not the main description.
            const lists = (Array.isArray(j.lists) ? j.lists : []).map(l => stripHtml(l.content || l.text || '')).join(' ');
            const fullText = (stripHtml(j.description) + ' ' + lists).replace(/\s+/g, ' ').trim();
            const _lp = j.salaryRange ? structuredPay(j.salaryRange.min, j.salaryRange.max, j.salaryRange.interval, j.salaryRange.currency) : null;
            const sal = _lp || parseSalaryFromText(fullText);
            return _listing('Lever', name, {
              title: j.text, location,
              location_unverified: wt !== 'remote',
              _atsLocation: wt === 'remote' ? undefined : catLoc || undefined,
              url: j.hostedUrl || j.applyUrl || '', source: 'Lever Direct', type: 'Full-time',
              description: fullText.slice(0, DESC_MAX),
              salary_min: sal.salary_min || null, salary_max: sal.salary_max || null, salary_note: sal.salary_note || null,
              posted_at: j.createdAt ? new Date(j.createdAt).toISOString() : null,
              _slugIndustry: ind || null,
            });
          });
      },
    });
    const rawLev = await _readLever(_levFetch);
    _logRead('Lever', _levStats, _levFailed);

    // Ashby
    const _ashbyFailed = [], _ashbyStats = [];
    const _readAshby = slugs => _readBoards(slugs, {
      failed: _ashbyFailed,
      request: ([, slug]) => fetch(_proxyUrl('ashby', slug), { signal }),
      gone: (r, [, slug]) => r.status === 404 && !!_newDeadAshby.add(slug),
      read: async (r, [name0, slug, ind]) => {
        const d = await r.json();
        // A board found by its ID carries no company name, so use the one the board itself gives.
        const name = d.boardName && (/agency board\)$/.test(name0) || name0.toLowerCase().replace(/[^a-f0-9]/g, '') === slug.toLowerCase().replace(/[^a-f0-9]/g, '')) ? d.boardName : name0;
        return _matching(_ashbyStats, name, d.jobBoard?.jobs || d.jobs || [], j => j.title, j => j.publishedAt)
          .filter(j => {
            const t = getEmpTypes();
            const et = (j.employmentType || '').toLowerCase();
            return et === 'parttime' ? t.part : et === 'contractor' ? t.contract : t.full;
          })
          // Ashby's isRemote is true for Hybrid as well as Remote, so it can't be trusted alone.
          .filter(j => !_buildLocRe().test(j.location || ''))
          .filter(j => (j.isRemote && j.workplaceType !== 'Hybrid') || _reachable(j.location))
          .map(j => {
            const loc = (j.location || '').trim();
            const isTrueRemote = j.isRemote && j.workplaceType !== 'Hybrid';
            // Remote with no real city is self-reported; the description may say otherwise, so flag it for re-checking.
            const generic = !loc || /^(remote|anywhere|worldwide|united states( of america)?|usa?)$/i.test(loc);
            const text = j.descriptionPlain ? j.descriptionPlain.replace(/\s+/g, ' ').trim() : stripHtml(j.descriptionHtml);
            const _ap = ashbyPay(j.compensation);
            const structMin = _ap?.salary_min || j.compensation?.min || j.compensation?.minValue || j.compensationBands?.[0]?.lower || null;
            const structMax = _ap?.salary_max || j.compensation?.max || j.compensation?.maxValue || j.compensationBands?.[0]?.upper || null;
            const sal = structMin ? {} : parseSalaryFromText(text);
            return _listing('Ashby', name, {
              title: j.title,
              // "Hybrid" isn't in Ashby's location string; add it so location scoring sees it.
              location: isTrueRemote ? (generic ? 'Remote' : loc) : (loc ? `${loc}${j.workplaceType === 'Hybrid' ? ' (Hybrid)' : ''}` : 'Unknown'),
              location_unverified: isTrueRemote && generic,
              url: j.jobUrl || (j.applyUrl ? j.applyUrl.replace(/\/application$/, '') : ''), source: 'Ashby Direct', type: 'Full-time',
              posted_at: j.publishedAt || null,
              description: text.slice(0, DESC_MAX),
              salary_min: structMin || sal.salary_min || null,
              salary_max: structMax || sal.salary_max || null,
              salary_note: (structMin || sal.salary_min) ? 'listed in posting' : null,
              _slugIndustry: ind || null,
            });
          });
      },
    });
    const rawAshby = await _readAshby(_ashbyFetch);
    _logRead('Ashby', _ashbyStats, _ashbyFailed);

    // Workable — read through the local proxy (the browser is blocked from apply.workable.com), using Workable's
    // widget API. Scanned every time.
    let _workableOk = 0;
    const _workableFailed = [];
    // Workable lets ~20 boards through per scan before it rate-limits the rest. Ask first for the boards it
    // answered longest ago, so the cut-off falls on different boards each scan instead of the same 34 every time.
    const _wkLast = LS.get('jf_wk_last') || {};
    const _workableFetch = filterSlugsByIndustry(workableSlugs).sort((a, b) => (_wkLast[a[1]] || 0) - (_wkLast[b[1]] || 0));
    const rawWorkable = await _readBoards(_workableFetch, {
      failed: _workableFailed,
      request: ([, slug]) => fetch(_proxyUrl('workable', slug), { method: 'GET', signal, headers: { 'Accept': 'application/json' } }),
      read: async (r, [name, slug, ind]) => {
        _workableOk++;
        if (r.headers.get('X-Cache') !== 'STALE-LASTGOOD') { _wkLast[slug] = Date.now(); LS.set('jf_wk_last', _wkLast); }
        return ((await r.json()).results || [])
          .filter(j => _wanted(j.title))
          .filter(j => empTypeAllowsJob({ type: (j.employment_type || '').replace(/_/g, ' ') }))
          .filter(j => !_buildLocRe().test((j.location?.location || j.location?.city || '').toLowerCase()))
          .filter(j => /telecommut|remote|anywhere/i.test(j.location?.location_type || '') || _reachable(j.location?.location || j.location?.city))
          .map(j => {
            const remote = /telecommut|remote|anywhere/i.test(j.location?.location_type || '');
            const et = (j.employment_type || '').toLowerCase();
            return _listing('Workable', name, {
              title: j.title,
              location: (j.location?.location || '').trim() || (remote ? 'Remote' : 'Unknown'),
              url: `https://apply.workable.com/${slug}/j/${j.shortcode}/`,
              source: 'Workable Direct',
              type: et.includes('part') ? 'Part-time' : /contract|freelanc|temp/.test(et) ? 'Contract' : 'Full-time',
              _wkSlug: slug, _shortcode: j.shortcode, posted_at: j.published_on || j.created_at || null,
              description: stripHtml(j.description || '').replace(/\s+/g, ' ').trim().slice(0, DESC_MAX),
              salary_min: null, salary_max: null, salary_note: null,
              _slugIndustry: ind || null,
            });
          });
      },
    });
    if (_workableFetch.length) _logResponded('Workable', _workableOk, _workableFetch.length, rawWorkable.length, _workableFailed);

    // Fetch Workable job descriptions in parallel (list API omits body — detail endpoint required)
    if (rawWorkable.length) {
      await Promise.allSettled(rawWorkable.map(async j => {
        try {
          if (!j._wkSlug || !j._shortcode) return;
          if (j.description) { // already supplied by the widget API — just pull salary from it
            if (!j.salary_min) { const sal0 = parseSalaryFromText(j.description); if (sal0.salary_min) { j.salary_min = sal0.salary_min; j.salary_max = sal0.salary_max; j.salary_note = sal0.salary_note; } }
            return;
          }
          const r = await fetch(`${BACKEND}/proxy/workable-detail?slug=${encodeURIComponent(j._wkSlug)}&shortcode=${encodeURIComponent(j._shortcode)}`, { signal });
          if (!r.ok) return;
          const d = await r.json();
          const fullText = stripHtml(d.description || '').replace(/\s+/g, ' ').trim();
          if (fullText) {
            j.description = fullText.slice(0, DESC_MAX);
            if (!j.salary_min) {
              const sal = parseSalaryFromText(fullText);
              if (sal.salary_min) { j.salary_min = sal.salary_min; j.salary_max = sal.salary_max; j.salary_note = sal.salary_note; }
            }
          }
        } catch {}
      }));
    }

    // Teamtailor — popular in Scandinavia and broader Europe
    let _teamtailorOk = 0;
    const _teamtailorFailed = [];
    const _teamtailorFetch = filterSlugsByIndustry(teamtailorSlugs);
    const rawTeamtailor = await _readBoards(_teamtailorFetch, {
      failed: _teamtailorFailed,
      // jobs.rss, not jobs.json: the JSON feed sends no CORS header, so the browser can't read it.
      request: ([, slug]) => fetch(`https://${encodeURIComponent(slug)}.teamtailor.com/jobs.rss`, { signal }),
      read: async (r, [name, slug, ind]) => {
        _teamtailorOk++;
        const xml = new DOMParser().parseFromString(await r.text(), 'text/xml');
        return [...xml.getElementsByTagName('item')].map(it => {
          const g = tag => it.getElementsByTagName(tag)[0]?.textContent?.trim() || '';
          const isRemote = /remote|fully/i.test(g('remoteStatus'));
          return {
            title: g('title'), body: g('description'), id: g('guid'), link: g('link'),
            posted_at: g('pubDate') ? new Date(g('pubDate')).toJSON() : null,
            location: (isRemote ? 'Remote' : [g('tt:city'), g('tt:country')].filter(Boolean).join(', ')).trim(),
          };
        })
          .filter(j => _wanted(j.title))
          .filter(j => !_buildLocRe().test(j.location.toLowerCase()))
          .filter(j => _reachable(j.location))
          .map(j => _listing('Teamtailor', name, {
            title: j.title, location: j.location || 'Unknown',
            url: j.link || `https://${slug}.teamtailor.com/jobs/${j.id}`,
            source: 'Teamtailor Direct', type: 'Full-time', posted_at: j.posted_at,
            description: j.body ? stripHtml(j.body).replace(/\s+/g, ' ').trim().slice(0, DESC_MAX) : '',
            salary_min: null, salary_max: null, salary_note: null,
            _slugIndustry: ind || null,
          }));
      },
    });
    if (_teamtailorFetch.length) _logResponded('Teamtailor', _teamtailorOk, _teamtailorFetch.length, rawTeamtailor.length, _teamtailorFailed);

    // Recruitee — EU-native ATS, popular in the Netherlands, Germany and broader EU
    let _recruiteeOk = 0;
    const _recruiteeFailed = [];
    const _recruiteeFetch = filterSlugsByIndustry(recruiteeSlugs);
    const rawRecruitee = await _readBoards(_recruiteeFetch, {
      failed: _recruiteeFailed,
      request: ([, slug]) => fetch(`https://${encodeURIComponent(slug)}.recruitee.com/api/v2/vacancies`, { signal }),
      read: async (r, [name, slug, ind]) => {
        _recruiteeOk++;
        return ((await r.json()).vacancies || [])
          .filter(j => _wanted(j.title))
          .filter(j => empTypeAllowsJob({ type: j.kind || '' }))
          .filter(j => !_buildLocRe().test(((j.city || '') + ' ' + (j.country || '')).toLowerCase()))
          .filter(j => j.remote || _reachable(j.city))
          .map(j => {
            const k = (j.kind || '').toLowerCase();
            return _listing('Recruitee', name, {
              title: j.title,
              location: j.remote ? 'Remote' : [j.city, j.country].filter(Boolean).join(', ') || 'Unknown',
              url: j.careers_url || `https://${slug}.recruitee.com/o/${j.slug || j.id}`,
              source: 'Recruitee Direct',
              type: k.includes('part') ? 'Part-time' : /contract|freelanc|temp/.test(k) ? 'Contract' : 'Full-time',
              description: stripHtml(j.description).slice(0, DESC_MAX),
              salary_min: null, salary_max: null, salary_note: null,
              _slugIndustry: ind || null,
            });
          });
      },
    });
    if (_recruiteeFetch.length) _logResponded('Recruitee', _recruiteeOk, _recruiteeFetch.length, rawRecruitee.length, _recruiteeFailed);

    // SmartRecruiters — company ID as found in jobs.smartrecruiters.com/{companyId}/...
    let _srOk = 0;
    const _srFailed = [];
    const _srFetch = filterSlugsByIndustry(srSlugs);
    const _srPage = (companyId, offset) => fetch(`https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(companyId)}/postings?limit=100&offset=${offset}`, { signal });
    const rawSR = await _readBoards(_srFetch, {
      failed: _srFailed,
      request: ([, companyId]) => _srPage(companyId, 0),
      read: async (r, [name, companyId, ind]) => {
        _srOk++;
        const d = await r.json();
        const jobs = d.content || [];
        // 100 per page; big boards (NielsenIQ lists 400+) were cut off at the first one.
        for (let offset = 100; offset < Math.min(d.totalFound || 0, 1000); offset += 100) {
          const next = await _srPage(companyId, offset);
          if (!next.ok) break;
          jobs.push(...((await next.json()).content || []));
        }
        const empType = j => (j.typeOfEmployment?.id || '').toLowerCase();
        const isRemote = j => j.location?.remote === true || /remote/i.test(j.location?.city || '') || /remote/i.test(j.location?.address || '');
        const kind = j => /^part-?time$/.test(empType(j)) ? 'part' : /contract|freelanc|temp/.test(empType(j)) ? 'contract' : 'full';
        return jobs
          .filter(j => _wanted(j.name))
          .filter(j => getEmpTypes()[kind(j)])
          .filter(j => !_buildLocRe().test(`${j.location?.city || ''} ${j.location?.region || ''} ${j.location?.country || ''}`.toLowerCase()))
          .filter(j => isRemote(j) || _reachable(j.location?.city))
          .map(j => _listing('SmartRecruiters', name, {
            title: j.name,
            location: isRemote(j) ? 'Remote' : [(j.location?.city || '').trim(), (j.location?.region || '').trim()].filter(Boolean).join(', ') || 'Unknown',
            url: `https://jobs.smartrecruiters.com/${encodeURIComponent(companyId)}/${j.id}`,
            source: 'SmartRecruiters Direct', type: { part: 'Part-time', contract: 'Contract', full: 'Full-time' }[kind(j)],
            _srCompanyId: companyId, _srPostingId: j.id,
            description: '', salary_min: null, salary_max: null, salary_note: null,
            posted_at: j.releasedDate || null,
            _slugIndustry: ind || null,
          }));
      },
    });
    if (_srFetch.length) _logResponded('SmartRecruiters', _srOk, _srFetch.length, rawSR.length, _srFailed);

    // Personio — European ATS with public XML feeds. 3rd slug element = TLD ('com', otherwise 'de').
    // A deprovisioned board redirects to Personio's marketing site instead of returning 404; redirect:'manual'
    // makes that visible so it can be remembered as gone rather than failing on every scan.
    let _personioOk = 0;
    const _personioFailed = [];
    const _personiFetch = filterSlugsByIndustry(personiSlugs).filter(([, s]) => !_deadPersonio.has(s));
    const _personioHost = (slug, tld) => `https://${slug}.jobs.personio.${tld === 'com' ? 'com' : 'de'}`;
    const rawPersonio = await _readBoards(_personiFetch, {
      failed: _personioFailed,
      request: ([, slug, tld]) => fetch(`${_personioHost(slug, tld)}/xml`, { signal, redirect: 'manual' }),
      // Browsers hide a manual redirect as type 'opaqueredirect'; other fetch implementations show the 3xx.
      gone: (r, [, slug]) => (r.type === 'opaqueredirect' || (r.status >= 300 && r.status < 400)) && !!_newDeadPersonio.add(slug),
      read: async (r, [name, slug, tld]) => {
        _personioOk++;
        const xml = new DOMParser().parseFromString(await r.text(), 'text/xml');
        return [...xml.querySelectorAll('position')].flatMap(pos => {
          const field = tag => pos.querySelector(tag)?.textContent?.trim() || '';
          const title = field('name');
          if (!title || !_wanted(title)) return [];
          // The id is a child element, not an attribute.
          const jobId = field('id') || pos.getAttribute('id') || '';
          const descHtml = [...pos.querySelectorAll('jobDescriptions > jobDescription')].map(d => (d.querySelector('name')?.textContent?.trim() || '') + ' ' + (d.querySelector('value')?.textContent?.trim() || '')).join(' ').trim();
          const description = stripHtml(descHtml).replace(/\s+/g, ' ').trim().slice(0, DESC_MAX);
          return [_listing('Personio', name, {
            title, location: field('office') || 'Europe', department: field('department'),
            url: `${_personioHost(slug, tld)}/job/${jobId}`, source: 'Personio', type: 'Full-time',
            description, ..._payIn(description), posted_at: field('createdAt') || null,
          })];
        });
      },
    });
    if (_personiFetch.length) _logResponded('Personio', _personioOk, _personiFetch.length, rawPersonio.length, _personioFailed);

    // Workday — enterprise ATS used by major media/entertainment/publishing companies.
    // Slug format: [name, tenant, board, wdNum=5]
    // POST https://{tenant}.wd{wdNum}.myworkdayjobs.com/wday/cxs/{tenant}/{board}/jobs
    let _wdOk = 0, _wdRaw = 0, _wdErr = '';
    const _wdFetch = filterSlugsByIndustry(workdaySlugs).filter(([, t, b]) => !_deadWd.has(`${t}/${b}`));
    const rawWorkday = (_wdFetch.length === 0) ? [] : (await Promise.allSettled(
      _wdFetch.map(async ([name, tenant, board, wdNum = 5]) => {
        const base = `https://${tenant}.wd${wdNum}.myworkdayjobs.com`;
        const WD_LIMIT = 20; // Workday max page size
        const WD_PAGES = 3;  // max pages per company
        const WD_SEARCH_TERMS = ['quality', 'content', 'data analyst', 'insights', 'trust safety', 'evaluation', 'taxonomy', 'curation', 'personalization', 'product analyst'];
        const matched = [];
        const seenWd = new Set();
        let bigTotal = 0;
        const consume = postings => {
          let pageMatches = 0;
          for (const job of postings) {
              if (job.externalPath && seenWd.has(job.externalPath)) continue;
              const title = (job.title || '').trim();
              if (!title || !kwRe.test(title) || excludeRe.test(title)) continue;
              // Workday's CXS jobPostings API returns externalPath as bare "/job/City/Title_R12345"
              // with no locale/board prefix -- the real career-site URL needs "/en-US/{board}"
              // prepended, or it 404s. Confirmed live against Snap ("/job/..." alone 404s,
              // "/en-US/snap/job/..." returns 200) and Disney (same pattern) -- this was broken
              // for every Workday company, not just one.
              const url = job.externalPath ? `${base}/en-US/${board}${job.externalPath}` : `${base}/en-US/${board}`;
              const loc = (job.locationsText || '').trim() || 'USA';
              const description = stripHtml(job.jobDescription || '').replace(/\s+/g, ' ').trim().slice(0, DESC_MAX);
              if (job.externalPath) seenWd.add(job.externalPath);
              matched.push({
                _raw: true, title, company: name, location: loc,
                url, source: 'Workday', type: 'Full-time',
                _wd: job.externalPath ? { tenant, board, wdNum, path: job.externalPath } : null,
                description,
                ...(() => { const s = parseSalaryFromText(description); return s.salary_min ? s : {}; })(),
                posted_at: null, status: 'open',
                status_detail: `Active on Workday as of ${nowLabel}`,
                url_verified: true, score: 0
              });
            pageMatches++;
          }
          return pageMatches;
        };
        try {
          for (let page = 0; page < WD_PAGES; page++) {
            const r = await fetch(`${BACKEND}/proxy/workday?tenant=${tenant}&board=${encodeURIComponent(board)}&wdNum=${wdNum}`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ limit: WD_LIMIT, offset: page * WD_LIMIT, searchText: '' }),
              signal
            });
            if (!r.ok) {
              // 403/422 = board genuinely gone; cache it so we skip next scan
              if ((r.status === 403 || r.status === 422) && page === 0) _newDeadWd.add(`${tenant}/${board}`);
              _wdErr = _wdErr || `HTTP ${r.status} (${name})`;
              if (!((r.status === 403 || r.status === 422) && page === 0)) _failedBoards.add(name);
              break;
            }
            const data = await r.json();
            if (page === 0) { _wdOk++; bigTotal = data.total || 0; }
            const postings = data.jobPostings || [];
            _wdRaw += postings.length;
            const pageMatches = consume(postings);
            // stop paginating if we've seen all jobs or got nothing relevant on this page
            if (postings.length < WD_LIMIT || (page > 0 && pageMatches === 0)) break;
          }
          // The loop above only sees the newest WD_LIMIT*WD_PAGES postings. For bigger boards (NVIDIA ~2000,
          // Salesforce ~1500, Cisco ~1350, plus several media/entertainment boards already tracked) that left most
          // jobs unseen, so also run Workday's own keyword search with short role terms (1 page each).
          if (bigTotal > WD_LIMIT * WD_PAGES) {
            for (const term of WD_SEARCH_TERMS) {
              try {
                const sr = await fetch(`${BACKEND}/proxy/workday?tenant=${tenant}&board=${encodeURIComponent(board)}&wdNum=${wdNum}`, {
                  method: 'POST', headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({ limit: WD_LIMIT, offset: 0, searchText: term }), signal
                });
                if (!sr.ok) continue;
                const sd = await sr.json();
                const sp = sd.jobPostings || [];
                _wdRaw += sp.length;
                consume(sp);
              } catch (e) { if (e?.name === 'AbortError') throw e; }
            }
          }
          return matched;
        } catch(e) { if (!_wdErr) { _wdErr = e.message || String(e); } if (e?.name !== 'AbortError') _failedBoards.add(name); return matched; }
      })
    )).map(r => r.status === 'fulfilled' ? r.value : []).flat();
    // Workday's list API carries no description, so every Workday job was being scored (and checked for
    // Python/R, PM-experience, salary...) on its title alone. Fetch each matching posting's detail page;
    // reuse descriptions we already have for URLs seen in a previous scan.
    if (rawWorkday.length) {
      const _prevWd = new Map(((LS.get(KEYS.cache) || {}).jobs || []).filter(j => j.source === 'Workday' && j.url && (j.description || '').length > 200).map(j => [j.url, j.description]));
      const _need = [];
      for (const j of rawWorkday) { const prev = _prevWd.get(j.url); if (prev) j.description = prev; else if (j._wd) _need.push(j); }
      let _wdDone = 0, _wdFail = 0, _wdi = 0;
      await Promise.all(Array.from({ length: 8 }, async () => {
        while (_wdi < _need.length) {
          const j = _need[_wdi++];
          try {
            const q = new URLSearchParams({ tenant: j._wd.tenant, board: j._wd.board, wdNum: String(j._wd.wdNum), path: j._wd.path });
            const r = await fetch(BACKEND + '/proxy/workday-detail?' + q, { signal });
            if (!r.ok) { _wdFail++; continue; }
            const d = await r.json();
            if (d.description) {
              j.description = d.description.slice(0, DESC_MAX);
              const s = parseSalaryFromText(j.description); if (s.salary_min) Object.assign(j, s);
              // "2 Locations" in the list view hides where the job is; use the detail page's real locations
              if (/^\d+\s+locations?$/i.test(j.location || '')) {
                const locs = [d.location, ...(d.additionalLocations || [])].filter(Boolean).join(' / ');
                if (locs) j.location = (/remote/i.test(d.remoteType || '') && !/remote/i.test(locs) ? 'Remote - ' : '') + locs;
              }
              if (/part/i.test(d.timeType || '')) j.type = 'Part-time';
              _wdDone++;
            } else _wdFail++;
          } catch (e) { if (e?.name === 'AbortError') throw e; _wdFail++; }
        }
      }));
      if (_need.length) logLine(`Workday: fetched full descriptions for ${_wdDone}/${_need.length} new jobs${_wdFail ? ` (${_wdFail} unavailable)` : ''}`, _wdFail > _wdDone ? 'warn' : 'done');
    }
    _scanHealth.push({ label: 'Workday', ok: _wdOk, asked: _wdFetch.length });
    logLine(`Workday: ${_wdOk}/${_wdFetch.length} boards responded · ${_wdRaw} raw jobs · ${rawWorkday.length} keyword matches${_wdErr ? ` · error: ${_wdErr}` : ''}`, _wdOk === 0 ? 'warn' : 'done');

    // Systems the server parses into one shape ({ jobs: [...] }), driven by the GENERIC_ATS registry.
    const _rawGeneric = {};
    const _gFailed = Object.fromEntries(GENERIC_ATS.map(a => [a.key, []]));
    const _readGeneric = (ats, slugs) => _readBoards(slugs, {
      failed: _gFailed[ats.key],
      request: ([, slug]) => _fetchRetry(_proxyUrl(ats.proxy, slug), { signal }),
      gone: (r, [, slug]) => (r.status === 404 || r.status === 403) && !!_gNewDead[ats.key].add(slug),
      read: async (r, [name]) => {
        const jobs = (await r.json()).jobs || [];
        if (jobs.length > 0) _gOk[ats.key]++;
        return jobs
          .filter(j => _wanted(j.title))
          .filter(j => _openPlace(j.location) || (!_buildLocRe().test(j.location.trim().toLowerCase()) && getHomeRe().test(j.location.trim())))
          .map(j => _listing(ats.label, name, {
            title: j.title, location: j.location || 'Unknown',
            url: j.url, source: `${ats.label} Direct`, type: j.type || 'Full-time',
            description: (j.description || '').slice(0, DESC_MAX), salary_min: null, salary_max: null, salary_note: null,
            posted_at: j.posted_at || null,
          }));
      },
    });
    for (const ats of GENERIC_ATS) {
      const fetches = _gFetch[ats.key];
      _rawGeneric[ats.key] = await _readGeneric(ats, fetches);
      _logResponded(ats.label, _gOk[ats.key], fetches.length, _rawGeneric[ats.key].length, _gFailed[ats.key]);
    }

    // SuccessFactors and iCIMS list pages carry no description text. Read each matching job's own page
    // (structured data / description block) so scoring, salary and requirement checks have something to work with.
    {
      const _need = ['successfactors', 'icims'].flatMap(k => _rawGeneric[k] || []).filter(j => (j.description || '').length < 400 && j.url);
      if (_need.length) {
        const _prev = new Map(((LS.get(KEYS.cache) || {}).jobs || []).filter(j => j.url && (j.description || '').length > 400).map(j => [j.url, j.description]));
        const _todo = [];
        for (const j of _need) { const pd = _prev.get(j.url); if (pd) j.description = pd; else _todo.push(j); }
        let _jpOk = 0, _jpi = 0;
        await Promise.all(Array.from({ length: 6 }, async () => {
          while (_jpi < _todo.length) {
            const j = _todo[_jpi++];
            try {
              const r = await fetch(BACKEND + '/proxy/job-page?url=' + encodeURIComponent(j.url), { signal });
              if (!r.ok) continue;
              const d = await r.json();
              if (d.description) { j.description = d.description.slice(0, DESC_MAX); const sal = parseSalaryFromText(j.description); if (sal.salary_min) Object.assign(j, sal); _jpOk++; }
            } catch (e) { if (e?.name === 'AbortError') throw e; }
          }
        }));
        if (_todo.length) logLine(`SuccessFactors/iCIMS: fetched full descriptions for ${_jpOk}/${_todo.length} new jobs`, _jpOk ? 'done' : 'warn');
      }
    }

    // Remotive — fetch multiple categories so we're not just hitting the generic firehose
    const remotiveCategories = ['data', 'product', 'management', 'all-other'];
    const rawRemotive = (await Promise.all(remotiveCategories.map(async cat => {
      try {
        const url = cat === 'all-other'
          ? 'https://remotive.com/api/remote-jobs?limit=30'
          : `https://remotive.com/api/remote-jobs?category=${cat}&limit=30`;
        const r = await fetch(url, { signal });
        if (!r.ok) return [];
        const d = await r.json();
        (d.jobs || []).forEach(j => _mineAtsUrls(j.description, j.company_name)); // mine before filter
        return (d.jobs || []).filter(j => kwRe.test(j.title) && !excludeRe.test(j.title)).map(j => ({
          _raw: true, title: j.title, company: j.company_name,
          location: (() => {
            const req = (j.candidate_required_location || '').trim();
            if (!req || /^(anywhere|worldwide|remote|all countries)$/i.test(req)) return 'Remote';
            return req; // "Europe", "USA", "North America" etc — let nonUSPattern filter it
          })(),
          url: j.url, source: 'Remotive', type: 'Full-time',
          description: stripHtml(j.description).slice(0, DESC_MAX),
          // Remotive returns salary as a free-text string — try to parse min/max from it
          ...(() => {
            const sal = (j.salary || '').replace(/,/g, '').replace(/\s+/g, ' ').trim();
            if (!sal) return {};
            const m = sal.match(/\$?\s*(\d{2,3}(?:\.\d+)?)\s*[kK]?\s*[-–—to]+\s*\$?\s*(\d{2,3}(?:\.\d+)?)\s*[kK]?/);
            if (m) {
              const pk = s => { const n = parseFloat(s); return n < 1000 ? Math.round(n * 1000) : Math.round(n); };
              return { salary_min: pk(m[1]), salary_max: pk(m[2]), salary_note: 'listed in posting' };
            }
            return {};
          })(),
          status: 'open', status_detail: `Active on Remotive as of ${nowLabel}`,
          url_verified: true, score: 0
        }));
      } catch { return []; }
    }))).flat();

    // Note: Arbeitnow (301 CORS fail) and Adzuna (no CORS headers from browser) removed —
    // both require a server-side proxy to use. RemoteOK is retained as it's partially CORS-friendly.

    // RemoteOK — free public API, large remote-first job board
    // Note: may fail CORS in some browsers — srcCounts will show 0 if so
    let rawROK = [];
    try {
      const r = await fetch('https://remoteok.com/api', { signal, headers: { 'Accept': 'application/json' } });
      if (r.ok) {
        const d = await r.json();
        const _rokAll = Array.isArray(d) ? d.slice(1) : [];
        _rokAll.forEach(j => _mineAtsUrls(j.url, j.company)); // mine direct apply URLs before keyword filter
        rawROK = _rokAll
          .filter(j => j.position && kwRe.test(j.position) && !excludeRe.test(j.position))
          .map(j => {
            // RemoteOK tags can include country/city — combine with location field for geo check
            const tagStr = (Array.isArray(j.tags) ? j.tags.join(' ') : '').toLowerCase();
            const locRaw = (j.location || '').toLowerCase();
            const geoStr = locRaw + ' ' + tagStr;
            if (_buildLocRe().test(geoStr)) return null; // drop non-US before we even add it
            const location = locRaw && locRaw !== 'worldwide' ? j.location : 'Remote';
            return {
              _raw: true, title: j.position, company: j.company || 'Unknown',
              location, url: j.url || `https://remoteok.com/l/${j.slug}`,
              source: 'RemoteOK', type: 'Full-time',
              description: stripHtml(j.description).slice(0, DESC_MAX),
              status: 'open', status_detail: `Active on RemoteOK as of ${nowLabel}`,
              url_verified: true, score: 0
            };
          }).filter(Boolean);
      } else { console.warn('RemoteOK non-ok response:', r.status); logLine(`RemoteOK: failed (HTTP ${r.status})`, 'filtered'); }
    } catch(e) { console.warn('RemoteOK fetch failed (likely CORS):', e?.message); logLine(`RemoteOK: failed (${e?.message || 'error'})`, 'filtered'); }

    // Jobicy — free public remote-job API, CORS-open, supports geo=usa server-side filter
    let rawJobicy = [];
    try {
      const r = await fetch('https://jobicy.com/api/v2/remote-jobs?count=100&geo=usa', { signal, headers: { 'Accept': 'application/json' } });
      if (r.ok) {
        const d = await r.json();
        (d.jobs || []).forEach(j => _mineAtsUrls(j.jobDescription, j.companyName));
        rawJobicy = (d.jobs || [])
          .filter(j => j.jobTitle && kwRe.test(j.jobTitle) && !excludeRe.test(j.jobTitle))
          .map(j => ({
            _raw: true, title: j.jobTitle, company: j.companyName || 'Unknown',
            location: j.jobGeo || 'Remote',
            url: j.url, source: 'Jobicy', type: (Array.isArray(j.jobType) ? j.jobType[0] : j.jobType) || 'Full-time',
            description: stripHtml(j.jobDescription || '').slice(0, DESC_MAX),
            ...(j.salaryMin ? { salary_min: j.salaryMin, salary_max: j.salaryMax || null, salary_note: 'listed in posting' } : {}),
            posted_at: j.pubDate || null,
            status: 'open', status_detail: `Active on Jobicy as of ${nowLabel}`,
            url_verified: true, score: 0
          }));
      } else { console.warn('Jobicy non-ok response:', r.status); logLine(`Jobicy: failed (HTTP ${r.status})`, 'filtered'); }
    } catch(e) { console.warn('Jobicy fetch failed:', e?.message); logLine(`Jobicy: failed (${e?.message || 'error'})`, 'filtered'); }

    // Himalayas — large remote-job aggregator (~90k+ listings), via local proxy since the
    // upstream API has no CORS header. API caps at 20 results/request, so page through 5
    // offsets in parallel (100 newest total). No server-side keyword/country filter exists,
    // so both happen client-side: title kwRe match + locationRestrictions includes US/empty.
    let rawHimalayas = [];
    try {
      const offsets = [0, 20, 40, 60, 80];
      const pages = await Promise.all(offsets.map(async off => {
        try {
          const r = await fetch(`${BACKEND}/proxy/himalayas?offset=${off}`, { signal });
          if (!r.ok) return [];
          const d = await r.json();
          return d.jobs || [];
        } catch { return []; }
      }));
      const allHim = pages.flat();
      allHim.forEach(j => _mineAtsUrls(j.description, j.companyName));
      rawHimalayas = allHim
        .filter(j => j.title && kwRe.test(j.title) && !excludeRe.test(j.title))
        .filter(j => {
          const lr = j.locationRestrictions || [];
          return lr.length === 0 || lr.includes('United States') || lr.includes('Worldwide');
        })
        .map(j => {
          // Himalayas occasionally returns a garbage companyName for a listing — found via a real
          // example (a Credible posting whose companyName was literally the string "name" while
          // companySlug correctly read "credible", and the applicationLink resolved to a real
          // /companies/credible/... page). Trust companySlug as a cross-check: title-case it and
          // use that instead whenever companyName is missing or matches an obviously-wrong
          // placeholder word, rather than trusting the field blindly.
          const slugName = j.companySlug ? j.companySlug.replace(/-/g, ' ').replace(/\b\w/g, c => c.toUpperCase()) : '';
          const rawName = (j.companyName || '').trim();
          const isSuspiciousName = !rawName || /^(name|company|unknown|n\/a|employer)$/i.test(rawName);
          const company = (isSuspiciousName && slugName) ? slugName : (rawName || slugName || 'Unknown');
          return {
          _raw: true, title: j.title, company,
          location: 'Remote',
          url: j.applicationLink, source: 'Himalayas', type: j.employmentType || 'Full-time',
          description: stripHtml(j.description || '').slice(0, DESC_MAX),
          ...(j.minSalary ? (() => {
            // Himalayas gives hourly/monthly pay as-is ({minSalary: 45, salaryPeriod: 'hourly'}); annualise it
            const mult = { hourly: 2080, daily: 260, weekly: 52, monthly: 12 }[String(j.salaryPeriod || '').toLowerCase()] || 1;
            return { salary_min: Math.round(j.minSalary * mult), salary_max: j.maxSalary ? Math.round(j.maxSalary * mult) : null, salary_note: mult > 1 ? `listed as ${j.salaryPeriod} pay` : 'listed in posting' };
          })() : {}),
          posted_at: j.pubDate ? new Date(j.pubDate * 1000).toISOString() : null,
          status: 'open', status_detail: `Active on Himalayas as of ${nowLabel}`,
          url_verified: true, score: 0
        };
        });
    } catch(e) { console.warn('Himalayas fetch failed:', e?.message); logLine(`Himalayas: failed (${e?.message || 'error'})`, 'filtered'); }

    // We Work Remotely — RSS feed per category, parsed with DOMParser
    let rawWWR = [];
    try {
      const wwrCats = ['remote-data-science-jobs', 'remote-product-jobs', 'remote-management-and-finance-jobs'];
      const wwrResults = await Promise.all(wwrCats.map(async cat => {
        try {
          const r = await fetch(`https://weworkremotely.com/categories/${cat}.rss`, { signal });
          if (!r.ok) return [];
          const text = await r.text();
          const xml = new DOMParser().parseFromString(text, 'text/xml');
          const items = [...xml.querySelectorAll('item')];
          return items.flatMap(item => {
            const rawTitle = item.querySelector('title')?.textContent?.trim() || '';
            const colonIdx = rawTitle.indexOf(': ');
            if (colonIdx === -1) return [];
            const company = rawTitle.slice(0, colonIdx).trim();
            const title = rawTitle.slice(colonIdx + 2).trim();
            if (!kwRe.test(title) || excludeRe.test(title)) return [];
            // WWR <link> is a text node after the <link> element (RSS quirk)
            const linkEl = item.querySelector('link');
            const url = linkEl?.nextSibling?.textContent?.trim() || linkEl?.textContent?.trim() || '';
            if (!url || !company || !title) return [];
            const pubDate = item.querySelector('pubDate')?.textContent?.trim() || null;
            const descHtml = item.querySelector('description')?.textContent?.trim() || '';
            const description = stripHtml(descHtml).replace(/\s+/g, ' ').trim().slice(0, DESC_MAX);
            _mineAtsUrls(descHtml, company); // mine HTML before stripping — preserves href URLs
            const region = item.querySelector('region')?.textContent?.trim() || '';
            if (region && _buildLocRe().test(region)) return [];
            return [{
              _raw: true, title, company, location: 'Remote',
              url, source: 'We Work Remotely', type: 'Full-time',
              description,
              ...(() => { const s = parseSalaryFromText(description); return s.salary_min ? s : {}; })(),
              posted_at: pubDate ? new Date(pubDate).toISOString() : null,
              status: 'open', status_detail: `Active on We Work Remotely as of ${nowLabel}`,
              url_verified: true, score: 0
            }];
          });
        } catch { return []; }
      }));
      rawWWR = wwrResults.flat();
    } catch(e) { console.warn('WWR fetch failed:', e?.message); logLine(`We Work Remotely: failed (${e?.message || 'error'})`, 'filtered'); }

    // Rostr — dedicated music-industry job board (Niceboard-powered, public API via local proxy
    // since the upstream API has no Access-Control-Allow-Origin header for cross-origin fetch)
    let rawRostr = [];
    try {
      const r = await fetch(BACKEND + '/proxy/rostr', { signal });
      if (r.ok) {
        const d = await r.json();
        (d.jobs || []).forEach(j => _mineAtsUrls(j.description_html, j.company_name));
        rawRostr = (d.jobs || [])
          .filter(j => kwRe.test(j.title) && !excludeRe.test(j.title))
          .map(j => {
            const description = stripHtml(j.description_html || '').slice(0, DESC_MAX);
            const location = j.location_name || (j.is_remote ? 'Remote' : 'Unknown');
            return {
              _raw: true, title: j.title, company: j.company_name || 'Unknown',
              location, url: `https://jobs.rostr.cc/job/${j.id}-${j.slug}`,
              source: 'Rostr', type: j.jobtype?.name || 'Full-time',
              description,
              ...(j.salary_min ? {
                salary_min: Math.round(parseFloat(j.salary_min)),
                salary_max: j.salary_max ? Math.round(parseFloat(j.salary_max)) : null,
                salary_note: 'listed in posting'
              } : {}),
              posted_at: j.published_at || j.created_at || null,
              status: 'open', status_detail: `Active on Rostr as of ${nowLabel}`,
              url_verified: true, score: 0
            };
          });
      } else { console.warn('Rostr non-ok response:', r.status); logLine(`Rostr: failed (HTTP ${r.status})`, 'filtered'); }
    } catch(e) { console.warn('Rostr fetch failed:', e?.message); logLine(`Rostr: failed (${e?.message || 'error'})`, 'filtered'); }

    // Hacker News "Who's Hiring" — monthly thread via Algolia HN API (no auth, no cost)
    let rawHN = [];
    try {
      // Step 1: find the current month's thread
      const hnMeta = await fetch(
        'https://hn.algolia.com/api/v1/search?query=Ask+HN%3A+Who+is+Hiring%3F&tags=ask_hn&hitsPerPage=5',
        { signal }
      ).then(r => r.ok ? r.json() : null).catch(() => null);

      const hnThread = hnMeta?.hits?.find(h => /who.is.hiring/i.test(h.title || ''));
      if (hnThread) {
        const storyId = hnThread.objectID;
        const hnLabel = hnThread.title || 'Hacker News Who\'s Hiring';

        // Step 2: search for relevant comments within the thread (multiple passes)
        const hnQueries = [
          'quality analyst data content evaluation remote',
          'content ops curation personalization LLM remote',
          'trust safety annotation evaluation remote',
        ];
        const hnCommentSets = await Promise.all(hnQueries.map(q =>
          fetch(
            `https://hn.algolia.com/api/v1/search?query=${encodeURIComponent(q)}&tags=comment,story_${storyId}&hitsPerPage=50`,
            { signal }
          ).then(r => r.ok ? r.json() : { hits: [] }).catch(() => ({ hits: [] }))
        ));

        const hnSeen = new Set();
        rawHN = hnCommentSets.flatMap(d => d.hits || [])
          .filter(c => {
            if (hnSeen.has(c.objectID)) return false;
            hnSeen.add(c.objectID);
            const text = stripHtml(c.comment_text || '');
            // Only top-level comments (direct replies to thread) are job posts
            if (c.parent_id !== parseInt(storyId, 10)) return false;
            return kwRe.test(text) && !excludeRe.test(text);
          })
          .map(c => {
            const text = stripHtml(c.comment_text || '');
            const lines = text.split('\n').map(l => l.trim()).filter(Boolean);
            // Standard HN format: "Company | Role | Location | ..."
            const firstLine = lines[0] || '';
            const parts = firstLine.split(/\s*\|\s*/);
            const company = (parts[0] || '').replace(/^#+\s*/, '').trim() || 'Unknown';
            const title = parts[1]?.trim() || firstLine.slice(0, 80);
            // Remote detection
            const isRemote = /\bremote\b/i.test(text);
            const location = isRemote ? 'Remote' : 'Unknown';
            // Extract first URL in comment — prefer links that look like job postings
            const urlMatches = [...text.matchAll(/https?:\/\/[^\s<>"']+/g)].map(m => m[0].replace(/[.,;)]+$/, ''));
            urlMatches.forEach(u => _mineAtsUrls(u, company)); // mine all URLs from every HN comment
            const jobUrl = urlMatches.find(u => /job|career|hire|apply|lever|greenhouse|ashby|workday|smartrecruiters|icims|taleo|bamboohr|jobvite/.test(u))
              || urlMatches[0]
              || `https://news.ycombinator.com/item?id=${c.objectID}`;
            // Salary
            const sal = parseSalaryFromText(text);
            if (!company || company === 'Unknown' || !title || !isRemote) return null;
            return {
              _raw: true, title, company, location,
              url: jobUrl,
              _hnCommentId: String(c.objectID),
              source: 'Hacker News',
              type: 'Full-time',
              description: text.slice(0, DESC_MAX),
              salary_min: sal.salary_min || null,
              salary_max: sal.salary_max || null,
              salary_note: sal.salary_note || null,
              posted_at: c.created_at || null,
              status: 'open',
              status_detail: `Posted in HN "${hnLabel}". Original: https://news.ycombinator.com/item?id=${c.objectID}`,
              url_verified: false, score: 0
            };
          }).filter(Boolean);

        // Cross-run dedup: filter comments already returned in a previous scan this month
        const _hnSeenKey = 'jf_seen_hn_comments';
        const _hnSeenRaw = JSON.parse(localStorage.getItem(_hnSeenKey) || '{"month":"","ids":[]}');
        const _thisMonth = new Date().toISOString().slice(0, 7); // "2026-06"
        const _hnSeenIds = _hnSeenRaw.month === _thisMonth ? new Set(_hnSeenRaw.ids) : new Set();
        const beforeCrossRun = rawHN.length;
        rawHN = rawHN.filter(j => !j._hnCommentId || !_hnSeenIds.has(j._hnCommentId));
        const crossRunDropped = beforeCrossRun - rawHN.length;
        if (crossRunDropped > 0) logLine(`HN: skipped ${crossRunDropped} already-seen comment${crossRunDropped > 1 ? 's' : ''} from previous scan`, 'filtered');

        if (rawHN.length) logLine(`Hacker News: ${rawHN.length} matching comments from "${hnLabel}"`, 'done');
        else logLine(`Hacker News: no matching comments found in "${hnLabel}"`, 'filtered');

        // Persist seen comment IDs for next run (capped at 500 per month to avoid bloat)
        const newSeenIds = [...new Set([..._hnSeenIds, ...rawHN.map(j => j._hnCommentId).filter(Boolean)])].slice(-500);
        localStorage.setItem(_hnSeenKey, JSON.stringify({ month: _thisMonth, ids: newSeenIds }));
      }
    } catch(e) { console.warn('HN fetch failed:', e?.message); }

    const rawGHf = rawGH, rawLevf = rawLev;
    // Dead-slug skip summary — the per-source "N/M boards responded · X failed" lines above
    // (GH/Lever/Ashby/Workable/etc.) already cover live-fetch health with real failure detail, so
    // this used to be a redundant "Slug health: ... active" recap that conflated real failures
    // into "active" (Lever showing "1/20 active" with no explanation was exactly that bug,
    // reintroduced here even after fixing it at the source). All that's left worth surfacing here
    // is dead-slug skip counts, which aren't reported anywhere else.
    const _skippedTotal = _deadGh.size + _deadLev.size + _deadAshby.size + _deadWd.size + _deadPersonio.size
      + GENERIC_ATS.reduce((n, a) => n + _gDead[a.key].size, 0);
    if (_skippedTotal) {
      logLine(`Skipped ${_skippedTotal} cached-dead slug${_skippedTotal > 1 ? 's' : ''} (GH ${_deadGh.size} · Lever ${_deadLev.size} · Ashby ${_deadAshby.size} · Workday ${_deadWd.size} · Personio ${_deadPersonio.size}${GENERIC_ATS.map(a => ` · ${a.label} ${_gDead[a.key].size}`).join('')})`, 'filtered');
    }
    if (!dryRun) _trackScan = () => {
      recordPulse([_ghStats, _levStats, _ashbyStats]);
      if (localStorage.getItem('jf_heal') === '1') {
        trackBoardHealth([
          { ats: 'gh', fetched: _ghFetch, stats: _ghStats, gone: _newDeadGh },
          { ats: 'lever', fetched: _levFetch, stats: _levStats, gone: _newDeadLev },
          { ats: 'ashby', fetched: _ashbyFetch, stats: _ashbyStats, gone: _newDeadAshby },
        ]);
      }
    };
    // Persist newly discovered dead slugs so they're skipped next scan
    const _anyNewGenericDead = GENERIC_ATS.some(a => _gNewDead[a.key].size > 0);
    if (_newDeadGh.size || _newDeadLev.size || _newDeadAshby.size || _newDeadWd.size || _newDeadPersonio.size || _anyNewGenericDead) {
      const _merged = {
        gh: [...new Set([...(_deadStore.gh || []), ..._newDeadGh])],
        lever: [...new Set([...(_deadStore.lever || []), ..._newDeadLev])],
        ashby: [...new Set([...(_deadStore.ashby || []), ..._newDeadAshby])],
        workday: [...new Set([...(_deadStore.workday || []), ..._newDeadWd])],
        personio: [...new Set([...(_deadStore.personio || []), ..._newDeadPersonio])],
        ...Object.fromEntries(GENERIC_ATS.map(a => [a.key, [...new Set([...(_deadStore[a.key] || []), ..._gNewDead[a.key]])]])),
      };
      localStorage.setItem('jf_dead_slugs', JSON.stringify(_merged));
      const _newTotal = _newDeadGh.size + _newDeadLev.size + _newDeadAshby.size + _newDeadWd.size + _newDeadPersonio.size + GENERIC_ATS.reduce((n, a) => n + _gNewDead[a.key].size, 0);
      logLine(`Cached ${_newTotal} new dead slugs, will skip next scan (Settings → clear to reset)`, 'filtered');
    }

    // Fetch Greenhouse job descriptions in parallel
    const _fillGreenhouse = async jobs => {
      await Promise.allSettled(jobs.filter(j => j._ghSlug && j._ghId).map(async j => {
        try {
          const r = await fetch(`https://boards-api.greenhouse.io/v1/boards/${j._ghSlug}/jobs/${j._ghId}?pay_transparency=true`, { signal });
          if (!r.ok) return;
          const d = await r.json();
          // Check offices array for non-US country — more reliable than location.name for remote listings
          const officeCountry = (d.offices || []).map(o => (o.country_id || o.country || '')).join(' ').toLowerCase();
          const officeName = (d.offices || []).map(o => o.name || '').join(' ').toLowerCase();
          if (_buildLocRe().test(officeCountry + ' ' + officeName)) { j._dropNonUs = true; return; }
          const ghFullText = stripHtml(d.content);
          j.description = ghFullText.slice(0, DESC_MAX);
          const _gp = greenhousePay(d);
          if (_gp && !j.salary_min) { j.salary_min = _gp.salary_min; j.salary_max = _gp.salary_max; }
          if (!j.salary_min) {
            const ghSal = parseSalaryFromText(ghFullText);
            if (ghSal.salary_min) { j.salary_min = ghSal.salary_min; j.salary_max = ghSal.salary_max; j.salary_note = ghSal.salary_note; }
          }
        } catch {}
      }));
    };
    await _fillGreenhouse(rawGHf);

    // SmartRecruiters — fetch job descriptions in parallel (detail endpoint required; list API omits body)
    const srToFetch = rawSR.filter(j => j._srCompanyId && j._srPostingId);
    if (srToFetch.length) {
      await Promise.allSettled(srToFetch.map(async j => {
        try {
          const r = await fetch(
            `https://api.smartrecruiters.com/v1/companies/${encodeURIComponent(j._srCompanyId)}/postings/${encodeURIComponent(j._srPostingId)}`,
            { signal }
          );
          if (!r.ok) return;
          const d = await r.json();
          const sections = d.jobAd?.sections || {};
          const parts = [
            sections.jobDescription?.text,
            sections.qualifications?.text,
            sections.additionalInformation?.text,
          ].filter(Boolean);
          if (parts.length) {
            const fullText = stripHtml(parts.join('\n\n')).replace(/\s+/g, ' ').trim();
            j.description = fullText.slice(0, DESC_MAX);
            if (!j.salary_min) {
              const srSal = parseSalaryFromText(fullText);
              if (srSal.salary_min) { j.salary_min = srSal.salary_min; j.salary_max = srSal.salary_max; j.salary_note = srSal.salary_note; }
            }
          }
          // SR may also return structured compensation
          if (!j.salary_min && d.compensation?.min?.value) {
            j.salary_min = d.compensation.min.value;
            j.salary_max = d.compensation.max?.value || null;
            j.salary_note = 'listed in posting';
          }
        } catch {}
      }));
    }

    // Within-run pre-dedup: remove HN jobs already covered by a verified ATS source this run.
    // Match on company name (exact) + 2+ meaningful title words in common.
    // This catches the case where a company posts in HN *and* appears in our ATS lists but
    // the URLs differ (so URL dedup alone won't catch it), while still allowing HN jobs from
    // companies not in any ATS list to come through.
    const _atsThisRun = [...rawGHf.filter(j => !j._dropNonUs), ...rawLevf, ...rawAshby,
                          ...rawWorkable, ...rawTeamtailor, ...rawRecruitee, ...rawSR,
                          ...rawPersonio, ...rawWorkday, ...rawRemotive, ...rawROK, ...rawWWR, ...rawRostr, ...rawJobicy, ...rawHimalayas];
    const _atsCoTitleIndex = _atsThisRun.map(j => ({
      co: (j.company || '').toLowerCase().replace(/[^\w]/g, ''),
      words: new Set((j.title || '').toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length > 3)),
    }));
    const rawHNDeduped = rawHN.filter(hnJob => {
      const co = (hnJob.company || '').toLowerCase().replace(/[^\w]/g, '');
      const words = (hnJob.title || '').toLowerCase().replace(/[^\w\s]/g, ' ').split(/\s+/).filter(w => w.length > 3);
      return !_atsCoTitleIndex.some(a => {
        if (a.co !== co) return false;
        let overlap = 0;
        for (const w of words) { if (a.words.has(w)) overlap++; }
        return overlap >= 2;
      });
    });
    const withinRunDropped = rawHN.length - rawHNDeduped.length;
    if (withinRunDropped > 0) logLine(`HN: pre-filtered ${withinRunDropped} job${withinRunDropped > 1 ? 's' : ''} already found via direct ATS`, 'filtered');

    // Auto-discovered slugs: save to custom slugs AND fetch immediately in this run
    {
      const _custom = JSON.parse(localStorage.getItem('jf_custom_slugs') || '{}');
      if (!_custom.bamboohr) _custom.bamboohr = [];
      if (!_custom.breezyhr) _custom.breezyhr = [];
      if (!_custom.gh) _custom.gh = [];
      if (!_custom.lever) _custom.lever = [];
      if (!_custom.ashby) _custom.ashby = [];
      for (const k of ['rippling', 'gem', 'pinpoint', 'jazzhr', 'ukg']) if (!_custom[k]) _custom[k] = [];
      const _knownBhr = new Set([...bamboohrSlugs.map(([,s])=>s), ..._custom.bamboohr.map(([,s])=>s)]);
      const _knownBzy = new Set([...breezyhrSlugs.map(([,s])=>s), ..._custom.breezyhr.map(([,s])=>s)]);
      const _knownGh = new Set([...ghSlugs.map(([,s])=>s), ..._custom.gh.map(([,s])=>s)]);
      const _knownLev = new Set([...levSlugs.map(([,s])=>s), ..._custom.lever.map(([,s])=>s)]);
      const _knownAshby = new Set([...ashbySlugs.map(([,s])=>s), ..._custom.ashby.map(([,s])=>s)]);
      const _newDiscovered = { bamboohr: [], breezyhr: [], gh: [], lever: [], ashby: [], rippling: [], gem: [], pinpoint: [], jazzhr: [], ukg: [] };
      for (const [k, base] of [['rippling', ripplingSlugs], ['gem', gemSlugs], ['pinpoint', pinpointSlugs], ['jazzhr', jazzhrSlugs], ['ukg', ukgSlugs]]) {
        const known = new Set([...base.map(([, x]) => x), ..._custom[k].map(([, x]) => x)]);
        _atsDiscovered[k].forEach((company, slug) => { if (!known.has(slug)) { _newDiscovered[k].push([company, slug]); _custom[k].push([company, slug]); } });
      }
      _atsDiscovered.bamboohr.forEach((company, slug) => { if (!_knownBhr.has(slug)) { _newDiscovered.bamboohr.push([company, slug]); _custom.bamboohr.push([company, slug]); } });
      _atsDiscovered.breezyhr.forEach((company, slug) => { if (!_knownBzy.has(slug)) { _newDiscovered.breezyhr.push([company, slug]); _custom.breezyhr.push([company, slug]); } });
      _atsDiscovered.gh.forEach((company, slug) => { if (!_knownGh.has(slug)) { _newDiscovered.gh.push([company, slug]); _custom.gh.push([company, slug]); } });
      _atsDiscovered.lever.forEach((company, slug) => { if (!_knownLev.has(slug)) { _newDiscovered.lever.push([company, slug]); _custom.lever.push([company, slug]); } });
      _atsDiscovered.ashby.forEach((company, slug) => { if (!_knownAshby.has(slug)) { _newDiscovered.ashby.push([company, slug]); _custom.ashby.push([company, slug]); } });
      const _totalNew = _newDiscovered.bamboohr.length + _newDiscovered.breezyhr.length + _newDiscovered.gh.length + _newDiscovered.lever.length + _newDiscovered.ashby.length + _newDiscovered.rippling.length + _newDiscovered.gem.length + _newDiscovered.pinpoint.length + _newDiscovered.jazzhr.length + _newDiscovered.ukg.length;
      if (_totalNew) {
        localStorage.setItem('jf_custom_slugs', JSON.stringify(_custom));
        const _parts = [_newDiscovered.gh.length && `${_newDiscovered.gh.length} Greenhouse`, _newDiscovered.lever.length && `${_newDiscovered.lever.length} Lever`, _newDiscovered.ashby.length && `${_newDiscovered.ashby.length} Ashby`, _newDiscovered.bamboohr.length && `${_newDiscovered.bamboohr.length} BambooHR`, _newDiscovered.breezyhr.length && `${_newDiscovered.breezyhr.length} Breezy HR`, ...GENERIC_ATS.filter(a => a.key !== 'bamboohr' && a.key !== 'breezyhr').map(a => _newDiscovered[a.key]?.length && `${_newDiscovered[a.key].length} ${a.label}`)].filter(Boolean).join(' + ');
        logLine(`Auto-discovered ${_parts} slug${_totalNew > 1 ? 's' : ''} — tracking permanently and fetching now`, 'filtered');
        // Read with the same readers as tracked boards, so they are filtered and described the same way.
        const _addFound = (into, found, label) => {
          into.push(...found);
          if (found.length) logLine(`  → ${found.length} match${found.length > 1 ? 'es' : ''} from newly discovered ${label} boards`, 'done');
        };
        if (_newDiscovered.gh.length) {
          const found = await _readGreenhouse(_newDiscovered.gh);
          await _fillGreenhouse(found);
          _addFound(rawGHf, found, 'Greenhouse');
        }
        if (_newDiscovered.lever.length) _addFound(rawLevf, await _readLever(_newDiscovered.lever), 'Lever');
        if (_newDiscovered.ashby.length) _addFound(rawAshby, await _readAshby(_newDiscovered.ashby), 'Ashby');
        for (const ats of GENERIC_ATS) {
          // Only the systems whose links are mined from search results have an entry here.
          const entries = _newDiscovered[ats.key];
          if (entries?.length) _addFound(_rawGeneric[ats.key], await _readGeneric(ats, entries), ats.label);
        }
      }
    }

    const rawAll = [...rawGHf.filter(j => !j._dropNonUs), ...rawLevf, ...rawAshby, ...rawWorkable, ...rawTeamtailor, ...rawRecruitee, ...rawSR, ...rawPersonio, ...rawWorkday, ...Object.values(_rawGeneric).flat(), ...rawRemotive, ...rawROK, ...rawWWR, ...rawRostr, ...rawJobicy, ...rawHimalayas, ...rawHNDeduped];
    const srcCounts = [
      ['Greenhouse', rawGHf], ['Lever', rawLevf], ['Ashby', rawAshby],
      ['Workable', rawWorkable], ['Teamtailor', rawTeamtailor], ['Recruitee', rawRecruitee],
      ['SmartRecruiters', rawSR], ['Personio', rawPersonio], ['Workday', rawWorkday],
      ...GENERIC_ATS.map(a => [a.label, _rawGeneric[a.key]]),
      ['Remotive', rawRemotive], ['RemoteOK', rawROK],
      ['WWR', rawWWR], ['Rostr', rawRostr], ['Jobicy', rawJobicy], ['Himalayas', rawHimalayas], ['HN', rawHNDeduped],
    ].filter(([, a]) => a.length > 0).map(([n, a]) => `${n}:${a.length}`).join(' · ');
    logLine(`Direct ATS sources: ${srcCounts}`, 'done');
    if (!rawAll.length) { logLine('No direct ATS matches found', 'filtered'); return []; }
    logLine(`Direct ATS: ${rawAll.length} total keyword matches`, 'done');

    // Client-side scoring — uses module-level scoreIndustry() for industry (defined near normalizeJobScore)

    return rawAll.map(j => {
      let score = 50, score_role = 12, score_industry = 8, score_location = 14, score_seniority = 14;
      const t = (j.title || '').toLowerCase();
      const co = j.company || '';
      // Role fit — bare engineering title check runs first (see normalizeJobScore for the real
      // example this was found from: "Staff Engineer - Recommendations" @ VRChat) so it wins over
      // any later buzzword match in the same title rather than competing with it.
      const isBareEngineerTitle = _isBareEngineerTitle(t);
      if (isBareEngineerTitle) { score_role = 3; }
      else if (/quality.anal|product.qual|content.qual|data.qual|llm.eval|ai.eval|rlhf.eval|curation.anal|curation.spec|search.qual|relevance.anal|editorial.qual|personali.anal|recommendation.anal|discovery.qual|feed.qual|ranking.qual|ai.quality|evaluat.spec|fact.check|insights.{1,20}anal|consumer.insight|product.insight|market.insight|audience.insight|anal.{0,8}(quality|curation|content|data)|quality.{0,8}spec/.test(t)) { score_role = 24; }
      else if (/safeguard|enforcement.{0,3}(anal|lead|spec)|model.policy|product.policy|\binsights?\b|(community|competitive|customer|market|narrative|client).intelligence|measurement.(succ|sci|anal)|\bai.{0,3}(programs?|operations?|ops|automation|analyst)\b|automation.anal|product.op(s|eration)|content.op|ops.manag|personali|recommendation|metadata|annotation|labeling|taxonomy|knowledge.graph|content.integr|content.policy|catalog.qual|trust.and.safety|integrity.anal|information.arch|insights.manag|ai.train|ai.govern|responsible.ai|knowledge.manag|content.review|annotation.lead|eval.spec|data.ops.anal|rlhf|evaluat|data.govern|data.steward|moderat|classif|red.team|ground.truth|benchmark.anal|\bcurator\b|content.manag.{0,6}(qual|integr|ops)|data.{0,6}steward/.test(t)) { score_role = 18; }
      else if (/\bdata\s+analyst\b|\banalytics\s+analyst\b|\bsenior\s+data\s+analyst\b|\bproduct\s+performance\s+analyst\b/.test(t)) { score_role = 20; }
      else if (/curatorial|editorial.manag|digital.content.manag|content.strat|operations.spec|data.ops|rights.manag|playlist|locali.qual|transcri.qual|content.coord|content.spec/.test(t)) { score_role = 14; }
      else if (/quality.{0,10}(program|ops|operations|initiative|lead)|eval.{0,6}(program|lead|manag)/.test(t)) { score_role = 14; }
      // "Quality Assurance" alone = likely software QA, not data/content quality — lower role fit
      else if (/quality.assur/.test(t) && !/(data|content|ai|llm|editorial|catalog|curation)/.test(t)) { score_role = 7; }
      else if (/program.manag|product.manag|product.anal/.test(t)) { score_role = 10; }
      // Industry — delegate to module-level scoreIndustry so normalizeJobScore stays in sync
      const _ind = scoreIndustry(co, j.industry || '');
      score_industry = _ind.score;
      // Seniority — PM/TPM titles scoped out of full seniority credit, see normalizeJobScore for
      // the real examples this was found from (kept in sync per the duplication-drift pattern).
      const isPmOrTpmTitle = _isPmOrTpmTitle(t);
      if (/senior|lead|sr\b|staff|principal/.test(t)) score_seniority = (excl('pm') && isPmOrTpmTitle && score_role < 14) ? 10 : 20;
      else if (/junior|jr\b|associate|entry|intern(?:ship)?\b/.test(t)) score_seniority = 4;
      // Location — remote or Greater Boston only; any other specific city = 0
      const loc = (j.location || '').toLowerCase();
      // First-pass value only; normalizeJobScore sets the real location score.
      if (/remote/.test(loc)) score_location = 30;
      // Boston: can't distinguish hybrid vs in-office at this stage; normalizeJobScore will correct it.
      // Use 24 (midpoint of 22 in-office / 26 hybrid) as a reasonable pre-sort value.
      else if (getHomeRe().test(loc)) score_location = 24;
      else if (!loc || /^(united states( of america)?|usa?|\s*)$/i.test(loc.trim())) score_location = 20; // vague/blank — often flexible or remote
      else score_location = 0; // specific non-Boston location
      // score_skills: derived from title keyword specificity — not hardcoded
      let score_skills = 13; // baseline: passed keyword filter so some match
      // "quality assur" alone = software QA, not data quality — require data/content context for top tier
      if (isBareEngineerTitle) score_skills = 4;
      else if (/llm.eval|ai.eval|data.qual|annotation.qa/.test(t)) score_skills = 20;
      else if (/quality.assur/.test(t) && /(data|content|ai|llm|editorial|catalog|curation)/.test(t)) score_skills = 18;
      else if (/content.qual|curation|metadata|ontology|labeling|trust.and.safety/.test(t)) score_skills = 17;
      else if (/content.op|personali|recommendation|catalog|ops.manag/.test(t)) score_skills = 14;
      else if (/program.manag|product.anal|data.anal/.test(t)) score_skills = 11;
      // score_salary: 0 for ATS direct since salary is never listed in API response (description regex runs in normalizeJobScore)
      const score_salary = 0;
      // company_tier from scoreIndustry — consistent with normalizeJobScore
      const company_tier = _ind.tier;
      score = score_role + score_skills + score_industry + score_location + score_seniority;
      return { ...j, score, score_role, score_skills, score_industry, score_location, score_seniority,
        score_salary, company_tier,
        score_reason: 'Fetched directly from ATS, currently open',
        why: (() => { const d = stripHtml(j.description); return d ? d.slice(0, 280) + (d.length > 280 ? '…' : '') : 'Live listing from company ATS. Click to view full job description.'; })(),
        tags: (() => {
          const stop = new Set(['senior','sr','lead','staff','principal','junior','jr','associate','the','of','and','for','in','at','a','ii','iii','iv']);
          const words = t.split(/\s+/).filter(w => !stop.has(w.toLowerCase()) && w.length > 2);
          const titleTags = words.slice(0, 2).map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase());
          const d = (j.description || '').toLowerCase();
          const domainTags = [];
          if (/\bllm\b|large.language|generative.ai/.test(d)) domainTags.push('LLM');
          else if (/machine.learn|deep.learn|\bai\/ml\b/.test(d)) domainTags.push('AI/ML');
          if (/annotation|labeling|ground.truth/.test(d)) domainTags.push('Annotation');
          if (/content.qual|curation|editorial/.test(d)) domainTags.push('Content Quality');
          if (/personali|recommendation/.test(d)) domainTags.push('Personalization');
          if (/\bsql\b|data.anal|analytics/.test(d)) domainTags.push('Analytics');
          if (/trust.and.safety|moderat/.test(d)) domainTags.push('Trust & Safety');
          const result = [...new Set([...titleTags, ...domainTags])].slice(0, 4);
          return result.length ? result : words.slice(0, 3);
        })(),
        industry: _ind.label,
      };
    });
  };

  try {
    // ATS fetch is free HTTP — start immediately in parallel with searches
    logLine('Fetching direct ATS listings (Greenhouse / Lever / Ashby / Remotive / RemoteOK)...');
    const atsFetchPromise = atsFetch();

    // Searches run one at a time with a small gap. The original 25s pacing was sized for a
    // concurrent-overlap rate-limit model ("max 3 active in any 60s window") that doesn't actually
    // match this loop: each call is fully awaited before the next one starts, so only one request
    // is ever in flight — there's no overlap to protect against, meaning the 25s was pure idle
    // time, not real rate-limit protection. Sustained throughput even back-to-back (~100k tokens /
    // ~20s call) works out to ~300k tokens/min, under the 450k/min ceiling the original comment
    // cited. Cut to a small buffer instead of removing entirely, and the existing 429 retry-with-
    // backoff below (makeCall) is the real safety net if an account's actual limit is lower than
    // assumed — across a 22-search broad-mode scan this saves roughly (22-1)×20s ≈ 7 minutes of
    // pure waiting, with the exact same searches/content/coverage as before.
    const jobArrays = [];
    if (!atsOnly) {
      for (let i = 0; i < searches.length; i++) {
        if (i > 0) {
          await new Promise(r => setTimeout(r, 5000));
        }
        const resp = await makeCall(searches[i].sys, searches[i].msg);
        let parsed = await parseJobs(resp, `search ${i + 1}`);
        // null means no parseable JSON at all (truncated/incomplete response, not the model
        // legitimately returning "no matches") — retry once rather than silently losing an entire
        // search's worth of results (each search can surface up to 30 jobs).
        if (parsed === null) {
          logLine(`Retrying search ${i + 1}, previous attempt returned no parseable JSON...`);
          const retryResp = await makeCall(searches[i].sys, searches[i].msg);
          parsed = await parseJobs(retryResp, `search ${i + 1} (retry)`);
        }
        // Mine every AI-search result's URL for a trackable ATS slug — this is the piece that was
        // missing entirely before: mining ran on aggregator feeds, never on AI search's own
        // results, even though AI search is how companies like Waymo/Zoox/Nuro/Welo actually
        // first showed up.
        (parsed || []).forEach(j => _mineAtsUrls(j.url, j.company));
        jobArrays.push(parsed || []);
      }
    }

    // ATS results should be done by now (pure HTTP, no API)
    let atsJobs = await atsFetchPromise;
    if (atsJobs.length) {
      logLine(`Scoring ${atsJobs.length} ATS listings with Claude Haiku...`);
      atsJobs = await scoreATSJobsWithClaude(atsJobs, signal);
      // Normalize scores so _haikuLocRestricted / _locContradicted / _locStale flags zero the
      // location component consistently with how loadCache handles cached jobs.
      setScoringContext(atsJobs);
      atsJobs = atsJobs.map(j => normalizeJobScore(j, minSal));
    }
    // AI web-search results never went through this pass, so they ranked on rule scores alone (an HR-analytics role and a call-center
    // role both reached the top). Score them the same way.
    {
      const _sj = jobArrays.flat().filter(j => j && j.title && !j._haikuScored);
      if (_sj.length) {
        logLine(`Scoring ${_sj.length} AI-search listings with Claude Haiku...`);
        const _scored = await scoreATSJobsWithClaude(_sj, signal);
        const _k = j => (j.url || '') + '|' + j.title + '|' + j.company;
        const _m = new Map(_scored.map(j => [_k(j), j]));
        for (let a = 0; a < jobArrays.length; a++) jobArrays[a] = jobArrays[a].map(j => _m.get(_k(j)) || j);
      }
    }
    jobArrays.unshift(atsJobs);

    clearInterval(liveTimer);
    logLine(`Found ${jobArrays.reduce((n, a) => n + a.length, 0)} listings across ${jobArrays.filter(a => a.length).length} sources`, 'done');


    const seenUrls = new Set();
    const seenKeys = new Set();
    const searchDropped = []; // soft-filtered jobs shown in collapsed section
    // Normalize title for fuzzy dedup — treats "Sr." and "Senior", "Jr." and "Junior" as identical
    const normTitle = t => t.toLowerCase()
      .replace(/\bsr\.?\s*/gi, 'senior ').replace(/\bjr\.?\s*/gi, 'junior ')
      .replace(/\bii\b|\biii\b/gi, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    const _directCos = new Set(jobArrays.flat().filter(_isDirectJob).map(j => _companyKey(j.company)));
    let _unconfirmedWeb = 0;
    let allJobs = jobArrays.flat().filter(j => {
      if (!_isDirectJob(j) && isAtsBoardIndex(j.url) && _directCos.has(_companyKey(j.company))) {
        logLine(`Dropped web result "${j.title}" @ ${j.company}: it links to the company's job list, and the direct scan already read that board`, 'filtered');
        return false;
      }
      if (_isUnconfirmedWebFind(j)) {
        _unconfirmedWeb++;
        return false;
      }
      if (isSuspiciousHostDomain(j.url)) {
        logLine(`Dropped likely-scam listing: "${j.title}" @ ${j.company} (hosted on ${new URL(j.url).hostname})`, 'filtered');
        return false;
      }
      if (isAggregatorBoardUrl(j.url)) {
        logLine(`Dropped aggregator-board listing: "${j.title}" @ ${j.company} — real employer unknown`, 'filtered');
        return false;
      }
      // Flag search result pages — keep if from a known ATS (still useful), drop generic search/profile pages
      if (isSearchUrl(j.url)) {
        if (KNOWN_ATS_RE.test(j.url)) {
          j.url_is_search_page = true; // flag but keep
        } else {
          logLine(`Dropped junk URL: ${j.title} @ ${j.company}`, 'filtered');
          return false;
        }
      }
      // Deduplicate by URL first (most reliable), then company+title as fallback
      if (j.url) {
        // Normalize URL: strip protocol, prefix variants, query params, trailing slash.
        // Order matters: HN normalization must happen BEFORE query-param stripping because
        // the comment ID lives in the query string (?id=XXXXXX) and would be lost otherwise.
        let normUrl = j.url.toLowerCase()
          .replace(/^https?:\/\//, '')
          .replace(/^(www\.|job-boards\.|boards\.|jobs\.)/, '');
        // HN: convert item?id=XXXXXX → hn/XXXXXX before stripping query params
        normUrl = normUrl.replace(/^news\.ycombinator\.com\/item\?id=(\d+).*$/, 'hn/$1');
        // Preserve job-identifying query params before stripping the rest. Many companies host
        // Greenhouse via a custom domain (e.g. pinterestcareers.com/jobs/?gh_jid=7890197) where
        // the query string is the ONLY thing distinguishing one job's URL from another — the
        // path is identical for every posting. Blindly stripping all query params collapsed every
        // job at such a company down to one shared "base URL" string, so only whichever job
        // happened to be processed first survived dedup and every other one (e.g. 30 of 31
        // matching Pinterest listings) was silently deleted as a false duplicate.
        const jobIdParam = normUrl.match(/[?&](gh_jid|jvi|jobid|job_id|gh_src)=([^&]+)/);
        normUrl = normUrl
          .replace(/[?#].*$/, '')
          .replace(/\/$/, '');
        if (jobIdParam) normUrl += '::' + jobIdParam[1] + '=' + jobIdParam[2];
        if (seenUrls.has(normUrl)) return false;
        seenUrls.add(normUrl);
      }
      const key = (j.company + '|' + normTitle(j.title || '')).replace(/\s/g, '');
      if (seenKeys.has(key)) return false;
      seenKeys.add(key);
      return true;
    });
    if (_unconfirmedWeb) logLine(`Hid ${_unconfirmedWeb} web find${_unconfirmedWeb === 1 ? '' : 's'} copied onto listing sites like Indeed, with no job description to read`, 'filtered');

    // Second-pass cross-source dedup: catches the same job reported twice by DIFFERENT sources —
    // e.g. the ATS board says "Content Quality Analyst, Music" and AI web search says "Content
    // Quality Analyst". Merges only when one is an ATS-direct (_raw) listing and the other is not,
    // AND one normalized title is a prefix of the other. This used to key on company + the first 3
    // title words regardless of source, which silently deleted DISTINCT roles at the same company
    // that just share an opening ("Senior Product Manager, Catalog" was dropped as a duplicate of
    // "Senior Product Manager, Ads Quality") — a simulation across the tracked boards showed ~74
    // real jobs (about 1 in 5) lost this way, with no log line and no entry in the filtered list.
    {
      const byCo = new Map(); // company -> [{ job, nt }]
      const toKeep = new Set();
      for (const j of allJobs) {
        const co = (j.company || '').toLowerCase().replace(/\s+/g, '');
        const nt = normTitle(j.title || '');
        const list = byCo.get(co) || [];
        const match = list.find(e => nt && e.nt && !!e.job._raw !== !!j._raw && (nt.startsWith(e.nt) || e.nt.startsWith(nt)));
        if (!match) {
          list.push({ job: j, nt });
          byCo.set(co, list);
          toKeep.add(j);
        } else {
          const existing = match.job;
          // Prefer ATS-verified (url_verified:true) over a non-verified web-search result
          if (j.url_verified && !existing.url_verified) {
            toKeep.delete(existing);
            match.job = j; match.nt = nt;
            toKeep.add(j);
          }
          logLine(`Cross-source dedup: "${j.title}" @ ${j.company} (${j.source} ≈ ${existing.source})`, 'filtered');
        }
      }
      allJobs = allJobs.filter(j => toKeep.has(j));
    }

    const badTZ = [/\bPST\b/i,/\bPDT\b/i,/\bPacific\s*Time/i,/\bMST\b/i,/\bMDT\b/i,/\bMountain\s*Time/i,/based in (San Francisco|SF|Seattle|Los Angeles|LA|Portland|Denver)\b/i];
    const tzFiltered = [];
    allJobs = allJobs.filter(j => {
      const str = (j.location || '') + ' ' + (j.why || '');
      if (TUNED ? badTZ.some(p => p.test(str)) : remoteWrongTz(str.toLowerCase())) { tzFiltered.push(`${j.title} @ ${j.company}`); searchDropped.push({ ...j, _dropReason: 'PST/MT timezone' }); return false; }
      // Hybrid is only workable within commuting range, so drop it elsewhere — but the Boston metro is more than the
      // word "Boston" (Cambridge, Somerville, ... Insurify's "Cambridge, MA - Hybrid" was dropped), and a posting that
      // also lists an explicit US-remote option ("United States (Remote)") isn't hybrid-only.
      const _bostonMetro = /boston|cambridge|somerville|brookline|quincy|waltham|watertown|newton|medford|malden|everett|chelsea|braintree|needham|dedham|woburn|lexington|burlington|framingham|natick|, ma\b|massachusetts/i;
      const _usRemoteOption = /\b(united states|usa|us)\s*\(remote\)|\bremote in the us\b|\bremote\s*(?:or|\/|,|and)\s*hybrid\b|\bhybrid\s*(?:or|\/|,|and)\s*remote\b/i;
      if (/hybrid/i.test(str) && !(TUNED ? _bostonMetro : getHomeRe()).test(str) && !_usRemoteOption.test(j.location || '')) { tzFiltered.push(`${j.title} @ ${j.company} (hybrid)`); searchDropped.push({ ...j, _dropReason: 'Non-Boston hybrid' }); return false; }
      return true;
    });
    if (tzFiltered.length) tzFiltered.forEach(n => logLine(`Filtered: ${n}`, 'filtered'));

    // Tidy names: "WHOOP (Ashby)" -> "WHOOP", "ZoomInfo Technologies LLC" -> "ZoomInfo Technologies", stray spaces in titles
    allJobs = allJobs.map(j => {
      const company = _cleanCompany(j.company), title = String(j.title || '').replace(/\s+/g, ' ').trim();
      return company === j.company && title === j.title ? j : { ...j, company, title };
    });

    // Drop dismissed jobs — respect permanent dismissals across searches
    const dismissed = getSet(KEYS.dismissed);
    const dismissedBefore = allJobs.length;
    allJobs = allJobs.filter(j => !j.url || !dismissed.has(j.url));
    const dismissedDropped = dismissedBefore - allJobs.length;
    if (dismissedDropped > 0) logLine(`Skipped ${dismissedDropped} previously dismissed listing${dismissedDropped > 1 ? 's' : ''}`, 'filtered');

    // Drop user-blocklisted companies
    const blockedCos = getBlockedCompanies();
    if (blockedCos.length) {
      const blockedBefore = allJobs.length;
      allJobs = allJobs.filter(j => {
        const co = (j.company || '').toLowerCase();
        // Word-boundary match so "Meta" doesn't accidentally block "MetaData Inc"
        return !blockedCos.some(b => new RegExp(`(?<![a-z0-9])${b.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?![a-z0-9])`, 'i').test(co));
      });
      const blockedDropped = blockedBefore - allJobs.length;
      if (blockedDropped > 0) logLine(`Dropped ${blockedDropped} blocked company listing${blockedDropped > 1 ? 's' : ''}`, 'filtered');
    }

    // Drop jobtogether and rex.zone listings
    allJobs = allJobs.filter(j => !/jobtogether|rex\.zone/i.test(j.url || ''));

    // Drop URLs that look like articles, blog posts, or news rather than job postings
    const articlePattern = /\/(blog|news|article|press|post|insights|resources|learn|guides|about|story|culture|podcast|webinar|case-study|whitepaper)(s)?\//i;
    const jobPattern = /\/(job|jobs|career|careers|position|posting|opening|apply|requisition|gh_jid|lever\.co|greenhouse|workday|icims|taleo|bamboohr|jobvite|smartrecruiters|wellfound|otta\.com)/i;
    const artBefore = allJobs.length;
    allJobs = allJobs.filter(j => {
      const url = j.url || '';
      if (articlePattern.test(url) && !jobPattern.test(url)) {
        logLine('Dropped article URL: ' + j.company + ' (' + url.substring(0, 60) + '...)', 'filtered');
        return false;
      }
      return true;
    });
    const artDropped = artBefore - allJobs.length;
    if (artDropped > 0) logLine(`Dropped ${artDropped} article/blog URL${artDropped > 1 ? 's' : ''}`, 'filtered');

    // Drop crypto/web3/blockchain companies
    const cryptoPattern = /\bcoinbase\b|\bbinance\b|\bkraken\b|\bgemini\b|\bbitfinex\b|\bbitget\b|\bbybit\b|\bokx\b|\bcrypto\.com\b|\bcryptocurrency\b|\bblockchain\b|\bweb3\b|\bdefi\b|\bnft\b|\bdao\b|\bsolana\b|\bethereum\b|\bpolygon\b|\bavalanche\b|\bchainalysis\b|\banchorage\b|\bfigment\b|\bcoinlist\b|\bopensea\b|\bcoingecko\b|\bcoinmarketcap\b|\bbitpanda\b|\bcoingate\b|\bcircle\.com\b|\bpaxos\b|\bbitgo\b|\bripio\b|\bledger\.com\b|\btrezor\b|\balchemy\b.{0,10}(web3|blockchain|crypto)|\binfura\b|\bmoralis\b|\bquicknode\b/i;
    const cryptoBefore = allJobs.length;
    allJobs = allJobs.filter(j => {
      if (excl('crypto') && (cryptoPattern.test(j.company || '') || cryptoPattern.test(j.industry || ''))) {
        logLine('Dropped: "' + j.title + '" @ ' + j.company + ' (crypto/web3 company)', 'filtered');
        searchDropped.push({ ...j, _dropReason: 'Crypto/web3' });
        return false;
      }
      return true;
    });
    const cryptoDropped = cryptoBefore - allJobs.length;
    if (cryptoDropped > 0) logLine(`Dropped ${cryptoDropped} crypto/web3 listing${cryptoDropped > 1 ? 's' : ''}`, 'filtered');

    // Drop internships/co-ops — candidate is a 10+ year senior professional, not a fit at any
    // title. sharedFilters already tells the AI search not to return these, but AI search doesn't
    // always follow instructions reliably (same reasoning as the crypto/gambling drops below being
    // client-side safety nets rather than trusting the prompt alone). \bintern(?:ship)?\b (not
    // \bintern\b) so this actually matches "Internship" — see excludeRe above for the same fix.
    const internPattern = /\bintern(?:ship)?\b|\bco-?op\b/i;
    const internBefore = allJobs.length;
    allJobs = allJobs.filter(j => {
      if (excl('intern') && internPattern.test(j.title || '')) {
        logLine('Dropped: "' + j.title + '" @ ' + j.company + ' (internship)', 'filtered');
        searchDropped.push({ ...j, _dropReason: 'Internship' });
        return false;
      }
      return true;
    });
    const internDropped = internBefore - allJobs.length;
    if (internDropped > 0) logLine(`Dropped ${internDropped} internship listing${internDropped > 1 ? 's' : ''}`, 'filtered');

    // Drop gambling/betting/casino companies
    const gamblingPattern = /(draftkings|fanduel|betmgm|caesars|penn interactive|rush street|pointsbet|hard rock bet|betrivers|barstool sportsbook|fanatics betting|espnbet|bet365|bovada|mgm resorts|wynn interactive|golden nugget|churchill downs|scientific games|everi|igt|lottery\.com|sportsbetting|sportsbook|online casino|igaming|i-gaming)/i;
    allJobs = allJobs.filter(j => {
      if (excl('gambling') && (gamblingPattern.test(j.company || '') || gamblingPattern.test(j.industry || ''))) {
        logLine('Dropped: "' + j.title + '" @ ' + j.company + ' (gambling/betting industry)', 'filtered');
        searchDropped.push({ ...j, _dropReason: 'Gambling/betting' });
        return false;
      }
      return true;
    });

    // Drop BPO / outsourcing companies — their "Remote" roles are almost always Philippines/India
    const bpoPattern = /\btaskus\b|\bteleperformance\b|\bconcentrix\b|\bttec\b|\bsutherland\b|\bconduent\b|\balorica\b|\bfoundever\b|\bmajortel\b|\bsitel\b|\biosykes\b|\btranscom\b|\bresultscx\b|\bibex\b|\bhelpware\b|\bicontact\b|\barisenow\b|\bvxI\b/i;
    const bpoBefore = allJobs.length;
    allJobs = allJobs.filter(j => {
      if (bpoPattern.test(j.company || '')) {
        searchDropped.push({ ...j, _dropReason: 'BPO company (likely non-US remote)' });
        return false;
      }
      return true;
    });
    const bpoDropped = bpoBefore - allJobs.length;
    if (bpoDropped > 0) logLine(`Dropped ${bpoDropped} BPO/outsourcing listing${bpoDropped > 1 ? 's' : ''}`, 'filtered');

    // Drop defense / government contractor roles — clearance required, DoD, etc.
    const defensePattern = /\b(security clearance|clearance required|ts\/sci|top secret|secret clearance|dod\b|department of defense|government contractor|defense contractor|cleared candidate|must be clearable|itar\b|classified work|national security.*position|anduril|palantir\b|l3harris|booz allen|saic\b|leidos|caci\b|general dynamics|northrop grumman|raytheon|lockheed)\b/i;
    const defenseBefore = allJobs.length;
    allJobs = allJobs.filter(j => {
      const hay = `${j.title || ''} ${j.company || ''} ${j.status_detail || ''} ${j.why || ''}`.toLowerCase();
      if (excl('gov') && defensePattern.test(hay)) {
        searchDropped.push({ ...j, _dropReason: 'Defense/government contractor role' });
        logLine('Dropped: "' + j.title + '" @ ' + j.company + ' (defense/clearance role)', 'filtered');
        return false;
      }
      return true;
    });
    const defenseDropped = defenseBefore - allJobs.length;
    if (defenseDropped > 0) logLine(`Dropped ${defenseDropped} defense/clearance listing${defenseDropped > 1 ? 's' : ''}`, 'filtered');

    // Flag APAC-heavy companies where "Remote" often means Singapore/Seoul/Tokyo — mark location unverified
    const apacCoPattern = /\btiktok\b|\bbytedance\b|\bgrab\b|\bsea\b(?!\s*of)|\bshopee\b|\brakuten\b|\bline\b.{0,8}(corp|pay|app)|\bkakao\b|\bnexon\b|\bncsoft\b|\bkrafton\b|\bnetmarble\b/i;
    allJobs = allJobs.map(j => {
      if (apacCoPattern.test(j.company || '') && !/\b(united states|us|usa|remote|new york|san francisco|los angeles|seattle|austin|chicago|boston)\b/i.test(j.location || '')) {
        return { ...j, location_unverified: true, status_detail: `⚠ ${j.company} has large APAC offices. Verify this role is US-based. ${j.status_detail || ''}`.trim() };
      }
      return j;
    });

    // Drop non-US/non-EU locations — India, APAC, etc., and optionally UK/Europe
    // "Remote" with no country is fine; "Remote - India" or "Noida, India" is not
    // Require country context for cities that exist in both the US and abroad
    // e.g. "Dublin, OH" → keep; "Dublin, Ireland" or bare "Dublin" → drop when UK/EU off
    // _LOC_NONUS/_LOC_UKEU imported from location-data.js — this filter previously had its own
    // hand-copied, even-narrower versions (_ppNonUSBase/_ppUKEUBase) missing most of Latin
    // America, the Middle East, Southeast Asia, and most EU member states (found via a real
    // example: a Bulgaria-remote job matched neither the old copy here nor the old isUKEU copy
    // elsewhere, so it fell through as if it were an ambiguous US-remote listing).
    const nonUSPattern = getRegion().ukeu
      ? new RegExp(_LOC_NONUS, 'i')
      : new RegExp(_LOC_NONUS + '|' + _LOC_UKEU, 'i');
    allJobs = allJobs.filter(j => {
      const loc = _expandLocCountryCode((j.location || '').toLowerCase());
      // A posting that lists a US option alongside foreign ones ("UK Remote / US Remote", "Remote in the US, ...",
      // "Vancouver, Washington, United States") is eligible, as are US cities that share a name with foreign ones
      // ("Dublin, OH"). Previously any foreign place name dropped the whole job.
      const _usOption = /\b(united states( of america)?|usa|u\.s\.a?\.?|us)\b|remote in the us/i.test(loc)
        || /\b(dublin|birmingham|manchester|athens|rome|paris|london|berlin|cambridge|lisbon|santiago|wellington|vancouver)\b[, ]+\s*(al|ak|az|ar|ca|co|ct|de|fl|ga|hi|id|il|in|ia|ks|ky|la|me|md|ma|mi|mn|ms|mo|mt|ne|nv|nh|nj|nm|ny|nc|nd|oh|ok|or|pa|ri|sc|sd|tn|tx|ut|vt|va|wa|wv|wi|wy)\b/i.test(loc);
      if (nonUSPattern.test(loc) && !_usOption) {
        const _isUKEU = new RegExp(_LOC_UKEU, 'i').test(loc);
        searchDropped.push({ ...j, _dropReason: _isUKEU ? 'UK/EU location (enable UK/EU toggle to include)' : 'Non-US location' });
        logLine(`Dropped: "${j.title}" @ ${j.company} (${_isUKEU ? 'UK/EU' : 'non-US'}: ${j.location})`, 'filtered');
        return false;
      }
      return true;
    });

    // Drop jobs with no URL at all (not even a careers page)
    const beforeFilter = allJobs.length;
    allJobs = allJobs.filter(j => j.url && j.url.length > 10);
    const dropped = beforeFilter - allJobs.length;
    if (dropped > 0) logLine(`Dropped ${dropped} listings with no URL found`, 'filtered');

    // Drop by employment type (respects user's Full-time / Part-time / Contract settings)
    await enrichEmploymentTypes(allJobs, signal);
    const empTypeBefore = allJobs.length;
    allJobs = allJobs.filter(j => {
      if (!empTypeAllowsJob(j)) {
        const reason = /part.?time/i.test(j.type || j.title || '') ? 'Part-time' : 'Contract/temp';
        logLine(`Dropped: "${j.title}" @ ${j.company} (${reason})`, 'filtered');
        searchDropped.push({ ...j, _dropReason: reason });
        return false;
      }
      return true;
    });
    const empTypeDropped = empTypeBefore - allJobs.length;
    if (empTypeDropped > 0) logLine(`Dropped ${empTypeDropped} listing${empTypeDropped > 1 ? 's' : ''} by employment type filter`, 'filtered');

    // Drop language translation / interpreter roles — not relevant (keep localization *quality/ops* roles)
    const translationBefore = allJobs.length;
    allJobs = allJobs.filter(j => {
      const title = j.title || '';
      if (_otherLanguageTitle(title)) {
        searchDropped.push({ ...j, _dropReason: 'Language-specific role' });
        return false;
      }
      if ((TUNED || !/translat|interpret/.test(_ownText())) && /\btranslator\b|\binterpreter\b|\blanguage\s+(teacher|tutor|instructor|specialist)\b|\btranslation\s+(spec|coord|work|proj|serv)/i.test(title)) {
        searchDropped.push({ ...j, _dropReason: 'Language translation' });
        return false;
      }
      return true;
    });
    const translationDropped = translationBefore - allJobs.length;
    if (translationDropped > 0) logLine(`Dropped ${translationDropped} language translation role${translationDropped > 1 ? 's' : ''}`, 'filtered');

    // Hard-drop jobs where salary is confirmed AND max is below the user's minimum
    // "Confirmed" = both min and max are present (not an estimate), so we're certain it's out of range
    if (minSal > 0) {
      const salBefore = allJobs.length;
      allJobs = allJobs.filter(j => {
        if (j.salary_max >= 10000 && j.salary_max < minSal * SALARY_FLOOR_FRACTION) {
          // 15% buffer: drop only when clearly below, not just a rounding difference
          const fmt = `$${Math.round(j.salary_max / 1000)}k max`;
          logLine(`Dropped: "${j.title}" @ ${j.company} (salary ${fmt} below your minimum)`, 'filtered');
          searchDropped.push({ ...j, _dropReason: `Salary ${fmt} below minimum` });
          return false;
        }
        return true;
      });
      const salDropped = salBefore - allJobs.length;
      if (salDropped > 0) logLine(`Dropped ${salDropped} listing${salDropped > 1 ? 's' : ''} with confirmed salary below minimum`, 'filtered');
    }

    // Drop pure software engineering roles
    const sweBefore = allJobs.length;
    // Drop pure research/engineering roles. Note: "lead researcher" is only dropped when it's NOT
    // preceded by a quality/content/data context (e.g. "Lead Researcher, Content Quality" should survive).
    // "machine learning manager", "data science manager" etc. are manager-of-engineers roles —
    // not a fit regardless of team domain. Excluded here so they don't survive to the engMgrPattern cap.
    // "analytics" added to the engineer-prefix alternation — "Analytics Engineer" requires real
    // ETL/SQL-pipeline coding (dbt, warehouse modeling) and was slipping through entirely since
    // "analytics" wasn't in the original prefix list, despite "data engineer" already being covered.
    // "developer advocate"/"developer relations"/"technical evangelist" added as their own clause —
    // a completely different discipline (technical evangelism/community), not analytics or content
    // ops, that had no matching exclusion anywhere and could still score 90+ on resume keyword
    // overlap with words like "content," "community," or "data" appearing incidentally in the JD.
    // NOTE: "data scientist" is deliberately NOT in the \s+scientist\b exclusion below — unlike
    // ML/AI/NLP/Applied Scientist (genuinely deep-ML-research titles, not a fit), "Data Scientist"
    // is one of this candidate's own actively-searched-for target titles (see the 'data-science'
    // preset in _ROLE_SEARCH_META, which explicitly includes "data scientist" as a search term).
    // Having it here silently dropped every "Data Scientist" listing the app was simultaneously
    // searching for — found via a real example ("Data Scientist - Search" @ Nextdoor, a role
    // squarely in this candidate's wheelhouse, dropped as "software engineering role").
    // \b(staff|senior|...)\s+engineer\b catches the reversed title order excludeRe was just fixed
    // for ("Staff Engineer - Recommendations" @ VRChat) — same duplication-drift class of bug as
    // that fix, applied here too so AI-search-sourced jobs don't have a gap direct-fetched ones don't.
    const swePattern = /\b(software|backend|frontend|front[- ]?end|full[- ]?stack|platform|infrastructure|devops|site[- ]reliability|sre|machine[- ]learning|ml|data|analytics)\s+(engineer|developer|engineering|swe|sde)\b|\b(staff|senior|principal|sr\.?|lead|associate)\s+engineer\b(?!.{0,20}quality)|\b(swe|sde|mle)\b|\b(ux|user|market|qualitative|quantitative)\s+research(er)?\b|\b(senior|staff|principal|lead)\s+researcher\b(?!.{0,30}(quality|content|data|curation|eval))|\bresearch\s+(scientist|engineer)[\/\-\s]|\bresearch\s+scientist\b|\bresearch\s+engineer\b|\bapplied\s+scientist\b|\b(ai|ml|nlp|cv|applied|research)\s+researcher\b|\b(ml|ai|nlp|applied)\s+scientist\b|\b(machine[\s-]?learning|ml|data[\s-]?science|applied[\s-]?science)\s+manager\b|\bdeveloper\s+advocate\b|\bdeveloper\s+relations\b|\btechnical\s+evangelist\b|\bdirector\b|\bvp\b|vice.president|\bhead\s+of\b/i;
    allJobs = allJobs.filter(j => {
      const title = j.title || '';
      // Gartner/Forrester-style "Director Analyst", "Sr Director Analyst", "VP Analyst" are individual research-analyst titles, not people managers
      const _icAnalyst = /\b(?:sr\.?\s+|senior\s+)?(?:director|vp|vice president),?\s+analyst\b/i.test(title);
      if (excl('engineering') && !_icAnalyst && !_isUserTitle(title) && swePattern.test(title)) {
        const _why = /\bdirector\b|\bvp\b|vice.president|\bhead\s+of\b/i.test(title) ? 'Director / VP / Head of'
          : /research|scientist/i.test(title) ? 'Research / ML scientist role' : 'Engineering role';
        logLine(`Dropped: "${title}" @ ${j.company} (${_why.toLowerCase()})`, 'filtered');
        searchDropped.push({ ...j, _dropReason: _why });
        return false;
      }
      if (_noiseTitle(title)) {
        logLine(`Dropped: "${title}" @ ${j.company} (HR / call-center / recruiting title)`, 'filtered');
        searchDropped.push({ ...j, _dropReason: 'HR / call-center / recruiting' });
        return false;
      }
      if (isTalentPoolPosting(j)) {
        logLine(`Dropped: "${title}" @ ${j.company} (talent-pool placeholder, not an opening)`, 'filtered');
        searchDropped.push({ ...j, _dropReason: 'Talent pool / not an active opening' });
        return false;
      }
      return true;
    });
    const sweDropped = sweBefore - allJobs.length;
    if (sweDropped > 0) logLine(`Dropped ${sweDropped} software engineering role${sweDropped > 1 ? 's' : ''}`, 'filtered');

    // Drop pure design roles (when the user excludes design) — UX/visual design/prototyping skills,
    // regardless of seniority/location/salary fit (no exclusion existed for this title family before,
    // letting e.g. "Senior Product Designer" fall through with a default mid-range role score).
    const designBefore = allJobs.length;
    const designPattern = /\b(product|ux|ui|visual|graphic|brand|interaction|industrial|motion)\s+designer\b|\bdesigner\s*,|\bdesign\s+lead\b|\bhead\s+of\s+design\b/i;
    allJobs = allJobs.filter(j => {
      const title = j.title || '';
      if (excl('design') && designPattern.test(title)) {
        logLine(`Dropped: "${title}" @ ${j.company} (design role)`, 'filtered');
        searchDropped.push({ ...j, _dropReason: 'Design role' });
        return false;
      }
      return true;
    });
    const designDropped = designBefore - allJobs.length;
    if (designDropped > 0) logLine(`Dropped ${designDropped} design role${designDropped > 1 ? 's' : ''}`, 'filtered');

    // Hard-cap scores for sales-oriented titles — not a fit regardless of company.
    // Added "ops"/"operations"/"partnerships" suffixes — "Sales Ops Analyst" and "Partnerships
    // Lead" titles were slipping past entirely (only manager/director/rep/specialist/etc were
    // covered), even though the AI's own "why" text correctly identified them as CRM/sales-process
    // mismatches while still scoring 87+ since nothing forced score_role down.
    // "quota[- ]carry(?:ing)?" not "quota[- ]carry\b" — the plain version never matches the far more
    // common real-world phrasing "quota-carrying" (no boundary between "carry" and "ing"), same
    // word-boundary pitfall as "europe"/"European" and "intern"/"internship" found elsewhere this
    // session — meaning most actual quota-carrying sales postings were slipping past this exclusion.
    const salesPattern = /\baccount\s+executive\b|\bsales\s+(manager|director|engineer|rep|representative|specialist|lead|associate|consultant|executive|development|ops|operations)\b|\b(business\s+development|partnerships?\s+(lead|manager|director)|bdr|sdr|inside\s+sales|field\s+sales|enterprise\s+sales|commercial\s+sales|revenue\s+manager|quota[- ]carry(?:ing)?)\b/i;
    allJobs = allJobs.map(j => {
      if (excl('sales') && salesPattern.test(j.title || '')) {
        const cappedRole = Math.min(j.score_role || 0, 5);
        const roleDiff = cappedRole - (j.score_role || 0);
        if (roleDiff < 0) {
          logLine('Score-capped: "' + j.title + '" @ ' + j.company + ' (sales role, low fit)', 'capped');
          return { ...j, score_role: cappedRole, _roleCap: 5, score: Math.max(0, (j.score || 0) + roleDiff) };
        }
      }
      return j;
    });

    // Hard-cap scores for Product Marketing titles — a distinct GTM/messaging/demand-gen
    // discipline, not product strategy or analytics. The AI's own "why" text routinely flags
    // these as mismatches ("candidate lacks product marketing and demand generation experience")
    // yet nothing forced score_role down, letting them reach "strong match" on salary/location alone.
    const productMarketingPattern = /\bproduct\s+marketing\b/i;
    allJobs = allJobs.map(j => {
      if (TUNED && productMarketingPattern.test(j.title || '')) {
        const cappedRole = Math.min(j.score_role || 0, 8);
        const roleDiff = cappedRole - (j.score_role || 0);
        if (roleDiff < 0) {
          logLine('Score-capped: "' + j.title + '" @ ' + j.company + ' (product marketing, GTM/demand-gen, not analytics)', 'capped');
          return { ...j, score_role: cappedRole, _roleCap: 8, score: Math.max(0, (j.score || 0) + roleDiff) };
        }
      }
      return j;
    });

    // Hard-cap scores for AI safety/policy/enforcement titles — candidate has LLM/content
    // evaluation experience but no safety-policy, enforcement, or research-risk-domain background.
    // These routinely score 90+ because "eval"/"trust and safety" keyword overlap from the
    // content-ops search preset gives generous role/skills credit, then Anthropic-tier salary
    // ($250k+) and full-remote push the total the rest of the way — despite the AI's own "why"
    // text hedging heavily ("adjacent... but emphasis on research/risk domain rather than
    // analytics or strategy", "requires deep AI safety and policy expertise").
    const safetyPolicyPattern = /\bsafeguards?\b|\bsafety\s+(evaluations?|enforcement|polic\w*)\b|\btrust\s*(&|and)\s*safety\b|\bpolicy\s+(enforcement|analyst|specialist)\b|\brisk\s+(enforcement|analyst)\b|\bresearch\s+operations?\b/i;
    allJobs = allJobs.map(j => {
      if (TUNED && safetyPolicyPattern.test(j.title || '')) {
        const cappedRole = Math.min(j.score_role || 0, 8);
        const roleDiff = cappedRole - (j.score_role || 0);
        if (roleDiff < 0) {
          logLine('Score-capped: "' + j.title + '" @ ' + j.company + ' (AI safety/policy/research-ops, no domain experience)', 'capped');
          return { ...j, score_role: cappedRole, _roleCap: 8, score: Math.max(0, (j.score || 0) + roleDiff) };
        }
      }
      return j;
    });

    // Product Manager titles previously got a dedicated blanket hard-cap here regardless of
    // seniority or domain (e.g. a Trust & Safety or Search PM role scored the same as a generic
    // enterprise-SaaS PM). Removed per explicit direction: PM roles should score on their own
    // title/skills/industry merits like anything else, not be blanket-suppressed. Director/VP/
    // Head of Product roles are still caught by leadershipPattern above, unaffected by this removal.
    // Hard-cap scores for Engineering Manager titles — requires managing engineers
    // Catches engineering/ML/science manager titles — the role requires managing engineers,
    // which the user has excluded. "Machine Learning Manager" and "Data Science Manager" were missing
    // from the original pattern and scored as generic roles (12/13 default), inflating their score.
    // Skills are also capped (not just role/seniority) so the default 13 doesn't pad the total.
    const engMgrPattern = /\b(engineering|software|platform|infrastructure|data|ml|ai|machine[\s-]?learning|data[\s-]?science|applied[\s-]?science|research[\s-]?science)\s+manager\b|\bmanager\s*,?\s*(engineering|software|platform)\b|\b(director|vp|head)\s+of\s+(engineering|software|platform|infrastructure|machine[\s-]?learning|data[\s-]?science)\b/i;
    allJobs = allJobs.map(j => {
      if ((excl('people-mgmt') || excl('engineering')) && !_isUserTitle(j.title || '') && engMgrPattern.test(j.title || '')) {
        const cappedRole     = Math.min(j.score_role     || 0, 6);
        const cappedSkills   = Math.min(j.score_skills   || 0, 6);
        const cappedSeniority = Math.min(j.score_seniority || 0, 6);
        const roleDiff  = cappedRole     - (j.score_role     || 0);
        const skillDiff = cappedSkills   - (j.score_skills   || 0);
        const senDiff   = cappedSeniority - (j.score_seniority || 0);
        if (roleDiff < 0 || skillDiff < 0 || senDiff < 0) {
          logLine('Score-capped: "' + j.title + '" @ ' + j.company + ' (Engineering/ML Manager - requires managing engineers)', 'capped');
          return { ...j, score_role: cappedRole, score_skills: cappedSkills, score_seniority: cappedSeniority, _roleCap: 6, _seniorityCap: 6, score: Math.max(0, (j.score || 0) + roleDiff + skillDiff + senDiff) };
        }
      }
      return j;
    });
    // Cap scores for genuine people-manager titles — candidate wants IC roles only.
    // Previously this matched ANY title containing "manager" unless it hit a narrow allow-list of
    // domain keywords — which is backwards. The overwhelming majority of "___ Manager" titles in
    // tech (Product Manager, Program Manager, Operations Manager, Account Manager, Category
    // Manager, Revenue/Sales Ops Manager, Regulatory Operations Manager...) do NOT manage direct
    // reports; "Manager" there describes owning a product/process/function, not a team. Found via
    // a real example: dozens of legitimately relevant listings (Product Manager, Trust & Safety
    // Tools PM, Sales Ops Manager, Regulatory Operations Manager) were all getting capped and
    // mislabeled "people-manager — IC only" even though none of them manage people.
    // Now requires an actual positive signal instead: a standalone "Manager"/"Senior Manager"
    // title (the traditional generic people-leadership title with no functional qualifier), or an
    // explicit "Manager of/managing a team/people/direct reports" phrasing. Domain-specific
    // functional-manager titles (Engineering Manager, Data Science Manager, etc.) are still caught
    // earlier by swePattern/leadershipPattern above and never reach this check.
    const peopleManagerPattern = /^\s*(senior|sr\.?|staff|principal|general)?\s*manager\s*(,|-|$)|\bmanager\s+of\s+(a\s+)?(team|people|staff|analysts|engineers|associates|direct\s+reports)\b|\bpeople\s+manager\b|\bteam\s+manager\b|\bmanages?\s+(a\s+)?team\b|\bdirect\s+reports\b/i;
    // Director/VP/Head are always leadership roles regardless of domain — cap them hard.
    // These should have been dropped by swePattern/excludeRe but may survive from older cache entries.
    const leadershipPattern = /\bdirector\b|\bvp\b|vice.president|\bhead\s+of\b/i;
    allJobs = allJobs.map(j => {
      if (excl('exec') && leadershipPattern.test(j.title || '')) {
        const cappedRole = Math.min(j.score_role || 0, 4);
        const cappedSkills = Math.min(j.score_skills || 0, 4);
        const cappedSeniority = Math.min(j.score_seniority || 0, 4);
        const roleDiff = cappedRole - (j.score_role || 0);
        const skillDiff = cappedSkills - (j.score_skills || 0);
        const senDiff = cappedSeniority - (j.score_seniority || 0);
        if (roleDiff < 0 || skillDiff < 0 || senDiff < 0) {
          logLine('Score-capped: "' + j.title + '" @ ' + j.company + ' (Director/VP/Head, IC only)', 'capped');
          return { ...j, score_role: cappedRole, score_skills: cappedSkills, score_seniority: cappedSeniority, _roleCap: 4, _seniorityCap: 4, score: Math.max(0, (j.score || 0) + roleDiff + skillDiff + senDiff) };
        }
      }
      if (excl('people-mgmt') && (peopleManagerPattern.test(j.title || '') || peopleManagerPattern.test(j.description || ''))) {
        const cappedRole     = Math.min(j.score_role     || 0, 8);
        const cappedSkills   = Math.min(j.score_skills   || 0, 8);
        const cappedSeniority = Math.min(j.score_seniority || 0, 8);
        const roleDiff  = cappedRole     - (j.score_role     || 0);
        const skillDiff = cappedSkills   - (j.score_skills   || 0);
        const senDiff   = cappedSeniority - (j.score_seniority || 0);
        if (roleDiff < 0 || skillDiff < 0 || senDiff < 0) {
          logLine('Score-capped: "' + j.title + '" @ ' + j.company + ' (people-manager, IC only)', 'capped');
          return { ...j, score_role: cappedRole, score_skills: cappedSkills, score_seniority: cappedSeniority, _roleCap: 8, _seniorityCap: 8, score: Math.max(0, (j.score || 0) + roleDiff + skillDiff + senDiff) };
        }
      }
      return j;
    });

    setScoringContext(allJobs);
    // Correct location scores + normalize all dims — reuses the same function as loadCache
    allJobs = allJobs.map(j => {
      const updated = normalizeJobScore(j, minSal);
      const locUnverified = j.location_unverified || (isAggregatorSource(j.source) && !/hybrid|on.?site|in.?office/.test((j.location || '').toLowerCase()));
      const isBuiltIn = /builtin\.com/i.test(j.url || '') || /built.?in/i.test(j.source || '');
      const statusDetail = isBuiltIn
        ? `⚠ BuiltIn listings can expire silently. Verify this is still open. ${j.status_detail || ''}`.trim()
        : j.status_detail;
      return { ...updated, location_unverified: locUnverified, status_detail: statusDetail };
    });

    // No connection, or it dropped partway: most boards failed, so these results are a fraction of the real
    // list. Saving them would wipe the last good one and mark everything "new" next time.
    const _previous = LS.get(KEYS.cache);
    if (_previous?.jobs?.length && (!navigator.onLine || (_boardsDone > 20 && _boardsFailed > _boardsDone / 2) || (!allJobs.length && _boardsFailed))) {
      logLine(`Couldn't reach most job boards (${_boardsFailed} of ${_boardsDone} requests failed), so your last results were kept. Check your connection and scan again.`, 'warn');
      clearInterval(liveTimer);
      _keptPrevious = true;
      applyView();
      return;
    }

    // Boards that didn't answer keep last scan's jobs instead of silently losing them.
    const _carried = carryOverFromFailedBoards(_previous?.jobs || [], allJobs, _failedBoards, Date.now(), _previous?.ts);
    if (_carried.length) {
      allJobs = [...allJobs, ..._carried];
      const _who = [...new Set(_carried.map(j => j.company))];
      logLine(`Kept ${_carried.length} job${_carried.length > 1 ? 's' : ''} from ${_who.length} board${_who.length > 1 ? 's' : ''} that didn't answer this scan (not rechecked): ${_who.slice(0, 6).join(', ')}${_who.length > 6 ? '…' : ''}`, 'filtered');
    }

    // Tag jobs that are new since the last search
    const prevUrls = new Set(LS.get(KEYS.prevUrls) || []);
    // A job that left the list for a scan (a board that didn't answer, a filter that changed) and came back is not new:
    // the pool remembers when it was first seen.
    const _pool = LS.get(KEYS.pool) || {};
    const _firstSeenBefore = u => _pool[u]?.firstSeen && Date.now() - _pool[u].firstSeen > 24 * 3600 * 1000;
    allJobs = allJobs.map(j => ({
      ...j,
      isNewThisSearch: !!j.url && !prevUrls.has(j.url) && !_firstSeenBefore(j.url)
    }));
    // Save current URLs for next search comparison
    LS.set(KEYS.prevUrls, allJobs.map(j => j.url).filter(Boolean));

    allJobs.sort((a, b) => (b.score || 0) - (a.score || 0));

    // Always verify ATS jobs flagged location_unverified (Ashby/GH/Lever self-reported "Remote"
    // that may actually be hybrid/onsite — we know these can't be trusted without checking)
    const atsUnverified = allJobs.filter(j => j.location_unverified && /remote/i.test(j.location || ''));
    if (atsUnverified.length && apiKey) {
      logLine(`Verifying ${atsUnverified.length} ATS-reported remote listing${atsUnverified.length > 1 ? 's' : ''} (location self-reported)...`);
      allJobs = await verifyCityOnlyLocations(allJobs, apiKey, signal);
      allJobs = allJobs.map(j => normalizeJobScore(j, minSal));
      allJobs.sort((a, b) => (b.score || 0) - (a.score || 0));
    } else if (document.getElementById('verifyLocToggle')?.checked) {
      logLine('Running location verification on city-only listings...');
      allJobs = await verifyCityOnlyLocations(allJobs, apiKey, signal);
      allJobs = allJobs.map(j => normalizeJobScore(j, minSal));
      allJobs.sort((a, b) => (b.score || 0) - (a.score || 0));
    }

    // Move collapsed log groups (dropped / score-capped) to end of log so they appear together
    const log = document.getElementById('progress-log');
    ['filtered', 'capped'].forEach(type => {
      const g = document.getElementById(`log-group-${type}`);
      if (g) log.appendChild(g); // re-append moves to end
    });

    renderJobs(allJobs, minSal, searchDropped);
    updatePostingWatch(allJobs, searchDropped);
    document.getElementById('footnote').style.display = 'block';
    document.getElementById('searchTime').textContent = new Date().toLocaleString('en-US', { weekday: 'long', hour: 'numeric', minute: '2-digit' });
    // Keep this in sync with reality instead of a hand-maintained sentence in index.html —
    // the search count and direct-ATS source list have both drifted from a static description
    // more than once as sources/searches were added across sessions.
    const footnoteSummaryEl = document.getElementById('footnoteSummary');
    if (footnoteSummaryEl) {
      footnoteSummaryEl.textContent = atsOnly
        ? 'These jobs come from the job boards of the companies you track.'
        : `These jobs come from the job boards of the companies you track, plus ${searches.length} web searches.`;
    }
    collapseLog(allJobs.length, searchDropped.length);

    // Persist the rendered progress-log/summary alongside the cached jobs so it survives a page
    // reload — previously the log only ever existed transiently in the DOM during the live scan
    // and was never saved, so revisiting cached results later (e.g. after a hard refresh) showed
    // no "expand log" section at all even though the results themselves loaded fine from cache.
    try {
      const _cached = LS.get(KEYS.cache);
      if (_cached) {
        const _logEl = document.getElementById('progress-log');
        const _sumEl = document.getElementById('progress-summary');
        LS.set(KEYS.cache, {
          ..._cached,
          progressLogHtml: _logEl ? _logEl.innerHTML : '',
          progressSummaryText: _sumEl ? _sumEl.textContent : '',
          scanHealth: _scanHealth,
        });
      }
    } catch(e) { console.warn('Failed to persist progress log:', e?.message); }

    // Background dead-link check — HEAD request non-ATS URLs, flag 404/410 silently
    checkDeadLinks(allJobs, signal);
    if (!dryRun) localStorage.setItem('jf_last_scan', Date.now());

  } catch (err) {
    clearInterval(liveTimer);
    if (err.name !== 'AbortError') console.error('[runSearch] scan failed:', err); // keep the stack — the on-page message alone doesn't say where
    clearLog();
    if (err.name === 'AbortError') {
      div.innerHTML = `<div class="empty"><div class="empty-h">Search stopped.</div><div class="empty-s">Hit search again whenever you're ready.</div></div>`;
    } else {
      div.innerHTML = `<div class="err">Error: ${err.message}</div>`;
    }
  } finally {
    clearInterval(liveTimer);
    window.fetch = _origFetch;
    abortController = null;
    _scanRunning = false;
    if (atsOnly && !_keptPrevious) localStorage.setItem('jf_last_ats_scan', Date.now()); // a failed scan is retried
    updateScanStatus();
    updateATSAutoStatus();
    _saveSkippedTitles();
    if (!dryRun && !_keptPrevious) { try { _trackScan?.(); } catch (e) { console.warn('[scan] tracking failed:', e?.message); } maybeAutoTitleCheck(); maybeHealBoards(); setTimeout(() => checkLayoffNews().catch(() => {}), 5000); }
    _scanBtnsIdle();
    document.getElementById('stopBtn').style.display = 'none';
  }
}

// ── Cover Letter ───────────────────────────────────────────────────────────
function setTone(tone, btn) {
  currentTone = tone;
  localStorage.setItem('jf_cl_tone', tone);
  document.querySelectorAll('.tone-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
}

function openCoverLetter(idx) {
  const job = currentJobs[idx];
  if (!job) return;
  currentJob = job;
  document.getElementById('clModalTitle').textContent = job.title;
  document.getElementById('clModalSub').textContent = job.company + ' · ' + job.location;
  document.getElementById('clOutput').innerHTML = '<span class="cl-placeholder">Click "Generate" to write a tailored cover letter for this role.</span>';
  document.getElementById('btnCopy').textContent = 'Copy';
  document.getElementById('btnCopy').classList.remove('copied');
  // Restore last used tone
  const savedTone = localStorage.getItem('jf_cl_tone') || 'professional';
  currentTone = savedTone;
  document.querySelectorAll('.tone-btn').forEach(b => {
    b.classList.toggle('active', b.textContent.toLowerCase() === savedTone);
  });
  document.getElementById('clModal').classList.add('open');
}

function closeModal() { document.getElementById('clModal').classList.remove('open'); }
document.getElementById('clModal').addEventListener('click', e => { if (e.target === document.getElementById('clModal')) closeModal(); });

async function generateCoverLetter() {
  if (!currentJob) return;
  const job = currentJob;   // the window can be closed and reopened on another job while Claude writes
  const resume = getActiveResume();
  const btn = document.getElementById('btnGenerate');
  const indicator = document.getElementById('genIndicator');
  const output = document.getElementById('clOutput');

  btn.disabled = true;
  indicator.classList.add('show');
  output.innerHTML = '';

  const toneGuide = {
    professional: 'formal and polished, appropriate for a senior-level application at a tech company',
    conversational: 'warm and natural — professional but human, like someone who genuinely enjoys their work',
    concise: 'tight and direct — no fluff, 3 short paragraphs maximum, every sentence earns its place',
    enthusiastic: 'energetic and passionate, showing genuine excitement for the role and company'
  };

  const sys = `You are an expert cover letter writer. Write tailored, compelling cover letters that get interviews.
Tone: ${toneGuide[currentTone]}.
Format: 3-4 paragraphs. Opening hook, relevant experience with specific examples, why this company/role specifically, brief closing.
Do NOT use generic phrases like "I am writing to apply" or "I believe I am a strong candidate."
Do NOT use bullet points. Flowing paragraphs only.
Reference specific things from the candidate's resume that map directly to the job.
Keep it under 400 words.`;

  const msg = `Write a cover letter for this application.

CANDIDATE RESUME:
${resume}

JOB DETAILS:
Title: ${currentJob.title}
Company: ${currentJob.company}
Location: ${currentJob.location}
Why it's a match: ${currentJob.why}
Tags/Skills: ${(currentJob.tags || []).join(', ')}
${currentJob.description ? 'Job description: ' + currentJob.description.slice(0, 6000) : ''}
${currentJob.url ? 'Posting URL: ' + currentJob.url : ''}

Write a compelling cover letter. Be specific — reference actual projects and results from the resume by name and connect it to what this company/role needs.`;

  try {
    const clKey = getKey();
    if (!clKey) { output.innerHTML = `<span style="color:#ffa199">There's no Anthropic key yet. Add one in Settings, under Claude.</span>`; btn.disabled = false; indicator.classList.remove('show'); return; }
    const res = await anthroFetch({ model: SONNET_MODEL, max_tokens: 1000, system: sys, messages: [{ role: 'user', content: msg }] });
    const letter = await _replyText(res);
    if (!letter) throw new Error('Claude sent an empty reply. Try again.');
    if (currentJob === job) output.textContent = letter;
  } catch (err) {
    if (currentJob === job) output.innerHTML = `<span style="color:#ffa199">Error: ${escapeHtml(err.message)}</span>`;
  } finally {
    btn.disabled = false;
    indicator.classList.remove('show');
  }
}

function copyCL() {
  const text = document.getElementById('clOutput').textContent;
  if (!text || text.includes('Click "Generate"')) return;
  navigator.clipboard.writeText(text).then(() => {
    const btn = document.getElementById('btnCopy');
    btn.textContent = 'Copied!';
    btn.classList.add('copied');
    setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('copied'); }, 2000);
  });
}

// One-time migration: invalidate cached resume keywords when the extraction prompt changes.
// Bump _KW_PROMPT_VER whenever the analyzeResume prompt is updated — forces a fresh analysis.
try {
  const _KW_PROMPT_VER = 3; // increment when prompt changes
  const _kwVer = parseInt(localStorage.getItem('jf_kw_prompt_ver') || '0');
  if (_kwVer < _KW_PROMPT_VER) {
    localStorage.removeItem('jf_resume_hash');    // forces checkResumeAnalysis to re-run
    localStorage.removeItem('jf_resume_keywords'); // clear stale keywords
    _resumeKwsCache = null;
    localStorage.setItem('jf_kw_prompt_ver', String(_KW_PROMPT_VER));
  }
} catch {}

_diskReady.then(() => {
  if (restoreBrowserSettings()) { location.reload(); return; }
  { const on = localStorage.getItem('jf_ats_auto') === '1'; if (_disk.jf_auto_scan !== on) LS.set('jf_auto_scan', on); }
  loadCache();
  setTimeout(() => recheckTopLinks().catch(() => {}), 3000);
  setTimeout(syncBrowserSettings, 8000);
  setInterval(syncBrowserSettings, 30 * 60 * 1000);
});
initKeyField();
renderRolePresetChips();
renderScanIndustryFilter();
showCacheStatus();
loadResumeEdits();
// Restore location + salary BEFORE initProfile so applyProfileToUI reads the correct values
if (TUNED && OWNER?.locationOptions) { const el = document.getElementById('location'); if (el) el.innerHTML = OWNER.locationOptions.map(([v, l]) => '<option value="' + escapeHtml(v) + '">' + escapeHtml(l) + '</option>').join(''); }
loadHomePrefs();
try { const sv = localStorage.getItem('jf_location'); if (sv) { const el = document.getElementById('location'); if (el) el.value = sv; } } catch {}
try { const sv = localStorage.getItem('jf_min_sal'); if (sv) { const el = document.getElementById('minSal'); if (el) el.value = sv; } } catch {}
try { initProfile(); } catch(e) { console.warn('[Init] initProfile failed:', e); }
// Re-apply once disk-backed state has settled, in case profile data arrives after the
// synchronous call above already ran. Cheap and idempotent either way.
_diskReady.then(() => { try { initProfile(); } catch(e) { console.warn('[Init] initProfile re-apply failed:', e); } });
checkResumeAnalysis();
loadBlockedCompanies();
loadCurrentEmployer();
loadCurrency();
loadWeights();
loadFreshnessCutoff();
loadEmpTypes();
loadRegion();
loadIndustryPriorities();
renderExtraKeywords();
renderAddedTitles();
renderLearnedRules();
renderFilterChips();
renderSavedSlugs();
try { const _ds = JSON.parse(localStorage.getItem('jf_dead_slugs')||'{}'); const n = (_ds.gh?.length||0)+(_ds.lever?.length||0)+(_ds.ashby?.length||0)+(_ds.workday?.length||0)+GENERIC_ATS.reduce((t,a)=>t+(_ds[a.key]?.length||0),0); const el = document.getElementById('badSlugCount'); if (el && n > 0) el.textContent = `(${n} slugs cached as dead, skipped next scan)`; } catch {}
loadScoreThreshold();
updateTabCounts();
const _savedProxy = localStorage.getItem('jf_proxy_url');
if (_savedProxy) {
  const proxyInput = document.getElementById('proxyUrlInput');
  if (proxyInput) proxyInput.value = _savedProxy;
  const proxyStatus = document.getElementById('proxyStatus');
  if (proxyStatus) { proxyStatus.textContent = 'Proxy active: ' + _savedProxy; proxyStatus.style.color = 'var(--accent2)'; }
}
checkATSAutoRefresh();
{ const t = document.getElementById('autoTitlesToggle'); if (t) t.checked = localStorage.getItem('jf_auto_titles') === '1'; }
{ const t = document.getElementById('healToggle'); if (t) t.checked = localStorage.getItem('jf_heal') === '1'; }
{ const t = document.getElementById('newsToggle'); if (t) t.checked = localStorage.getItem('jf_news') === '1'; }
async function checkForUpdate() {
  try {
    const r = await fetch(`${BACKEND}/api/version`);
    if (r.ok) document.getElementById('updateNotice').hidden = !(await r.json()).outdated;
  } catch { /* backend not running: nothing to say */ }
}
window.copyUpdateCommand = async btn => {
  const base = 'https://raw.githubusercontent.com/benjamin-cooper/jobfinder/main/';
  const cmd = /Win/i.test(navigator.platform) ? `irm ${base}install.ps1 | iex` : `curl -fsSL ${base}install.sh | bash`;
  try { await navigator.clipboard.writeText(cmd); btn.textContent = 'Copied'; }
  catch { btn.replaceWith(Object.assign(document.createElement('code'), { textContent: cmd })); }
};
checkForUpdate();
setInterval(checkForUpdate, 6 * 60 * 60 * 1000);
updateScanStatus();
// Keep "today" / "yesterday" and the day name right on a tab that stays open.
setInterval(updateScanStatus, 60 * 1000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) updateScanStatus(); });
// A tab left open for days still gets its daily scan.
setInterval(checkATSAutoRefresh, 60 * 60 * 1000);
// Tell the server a Job Finder tab is open, so the morning opener doesn't open a second one.
const _heartbeat = () => fetch(`${BACKEND}/api/heartbeat`, { method: 'POST' }).catch(() => {});
_heartbeat(); setInterval(_heartbeat, 60 * 1000);
renderFollowupBanner();

// ── Window exports (required for HTML onclick= attributes) ────────────────────
// ES module scope is not accessible from inline event handlers, so every
// publicly-called function must be explicitly attached to window.
window.toggleAuto            = toggleAuto;
window.toggleTheme           = toggleTheme;
window.toggleCfg             = toggleCfg;
window.showSetupWizard       = showSetupWizard;
window.closeSetupWizard      = closeSetupWizard;
window.wizardStep            = wizardStep;
window.generateProfileSummary = generateProfileSummary;
Object.assign(window, { openSettings, closeSettings });
Object.assign(window, { wizNext, wizTestKey, wizResumeFile, wizSaveProfile, wizSuggestCompanies, wizAddCompany, wizFinishCompanies, wizRunFirstScan });
window.setResumeMode         = setResumeMode;
window.saveResumeEdits       = saveResumeEdits;
window._saveProfileResumeHash = _saveProfileResumeHash;
window.analyzeResume         = analyzeResume;
window.regenProfileFromResume = regenProfileFromResume;
window.applyProfileToUI      = applyProfileToUI;
window.saveApiKey            = saveApiKey;
window.toggleKeyVisible      = toggleKeyVisible;
window.saveProxyUrl          = saveProxyUrl;
window.saveMinSal            = saveMinSal;
window.saveCurrency          = saveCurrency;
window.saveCurrentEmployer   = saveCurrentEmployer;
window.saveBlockedCompanies  = saveBlockedCompanies;
window.saveEmpTypes          = saveEmpTypes;
window.saveRegion            = saveRegion;
window.saveFreshnessCutoff   = saveFreshnessCutoff;
window.renderFilterChips     = renderFilterChips;
window.updateWeights         = updateWeights;
window.resetWeights          = resetWeights;
window.addIndustry           = addIndustry;
window.removeIndustry        = removeIndustry;
window.resetIndustryPriorities  = resetIndustryPriorities;
window.refreshIndustryKeywords  = refreshIndustryKeywords;
window.showIndustrySuggestions = showIndustrySuggestions;
window.hideIndustrySuggestions  = hideIndustrySuggestions;
window.selectIndustrySuggestion = selectIndustrySuggestion;
window.handleIndKey             = handleIndKey;
window._indDragStart         = _indDragStart;
window._indDragOver          = _indDragOver;
window._indDrop              = _indDrop;
window._indDragEnd           = _indDragEnd;
window.findCompanySlugs      = findCompanySlugs;
window.discoverCompanies     = discoverCompanies;
window.saveHomePrefs = saveHomePrefs;
// Console access for checking scoring by hand: __jf.score({title, company, location, description})
window.__jf = { score: j => normalizeJobScore({ ...j }, parseInt(document.getElementById('minSal')?.value) || 140000), getProfileTitles, getHomeRe, excl, buildExcludeRe, getActiveRolePreset, TUNED };
window.toggleExclusion = toggleExclusion;
window.addSlugToList         = addSlugToList;
window.addWorkdaySlugToList  = addWorkdaySlugToList;
window.removeSlug            = removeSlug;
window.setRolePreset         = setRolePreset;
window.clearProxyCache       = clearProxyCache;
window.showCacheStatus       = showCacheStatus;
window.runSearch             = runSearch;
window.stopSearch            = stopSearch;
window.toggleProgressLog     = toggleProgressLog;
window.toggleLogGroup        = toggleLogGroup;
window.setView               = setView;
window.applyView             = applyView;
window.setSourceFilter       = setSourceFilter;
window.setFilterText         = setFilterText;
window.setIndustryFilter     = setIndustryFilter;
window.updateScoreThreshold  = updateScoreThreshold;
window.clearDismissed        = clearDismissed;
window.clearStaleJobs        = clearStaleJobs;
window.dismissJob            = dismissJob;
window.toggleFavBtn          = toggleFavBtn;
window.toggleDesc            = toggleDesc;
window.toggleReasonDiff      = toggleReasonDiff;
window.toggleMoreActions     = toggleMoreActions;
window.toggleDismissReasons  = toggleDismissReasons;
window.toggleNotes           = toggleNotes;
window.saveNotes             = saveNotes;
window.saveStatusField       = saveStatusField;
window.changeStatus          = changeStatus;
window.checkActive           = checkActive;
window.checkSalary           = checkSalary;
window.handlePostingClick    = handlePostingClick;
window.openCoverLetter       = openCoverLetter;
window.closeModal            = closeModal;
window.setTone               = setTone;
window.generateCoverLetter   = generateCoverLetter;
window.copyCL                = copyCL;
window.tailorResume          = tailorResume;
window.blockCompany          = blockCompany;
window.toggleATSAuto         = toggleATSAuto;
window.renderFollowupBanner  = renderFollowupBanner;
