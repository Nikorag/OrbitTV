import type { LiveChannel, StreamRef } from './m3u';

/**
 * Channel muxing: turn the playlists of every enabled source into ONE catalogue where each television channel
 * appears once, carrying all of its playback streams.
 *
 * Identity and streams are different things. A logical channel is "BBC One"; a stream is one URL from one source
 * that plays it. Two entries are the same logical channel only when we are confident; when in doubt they stay
 * separate (a duplicate row is a nuisance, a wrongly merged channel plays the wrong programme).
 *
 * Matching, in order of trust (all deterministic: same input, same output, no randomness, no clocks):
 *  1. `tvg-id`, with the IPTV-org "@feed" suffix removed ("BBCOne.uk@SD" and "BBCOne.uk@HD" are one channel).
 *     Placeholder ids ("none", "0"...) and ids shared by many differently-named channels are not trusted.
 *     Even a trusted id does not merge entries whose names carry different regional or timeshift qualifiers
 *     ("BBC One London" vs "BBC One Wales", "ITV1" vs "ITV1 +1").
 *  2. The normalised channel name, for entries without a tvg-id: quality tags ("HD", "1080p", "[Geo-blocked]") are
 *     ignored, everything else (digits, country prefixes, "+1", regions) is kept. Entries that declare different
 *     `tvg-country` or `tvg-language` never merge. A name-only entry joins a tvg-id channel only when exactly one
 *     such channel has that name.
 *  Logos are NOT a matching signal (providers reuse one logo for many channels, or hot-link anything); a channel
 *  with no logo just borrows the first one its streams have.
 */

export type MuxInput = { id: string; channels: readonly LiveChannel[] };

/** Words that describe the stream's quality or availability, not which channel it is. */
const NOISE = /\b(?:not\s*24\s*\/\s*7|geo[\s-]*blocked|geo[\s-]*restricted|(?:full\s*)?hd|fhd|uhd|sd|4k|hevc|h\.?26[45]|\d{3,4}\s*[pi])\b/g;
/** Region words that make "same name, same tvg-id" ambiguous. Deliberately short: it only vetoes merges. */
const REGIONS = new Set(['london', 'scotland', 'wales', 'ni', 'ireland', 'northern', 'yorkshire', 'anglia', 'midlands', 'west', 'east', 'north', 'south', 'cymru', 'border', 'tyne', 'tees', 'meridian', 'granada', 'central', 'westcountry', 'islands']);
const JUNK_TVG = new Set(['', 'none', 'null', 'n/a', 'na', 'nil', '-', '.', '0', 'undefined', 'unknown']);
/** More distinct names than this under one tvg-id means the provider reuses the id: don't trust it. */
const MAX_NAMES_PER_TVG = 4;

/** "BBCOne.uk@SD" -> "bbcone.uk"; junk ids give ''. */
export function tvgKey(tvgId: string | undefined): string {
  if (!tvgId) return '';
  const k = tvgId.trim().toLowerCase().split('@')[0].trim();
  return JUNK_TVG.has(k) || k.length < 2 ? '' : k;
}

/** The channel's name with stream-quality noise, case, accents and punctuation removed. Digits, prefixes and "+1" stay. */
export function nameKey(name: string): string {
  const s = name
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/\+\s*(\d{1,2})\b/g, ' plus$1 ')
    .replace(NOISE, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return s.replace(/\s+/g, ' ');
}

/** Timeshift / region qualifiers present in a name, as a stable string ('' when none). */
function qualifiers(key: string): string {
  const out: string[] = [];
  for (const w of key.split(' ')) if (REGIONS.has(w) || /^plus\d+$/.test(w)) out.push(w);
  return out.sort().join(',');
}

/** Group titles compare ignoring case and spacing, so "News", "NEWS" and " news " are one group. */
export const groupKey = (g: string) => g.trim().toLowerCase().replace(/\s+/g, ' ');

const compatible = (a: string | undefined, b: string | undefined) => !a || !b || a === b;

type Entry = { ch: LiveChannel; src: number; pos: number; nk: string; q: string; tk: string };

/**
 * Combine sources into the unified catalogue. `sources` are in priority order (first = most preferred); each one's
 * channels stay in playlist order. The result keeps that order: a logical channel sits where its first member sat.
 *
 * Reuses the input channel objects whenever nothing about them changes (a single-stream channel in an unchanged
 * group and number), so muxing a 60,000-channel playlist allocates almost nothing extra.
 */
export function muxChannels(sources: readonly MuxInput[]): LiveChannel[] {
  const entries: Entry[] = [];
  const nameCount = new Map<string, Set<string>>();
  sources.forEach((s, si) => {
    s.channels.forEach((ch, pos) => {
      const nk = nameKey(ch.name);
      const tk = tvgKey(ch.tvgId);
      entries.push({ ch, src: si, pos, nk, q: qualifiers(nk), tk });
      if (tk) { let set = nameCount.get(tk); if (!set) nameCount.set(tk, (set = new Set())); set.add(nk); }
    });
  });
  const trusted = (tk: string) => !!tk && (nameCount.get(tk)?.size ?? 0) <= MAX_NAMES_PER_TVG;

  // cluster id per entry; clusters are numbered by first member so output order is deterministic
  const cluster = new Int32Array(entries.length).fill(-1);
  const members: number[][] = [];
  const open = (i: number) => { cluster[i] = members.length; members.push([i]); return cluster[i]; };

  // pass 1: tvg-id (+ qualifiers) groups
  const byTvg = new Map<string, number>();
  const tvgNames = new Map<string, Set<number>>(); // `${nk}|${q}` -> tvg clusters having that name
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    if (!trusted(e.tk)) continue;
    const key = `${e.tk}|${e.q}`;
    let c = byTvg.get(key);
    if (c === undefined) { c = open(i); byTvg.set(key, c); } else { cluster[i] = c; members[c].push(i); }
    const nkey = `${e.nk}|${e.q}`;
    let set = tvgNames.get(nkey);
    if (!set) tvgNames.set(nkey, (set = new Set()));
    set.add(c);
  }

  // pass 2: name-only entries (no usable tvg-id)
  const byName = new Map<string, number[]>(); // `${nk}|${q}` -> name clusters (split by incompatible country/language)
  for (let i = 0; i < entries.length; i++) {
    if (cluster[i] >= 0) continue;
    const e = entries[i];
    if (e.nk.length < 2 || /^\d+$/.test(e.nk)) { open(i); continue; } // too little to match on
    const key = `${e.nk}|${e.q}`;
    // a unique tvg-id channel of the same name takes it in (ambiguity => stays separate)
    const tvgHit = tvgNames.get(key);
    if (tvgHit && tvgHit.size === 1) {
      const c = [...tvgHit][0];
      const first = entries[members[c][0]].ch;
      if (compatible(e.ch.country, first.country) && compatible(e.ch.lang, first.lang)) { cluster[i] = c; members[c].push(i); continue; }
    }
    const list = byName.get(key) ?? [];
    let joined = -1;
    for (const c of list) {
      const first = entries[members[c][0]].ch;
      if (compatible(e.ch.country, first.country) && compatible(e.ch.lang, first.lang)) { joined = c; break; }
    }
    if (joined >= 0) { cluster[i] = joined; members[joined].push(i); }
    else { const c = open(i); list.push(c); byName.set(key, list); }
  }

  // build the catalogue: one channel per cluster, ordered by where its earliest member sat (source priority, then playlist order)
  const earliest = members.map((m) => { let lo = m[0]; for (const i of m) if (i < lo) lo = i; return lo; }); // entries are already in (source, position) order
  const order = members.map((_, c) => c).sort((a, b) => earliest[a] - earliest[b]);
  const multiSource = sources.filter((s) => s.channels.length > 0).length > 1;
  const groups = new Map<string, string>(); // groupKey -> display spelling (first seen)
  let nextNum = 0;
  if (multiSource) for (const c of sources.find((s) => s.channels.length)!.channels) if (c.num > nextNum) nextNum = c.num;
  const firstSrc = multiSource ? sources.findIndex((s) => s.channels.length > 0) : 0;

  const out: LiveChannel[] = new Array(order.length);
  for (let k = 0; k < order.length; k++) {
    const idx = members[order[k]].slice().sort((a, b) => entries[a].src - entries[b].src || entries[a].pos - entries[b].pos);
    const primary = entries[idx[0]];
    const p = primary.ch;
    let group = p.group;
    const gk = groupKey(group);
    const seen = groups.get(gk);
    if (seen === undefined) groups.set(gk, group); else group = seen;
    // channel numbers: the first source keeps its own; later sources' new channels continue after them
    let num = p.num;
    if (multiSource && primary.src !== firstSrc) num = ++nextNum;

    if (idx.length === 1) {
      out[k] = group === p.group && num === p.num ? p : { ...p, group, num };
      continue;
    }
    const streams: StreamRef[] = [];
    const seenUrls = new Set<string>();
    const aliases: string[] = [];
    let logo = p.logo;
    for (const i of idx) {
      const c = entries[i].ch;
      if (!logo && c.logo) logo = c.logo;
      if (c.id !== p.id && !aliases.includes(c.id)) aliases.push(c.id);
      if (seenUrls.has(c.url)) continue; // the same stream listed twice is one stream
      seenUrls.add(c.url);
      streams.push({ sourceId: c.src ?? sources[entries[i].src].id, id: c.id, url: c.url, name: c.name, ...(c.tvgId ? { tvgId: c.tvgId } : {}) });
    }
    out[k] = { ...p, group, num, logo, ...(streams.length > 1 ? { streams } : { streams: undefined }), ...(aliases.length ? { aliases } : { aliases: undefined }) };
  }
  return out;
}

/** The streams of a channel, preferred first. A one-stream channel has no `streams` array: build its single entry. */
export function streamsOf(c: LiveChannel): StreamRef[] {
  return c.streams ?? [{ sourceId: c.src ?? '', id: c.id, url: c.url, name: c.name, tvgId: c.tvgId }];
}

/** Put the stream a viewer picked first, and push streams that failed recently to the back (they stay available). */
export function orderStreams(c: LiveChannel, opts: { prefer?: string; failed?: (url: string) => boolean } = {}): StreamRef[] {
  const all = streamsOf(c);
  if (all.length < 2) return all;
  const pinned = opts.prefer ? all.find((s) => s.id === opts.prefer || s.url === opts.prefer) : undefined;
  const rest = all.filter((s) => s !== pinned);
  const good = opts.failed ? rest.filter((s) => !opts.failed!(s.url)) : rest;
  const bad = opts.failed ? rest.filter((s) => opts.failed!(s.url)) : [];
  return pinned ? [pinned, ...good, ...bad] : [...good, ...bad];
}
