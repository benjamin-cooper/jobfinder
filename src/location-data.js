// Location detection constants — regexes for in-office signals and non-US filtering.
// Exported as source of truth; main.js re-declares these globals for backward compat.

/**
 * Detects explicit in-office / hybrid requirements in job descriptions.
 * Used by loadCache to immediately zero scores for jobs that say "remote"
 * on the ATS but whose description contradicts that (e.g. "3 days in office").
 */
export const _inOfficeRe = /\bin[- ]?office\b|\bon[- ]?site\b|in person\b|office days|days? (in|at) (the|our) office|\bhybrid\b.{0,30}(required|mandatory|expected|schedule|days)|must be (based|located) in\b|required to (work|be) (in|at)\b|will be (based|working) (in|from|at) (our|the)?\b|this (role|position) (is|will be) (based|located) in\b|(based|located) in (our|the) .{0,30}office|reloca(te|tion) (to|required|is)|work(ing)? from (our|the) .{1,20}office|(los angeles|new york|san francisco|chicago|seattle|austin|denver|portland|atlanta|miami|boston(?!.{0,20}remote))\b.{0,50}(office|in.?person|on.?site|required|only|based)/i;


/**
 * Non-US country/city terms for `normalizeJobScore` location field check.
 * Zeroes the location score component when a job's location string mentions
 * a non-US geography.
 */
export const _nonUsRe = /belgrade|\bserbia\b|\barmenia\b|yerevan|india(?!na)|noida|bangalore|bengaluru|hyderabad|mumbai|delhi|pune|chennai|kolkata|singapore|\bphilippines\b|manila|\bpakistan\b|\bchina\b|beijing|shanghai|\bjapan\b|tokyo|south.?korea|seoul|\bisrael\b|tel.?aviv|\bturkey\b|istanbul|\bsouth africa\b|johannesburg|toronto|vancouver|montreal|ottawa|calgary|edmonton|winnipeg|halifax|\bontario\b|\bquebec\b|\balberta\b|\bmanitoba\b|\bsaskatchewan\b|nova scotia|new brunswick|british columbia|\bcanada\b|\bmexico\b|brazil|s[aã]o.paulo|\bargentina\b|sydney|melbourne|brisbane|\baustralia\b|\bnew zealand\b|auckland|wellington|colombia|bogot[aá]|\bperu\b|\bchile\b|santiago|\becuador\b|\bvenezuela\b|caracas|\bcosta rica\b|\bpanama\b|\bguatemala\b|\bbolivia\b|\buruguay\b|\bparaguay\b|\bjamaica\b|\btrinidad\b|\bbarbados\b|\blatam\b|latin america|south america|bahrain|manama|\buae\b|dubai|abu dhabi|saudi arabia|riyadh|jeddah|\bqatar\b|doha|kuwait|jordan|amman|lebanon|beirut|\begypt\b|cairo|morocco|casablanca|\boman\b|muscat|\biraq\b|baghdad|nigeria|lagos|kenya|nairobi|ghana|accra|\bvietnam\b|ho chi minh|hanoi|\bthailand\b|bangkok|malaysia|kuala lumpur|indonesia|jakarta|\brussia\b|moscow|ukraine|kyiv|\bpakistan\b|emea|middle east/i;

/**
 * Non-US terms for loadCache's per-description scan.
 * Slightly narrower than _nonUsRe — uses \b word boundaries on ambiguous terms
 * to avoid false positives in body text. Used to zero remote verdicts when the
 * description itself mentions a non-US country.
 */
export const _cacheNonUsRe = /\bcolombia\b|\bperu\b|\bchile\b|\becuador\b|\bvenezuela\b|\bcosta rica\b|\bpanama\b|\bguatemala\b|\bbolivia\b|\buruguay\b|\bparaguay\b|\bjamaica\b|\btrinidad\b|\bbarbados\b|\blatam\b|latin america|south america|\bindia\b|\bsingapore\b|\bphilippines\b|\bpakistan\b|bahrain|manama|\buae\b|dubai|abu dhabi|saudi arabia|riyadh|jeddah|\bqatar\b|doha|kuwait|\bjordan\b|amman|lebanon|beirut|\begypt\b|cairo|morocco|casablanca|\boman\b|muscat|\biraq\b|baghdad|nigeria|lagos|kenya|nairobi|ghana|accra|\bvietnam\b|\bthailand\b|malaysia|indonesia|\brussia\b|ukraine|emea|middle east|\bnew zealand\b|\bcanada\b|toronto|vancouver|montreal|ottawa|calgary|edmonton|winnipeg|halifax|\bontario\b|\bquebec\b|\balberta\b|\bmanitoba\b|\bsaskatchewan\b|nova scotia|new brunswick|british columbia/i;

/**
 * Non-US location string for building the ATS-fetch filter regex via `_buildLocRe()`.
 * Covers: APAC, Americas, MENA, EMEA, Oceania.
 * Used both with and without UK/EU (which `_buildLocRe` adds based on getRegion().ukeu).
 */
export const _LOC_NONUS = '\\bindia\\b|noida|bangalore|bengaluru|hyderabad|mumbai|delhi|pune|chennai|kolkata|toronto|vancouver|montreal|ottawa|calgary|edmonton|winnipeg|halifax|\\bontario\\b|\\bquebec\\b|\\balberta\\b|\\bmanitoba\\b|\\bsaskatchewan\\b|nova scotia|new brunswick|british columbia|\\bcanada\\b|\\bmexico\\b|brazil|s[aã]o paulo|\\bargentina\\b|sydney|melbourne|brisbane|\\baustralia\\b|\\bnew zealand\\b|auckland|wellington|singapore|\\bphilippines\\b|manila|\\bpakistan\\b|\\bchina\\b|beijing|shanghai|\\bjapan\\b|tokyo|south.?korea|seoul|\\bisrael\\b|tel aviv|\\bturkey\\b|istanbul|\\bsouth africa\\b|johannesburg|colombia|bogot[aá]|\\bperu\\b|\\bchile\\b|santiago|\\becuador\\b|\\bvenezuela\\b|\\bcosta rica\\b|\\bpanama\\b|\\bguatemala\\b|\\bbolivia\\b|\\buruguay\\b|\\bparaguay\\b|\\bjamaica\\b|\\btrinidad\\b|\\bbarbados\\b|\\blatam\\b|latin america|south america|bahrain|manama|\\buae\\b|dubai|abu dhabi|saudi arabia|riyadh|jeddah|\\bqatar\\b|doha|kuwait|\\bjordan\\b|amman|lebanon|beirut|\\begypt\\b|cairo|morocco|casablanca|\\boman\\b|muscat|\\biraq\\b|baghdad|nigeria|lagos|kenya|nairobi|ghana|accra|\\bvietnam\\b|ho chi minh|hanoi|\\bthailand\\b|bangkok|malaysia|kuala lumpur|indonesia|jakarta|\\brussia\\b|moscow|ukraine|kyiv|emea|middle east';

/**
 * UK/EU/EEA country + capital-city terms — the single source of truth for "is this a UK/EU
 * location" checks. Previously this same (incomplete) list was hand-copied in 4+ places across
 * main.js (normalizeJobScore's isUKEU, atsFetch's _LOC_UKEU, a checkDeadLinks copy, and a
 * discoverCompanies-adjacent _ppUKEUBase) — all missing most of the EU: found via a real example
 * (a Bulgaria-remote Ashby job scoring near-max because "bulgaria" matched neither this list NOR
 * _nonUsRe, so it fell through as if it were an ambiguous US-remote listing). Covers every EU
 * member state, the UK, Ireland, and EEA/Schengen-adjacent Switzerland/Norway/Iceland, not just
 * the half-dozen most common ones the old copies happened to include.
 */
export const _LOC_UKEU = '\\buk\\b|united.?kingdom|\\bengland\\b|\\bscotland\\b|\\bwales\\b|london|edinburgh|manchester|birmingham|glasgow|belfast|\\bireland\\b|dublin|\\beu\\b|european union|\\beurope(an)?\\b|germany|berlin|munich|frankfurt|hamburg|france|paris|lyon|marseille|netherlands|amsterdam|rotterdam|the hague|sweden|stockholm|gothenburg|spain|madrid|barcelona|italy|\\brome\\b|milan|naples|poland|warsaw|krakow|romania|bucharest|portugal|lisbon|porto|bulgaria|sofia|croatia|zagreb|\\bcyprus\\b|nicosia|czech.?(republic)?|\\bczechia\\b|prague|denmark|copenhagen|estonia|tallinn|finland|helsinki|greece|athens|hungary|budapest|latvia|\\briga\\b|lithuania|vilnius|luxembourg|malta|valletta|slovakia|bratislava|slovenia|ljubljana|austria|vienna|belgium|brussels|antwerp|switzerland|zurich|geneva|\\bbern\\b|norway|\\boslo\\b|iceland|reykjavik|liechtenstein';

/**
 * Expands a "Remote-XX" / "Remote XX" ISO-3166 alpha-2 country-code suffix (a shorthand some
 * ATSes use, e.g. Personio's own API returning "Remote-DE" for a Germany-based role) into the
 * full country name, so it can be caught by the existing _nonUsRe/_LOC_UKEU word-based checks
 * instead of falling through as if it were US-remote. Found via a real example: a Personio job's
 * `location` field was literally "Remote-DE" — no spelled-out country name anywhere in the
 * string — which none of the (word-based) non-US/UK-EU regexes could match, so it scored full
 * US-remote location credit despite being explicitly Germany-only.
 * Only maps codes actually seen in the wild for this shorthand; extend as new examples surface.
 */
const _REMOTE_CC_MAP = {
  de: 'germany', fr: 'france', es: 'spain', it: 'italy', nl: 'netherlands', pt: 'portugal',
  be: 'belgium', at: 'austria', ch: 'switzerland', pl: 'poland', se: 'sweden', dk: 'denmark',
  fi: 'finland', no: 'norway', ie: 'ireland', gb: 'united kingdom', uk: 'united kingdom',
  cz: 'czechia', ro: 'romania', hu: 'hungary', gr: 'greece', bg: 'bulgaria', hr: 'croatia',
  sk: 'slovakia', si: 'slovenia', lt: 'lithuania', lv: 'latvia', ee: 'estonia', lu: 'luxembourg',
  ca: 'canada', mx: 'mexico', br: 'brazil', au: 'australia', in: 'india', sg: 'singapore', jp: 'japan',
};
export function _expandLocCountryCode(loc) {
  if (!loc) return loc;
  const m = loc.match(/\bremote[\s-]([a-z]{2})\b/i);
  if (!m) return loc;
  // "Remote in the US" / "Remote in a US state": here "in" is the English word, not India's country code.
  if (m[1].toLowerCase() === 'in' && /\bremote\s+in\s+(?:the|a|an|our|any|usa?|u\.s|united)\b/i.test(loc)) return loc;
  const full = _REMOTE_CC_MAP[m[1].toLowerCase()];
  return full ? `${loc} ${full}` : loc;
}


// Sentence-level in-office check. The raw _inOfficeRe fired on any occurrence anywhere in a description, and with
// full-length descriptions that meant boilerplate tripped it: "no regular in-office requirements", perks ("meet in
// person"), company HQ lines, pay bands by state, work-persona and EEO paragraphs, "Remote or hybrid" options
// (85 of 430 remote jobs flagged; ~15 are real). A sentence only counts if it isn't negated/optional/boilerplate and
// doesn't point at the Boston area. Returns the offending sentence, or null.
const _IN_OFFICE_NEG = /\bno (regular |required |mandatory )?(in[- ]office|on[- ]?site)|\bnot (required|mandatory|expected)\b|\b(optional|occasional(ly)?|encourage\w*|gather\w*|off-?site|retreats?|perks?|stipend|events?|meet\w* (up|and connect)|connect with|work personas?|flexible, remote|working at home|work(ing)? from home|internet connection|virtual)\b|in-office expectations|\bpersona\b|may work remotely|work remotely from anywhere|or work remotely|\bwebsite\b|in-office requirement statement|headquartered|offices? (in|around|across)|\bpay ranges?\b|salary range|\$\d|sales calls|teleop|we have \d+ office|open to remote|remote team members|(can|may) be based (remotely|in)|or remotely|remote role|come together in person|being together in person|collaboration style|in person collaboration|ideal environment|\bboston\b|cambridge, ma|massachusetts/i;
export function inOfficeRequired(text) {
  for (const sent of String(text || '').replace(/\s+/g, ' ').split(/(?<=[.!?;])\s+|\s•\s|\s-\s(?=[A-Z])/)) {
    if (_IN_OFFICE_NEG.test(sent)) continue;
    if (_inOfficeRe.test(sent)) return sent;
  }
  return null;
}

// Does a description say the JOB is outside the US? A foreign city in the company blurb ("offices in Bangalore,
// London, New York") is not that, so only a sentence about where this role or its holder is counts, and one that
// also names the US doesn't.
const _ROLE_PLACE_CUE = String.raw`(?:remote\s*(?:in|from|within|\(|[-–—:,])|(?:role|position|job)\s+is\s+(?:fully\s+)?(?:remote\s+)?(?:(?:based|located)\s+)?in|(?:must|should|need to|you['’]?ll|you will|you are|candidates?)\s+(?:be\s+)?(?:based|located|reside|residing|live|living)\s+(?:in|out of)|(?:role|position)\s+(?:based|located)\s+in|remote\s+(?:role|position|job)\s+(?:(?:based|located)\s+)?in|location\s*:|(?:authori[sz]ed|eligible) to work in)`;
let _rolePlaceRe = null;
export function descSaysNonUS(desc) {
  _rolePlaceRe ||= new RegExp(`${_ROLE_PLACE_CUE}[^.;]{0,40}?(?:${_LOC_NONUS})`, 'i');
  return String(desc || '').split(/(?<=[.;!?])\s+|\s•\s/).some(sent =>
    _rolePlaceRe.test(sent) && !/[Uu]nited [Ss]tates|\bU\.?S\.?A?\b/.test(sent));
}
