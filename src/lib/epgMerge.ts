import type { LiveChannel } from './m3u';
import { streamsOf } from './mux';
import type { EpgData, EpgProgramme } from './xmltv';

/**
 * Guide data for the unified catalogue. Each source keeps its own guide (so renewing one never touches the others);
 * this module answers "what is on this channel?" across all of them.
 *
 * EPG matching is deliberately separate from stream matching: a channel is looked up by every id its member streams
 * carry and, failing that, by every name, in every source's guide, highest priority first. A guide that has no entry
 * simply contributes nothing, and the channel keeps whatever the other guides know.
 */

export type SourceGuide = { sourceId: string; epg: EpgData };

/** Two programmes that overlap by more than this are the same slot as far as merging goes. */
const OVERLAP_TOLERANCE_MS = 60_000;

/**
 * Combine programme lists, highest priority first. The first list is kept whole (one coherent schedule wins any
 * conflict); a later list only adds programmes in time the earlier ones leave empty, so there are never two
 * overlapping entries or duplicates.
 */
export function mergeProgrammes(lists: readonly (readonly EpgProgramme[])[]): EpgProgramme[] {
  const nonEmpty = lists.filter((l) => l.length > 0);
  if (nonEmpty.length === 0) return [];
  if (nonEmpty.length === 1) return nonEmpty[0] as EpgProgramme[];
  const out: EpgProgramme[] = [...nonEmpty[0]];
  for (let k = 1; k < nonEmpty.length; k++) {
    const add: EpgProgramme[] = [];
    for (const p of nonEmpty[k]) {
      let clash = false;
      for (const q of out) {
        if (p.start < q.stop - OVERLAP_TOLERANCE_MS && q.start < p.stop - OVERLAP_TOLERANCE_MS) { clash = true; break; }
      }
      if (!clash) add.push(p);
    }
    if (add.length) out.push(...add);
  }
  return out.sort((a, b) => a.start - b.start);
}

/** Programmes for one channel from one source's guide: by tvg-id first, then by display name. */
function lookup(epg: EpgData, tvgId: string | undefined, name: string): EpgProgramme[] | undefined {
  if (tvgId && epg.byChannel[tvgId]) return epg.byChannel[tvgId];
  const id = epg.names[name.toLowerCase()];
  return id ? epg.byChannel[id] : undefined;
}

/**
 * Programmes for `c` from guides listed in priority order. A one-stream channel does a straight lookup; a muxed one
 * tries every member's ids and names and merges what it finds (memoised by the caller, see `guideLookup`).
 */
export function programmesFromGuides(c: LiveChannel, guides: readonly SourceGuide[]): EpgProgramme[] {
  if (guides.length === 0) return [];
  if (!c.streams) {
    // The common case: the channel's own source first, then the other guides by tvg-id / name.
    const own = guides.find((g) => g.sourceId === c.src);
    const first = own ? lookup(own.epg, c.tvgId, c.name) : undefined;
    if (guides.length === 1) return first ?? [];
    const found: (readonly EpgProgramme[])[] = [];
    if (first) found.push(first);
    for (const g of guides) if (g !== own) { const l = lookup(g.epg, c.tvgId, c.name); if (l) found.push(l); }
    return mergeProgrammes(found);
  }
  const members = streamsOf(c);
  const found: (readonly EpgProgramme[])[] = [];
  const seen = new Set<EpgProgramme[]>();
  const take = (l: EpgProgramme[] | undefined) => { if (l && !seen.has(l)) { seen.add(l); found.push(l); } };
  // each member's own source guide first (priority order of the streams), then any guide by the member's ids and names
  for (const m of members) {
    const g = guides.find((x) => x.sourceId === m.sourceId);
    if (g) take(lookup(g.epg, m.tvgId, m.name));
  }
  for (const g of guides) for (const m of members) take(lookup(g.epg, m.tvgId, m.name));
  return mergeProgrammes(found);
}

/**
 * A cached lookup for one generation of guide data. Guide screens call programmesFor for many channels on every
 * render; merging is only paid once per channel per guide change.
 */
export function guideLookup(guides: readonly SourceGuide[]): (c: LiveChannel) => EpgProgramme[] {
  const cache = new WeakMap<LiveChannel, EpgProgramme[]>();
  const NONE: EpgProgramme[] = [];
  return (c) => {
    if (guides.length === 0) return NONE;
    if (guides.length === 1 && !c.streams) return programmesFromGuides(c, guides); // a plain lookup, nothing to cache
    let hit = cache.get(c);
    if (!hit) { hit = programmesFromGuides(c, guides); cache.set(c, hit); }
    return hit;
  };
}
