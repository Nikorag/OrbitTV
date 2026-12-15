/**
 * Cleaning up what VOD providers put in titles. Providers pad their lists with divider rows ("###### MOVIES HD ######"),
 * 24/7 loop channels and tag every title with a language, quality or year, none of which belong in the name used to look
 * a film or show up on TMDB or Skyhook.
 */

const DECOR = '#*=_~+•·|<>\\-';
const DIVIDER_ENDS = new RegExp(`^[${DECOR}\\s]{3,}.*[${DECOR}\\s]{3,}$`);
const DECOR_ONLY = new RegExp(`^[${DECOR}\\s.:/\\\\()\\[\\]]*$`);

/** A divider or other row that is not a title: "###### MOVIES FHD ######", "=== NEW ===", "24/7 CHANNEL", or nothing but symbols. */
export function isJunkTitle(name: string): boolean {
  const n = name.trim();
  if (!n || DECOR_ONLY.test(n) || !/[\p{L}\p{N}]/u.test(n)) return true;
  if (DIVIDER_ENDS.test(n)) return true;
  return /(^|[^\d])24\/7(?!\d)/.test(n);
}

/** A category that only separates others ("##### MOVIES #####", "-----"): its rows are not worth listing either. */
export const isJunkCategory = (name: string) => isJunkTitle(name);

const LANG_PREFIX = /^\s*(?:\[[A-Za-z0-9 +&-]{1,12}\]|\|[A-Za-z0-9 +&-]{1,12}\||\([A-Z]{2,3}\)|[A-Z]{2,3}\s*[:|]|[A-Z]{2,3}\s+-\s)\s*/;
const QUALITY_TAG = /\s*[[(]\s*(?:4K|8K|UHD|FHD|HD|SD|HEVC|H\.?26[45]|HDR(?:10\+?)?|1080p|720p|2160p|MULTI|SUBS?|DUBBED|CAM|BLURAY)\s*[\])]/gi;
const YEAR_PAREN = /\s*[([]\s*((?:19|20)\d\d)\s*[)\]]/;
const YEAR_DASH = /\s+-\s+((?:19|20)\d\d)\s*$/;
const YEAR_END = /\s+((?:19|20)\d\d)\s*$/;

export type CleanTitle = { title: string; year?: number };

/** "UK: Heat (1995) [4K]" -> { title: 'Heat', year: 1995 }. Keeps the name as given if cleaning would leave nothing. */
export function cleanTitle(raw: string): CleanTitle {
  let t = raw.trim();
  let year: number | undefined;
  const lang = LANG_PREFIX.exec(t);
  if (lang && t.length > lang[0].length) t = t.slice(lang[0].length);
  t = t.replace(QUALITY_TAG, '');
  for (const re of [YEAR_PAREN, YEAR_DASH, YEAR_END]) {
    const m = re.exec(t);
    if (m && t.replace(re, '').trim().length >= 1) { year = Number(m[1]); t = t.replace(re, ''); break; }
  }
  t = t.replace(/\s{2,}/g, ' ').trim();
  return { title: t || raw.trim(), year };
}

/** A year from the fields providers use (year, releaseDate, release_date, releasedate), else undefined. */
export function yearFrom(...values: unknown[]): number | undefined {
  for (const v of values) {
    const m = /(?:^|\D)((?:19|20)\d\d)(?:\D|$)/.exec(typeof v === 'string' || typeof v === 'number' ? String(v) : '');
    if (m) return Number(m[1]);
  }
  return undefined;
}

/** A TMDB/IMDB/TVDB id from a provider field: blanks and the 0 some providers send mean "none". */
export function idFrom(v: unknown): string | undefined {
  const t = typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '';
  return t && t !== '0' && t.toLowerCase() !== 'null' ? t : undefined;
}

/** A comparison key: lower case, no punctuation, "&" as "and", leading "the" dropped. */
export const titleKey = (s: string) => s.toLowerCase().replace(/&/g, 'and').replace(/^the\s+/, '').replace(/[^\p{L}\p{N}]+/gu, '');
