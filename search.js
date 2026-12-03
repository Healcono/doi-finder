// Title search against Crossref. Pure functions so they can be tested without a browser.
export const API = 'https://api.crossref.org';
export const MIN_LEN = 8;
const MAX_LEN = 400;
const TIMEOUT_MS = 10000;
const FIELDS = 'DOI,title,subtitle,author,container-title,issued,published-print,published-online,published,type';
const RANK = { exact: 0, close: 1, possible: 2, weak: 3 };
// Crossref also returns review reports and components that share the article's title.
const LOW_PRIORITY_TYPES = new Set(['peer-review', 'component']);

// Remove HTML/MathML tags that Crossref leaves in titles, decode common entities, collapse spaces.
export function cleanTitle(s) {
  return String(s || '')
    .replace(/<[^>]*>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#0*39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ').trim();
}

// Lowercase, strip accents, keep letters and digits of ANY script (Latin, Greek, Cyrillic, Arabic, CJK...).
export function norm(s) {
  return cleanTitle(s).toLowerCase().normalize('NFKD')
    .replace(/\p{M}+/gu, '')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}

// Word-overlap similarity (0..1) between what you typed and a result's title.
export function similarity(a, b) {
  const A = new Set(norm(a).split(' ').filter(Boolean));
  const B = new Set(norm(b).split(' ').filter(Boolean));
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const w of A) if (B.has(w)) inter++;
  return inter / (A.size + B.size - inter);
}

export function matchLabel(query, title) {
  const nq = norm(query), nt = norm(title);
  if (!nq || !nt) return 'weak';            // never call two empty strings "exact"
  if (nq === nt) return 'exact';
  const s = similarity(query, title);
  return s >= 0.7 ? 'close' : s >= 0.5 ? 'possible' : 'weak';
}

function year(item) {
  for (const k of ['issued', 'published-print', 'published-online', 'published']) {
    const y = item[k] && item[k]['date-parts'] && item[k]['date-parts'][0] && item[k]['date-parts'][0][0];
    if (y) return String(y);
  }
  return '';
}

export function parseItem(item, query) {
  const main = cleanTitle(item.title && item.title[0]);
  const sub = cleanTitle(item.subtitle && item.subtitle[0]);
  // People often type "Title: subtitle"; Crossref stores them separately.
  const full = sub && !norm(main).includes(norm(sub)) ? `${main}: ${sub}` : main;
  const a = matchLabel(query, main), b = matchLabel(query, full);
  const authors = (item.author || [])
    .map((x) => [x.given, x.family].filter(Boolean).join(' ') || x.name || '')
    .filter(Boolean);
  return {
    doi: item.DOI || '',
    title: full,
    authors: authors.length > 4 ? authors.slice(0, 4).join(', ') + ' et al.' : authors.join(', '),
    journal: cleanTitle(item['container-title'] && item['container-title'][0]),
    year: year(item),
    type: item.type || '',
    match: RANK[a] <= RANK[b] ? a : b
  };
}

export function rankResults(results) {
  const low = (r) => (LOW_PRIORITY_TYPES.has(r.type) ? 1 : 0);
  return results
    .map((r, i) => ({ r, i }))
    .sort((x, y) => RANK[x.r.match] - RANK[y.r.match] || low(x.r) - low(y.r) || x.i - y.i)
    .map((x) => x.r);
}

// Returns { status: 'ok', results } or { status: 'error', error: 'short' | 'rate' | 'network' }.
export async function findByTitle(query, fetchFn = (...a) => fetch(...a)) {
  const q = String(query || '').trim().replace(/\s+/g, ' ');
  if (q.length < MIN_LEN) return { status: 'error', error: 'short' };
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const url = `${API}/works?query.bibliographic=${encodeURIComponent(q.slice(0, MAX_LEN))}&rows=6&select=${FIELDS}`;
    const r = await fetchFn(url, { signal: ctrl.signal });
    if (r.status === 429) return { status: 'error', error: 'rate' };
    if (!r.ok) throw new Error('http ' + r.status);
    const j = await r.json();
    const seen = new Set();
    const results = ((j.message && j.message.items) || [])
      .map((i) => parseItem(i, q))
      .filter((x) => x.doi && x.title && !seen.has(x.doi.toLowerCase()) && seen.add(x.doi.toLowerCase()));
    return { status: 'ok', results: rankResults(results) };
  } catch (e) {
    return { status: 'error', error: 'network' };
  } finally {
    clearTimeout(timer);
  }
}
