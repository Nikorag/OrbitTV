import type { MediaClient, JfItem } from './jellyfin';
import type { LiveChannel } from './m3u';
import { norm } from './recording';
import type { EpgProgramme } from './xmltv';

/** "Watch from start": a programme airing now that is also in the Jellyfin library (or being recorded). */

export const OFFER_SECONDS = 5;
/** Don't offer in the first couple of minutes (nothing worth skipping back to) or the last few (not worth it). */
export const MIN_ELAPSED_MS = 2 * 60_000;
export const MIN_REMAINING_MS = 5 * 60_000;

/** Is the programme far enough through to be worth offering the start? */
export function worthOffering(p: EpgProgramme, now: number): boolean {
  return now - p.start >= MIN_ELAPSED_MS && p.stop - now >= MIN_REMAINING_MS;
}

/** Find the episode of a series: season and episode numbers first, then the episode title. Never guesses. */
export function findEpisode(eps: JfItem[], p: EpgProgramme): JfItem | undefined {
  if (p.season !== undefined && p.episode !== undefined) {
    const hit = eps.filter((e) => e.ParentIndexNumber === p.season && e.IndexNumber === p.episode);
    if (hit.length === 1) return hit[0];
  }
  if (p.subTitle) {
    const t = norm(p.subTitle);
    const hit = t ? eps.filter((e) => norm(e.Name) === t) : [];
    if (hit.length === 1) return hit[0];
  }
  return undefined;
}

/** Search results narrowed to the one whose name is exactly the programme title. */
export function exactByName(items: JfItem[], type: 'Series' | 'Movie', title: string): JfItem | undefined {
  const t = norm(title);
  if (!t) return undefined;
  const hit = items.filter((i) => i.Type === type && norm(i.Name) === t);
  return hit.length === 1 ? hit[0] : undefined;
}

// Per server connection, so an answer from one server (or user) is never offered on another.
const caches = new WeakMap<MediaClient, Map<string, Promise<JfItem | null>>>();

/**
 * The library item for this programme, or null. A series needs a matching episode (by numbers or title);
 * a film is matched on its exact title. Ambiguous or partial matches return null, because a wrong
 * "watch from start" is worse than none.
 */
export function findLibraryItem(jf: MediaClient, p: EpgProgramme): Promise<JfItem | null> {
  const key = `${norm(p.title)}|${norm(p.subTitle ?? '')}|${p.season ?? ''}|${p.episode ?? ''}`;
  let cache = caches.get(jf);
  if (!cache) caches.set(jf, (cache = new Map()));
  const mine = cache;
  let r = cache.get(key);
  if (!r) {
    r = (async () => {
      const found = await jf.search(p.title, 10);
      const hasEpisodeInfo = (p.season !== undefined && p.episode !== undefined) || !!p.subTitle;
      if (hasEpisodeInfo) {
        const series = exactByName(found, 'Series', p.title);
        if (series) return findEpisode(await jf.episodes(series.Id), p) ?? null;
      }
      return exactByName(found, 'Movie', p.title) ?? null;
    })().catch(() => {
      mine.delete(key); // a server that didn't answer this time may next time: only real answers are remembered
      return null;
    });
    cache.set(key, r);
  }
  return r;
}

/** A Jellyfin recording of this programme (finished, or still recording and so playable from its start). */
export function findRecording(recs: JfItem[], ch: LiveChannel, p: EpgProgramme): JfItem | undefined {
  const hit = recs.filter((r) => {
    if (!r.StartDate || !r.ChannelName) return false;
    if (norm(r.ChannelName) !== norm(ch.name)) return false;
    if (norm(r.SeriesName ?? r.Name) !== norm(p.title) && norm(r.Name) !== norm(p.title)) return false;
    return Math.abs(Date.parse(r.StartDate) - p.start) <= 5 * 60_000;
  });
  return hit[0];
}

/** Programmes already offered this session, so tuning back to one doesn't ask again. */
const offered = new Set<string>();
export const offerKey = (ch: LiveChannel, p: EpgProgramme) => `${ch.id}|${p.start}`;
export const wasOffered = (ch: LiveChannel, p: EpgProgramme) => offered.has(offerKey(ch, p));
export const markOffered = (ch: LiveChannel, p: EpgProgramme) => { offered.add(offerKey(ch, p)); };

/** Resolve what to offer for the programme on now: a library item first, then a recording. */
export async function findFromStart(jf: MediaClient, ch: LiveChannel, p: EpgProgramme): Promise<JfItem | null> {
  const lib = await findLibraryItem(jf, p);
  if (lib) return lib;
  try { return findRecording(await jf.recordings(), ch, p) ?? null; } catch { return null; }
}
