import { JfItem, TICKS } from './jellyfin';

/** Local, optimistic copies of a Jellyfin item's watched state, so screens update before (and without) a refetch. */

/** Less than this into a video is treated as "not started" (matches the Resume button). */
export const RESUME_MIN_TICKS = 30 * TICKS;

export const positionOf = (it: JfItem | undefined) => it?.UserData?.PlaybackPositionTicks ?? 0;
export const isResumable = (it: JfItem | undefined) => positionOf(it) > RESUME_MIN_TICKS;

/** Marking watched or unwatched both reset the resume position (as Jellyfin does). */
export function withPlayed(it: JfItem, played: boolean): JfItem {
  return { ...it, UserData: { ...it.UserData, Played: played, PlaybackPositionTicks: 0 } };
}

/** Forget where the viewer was, without touching the watched flag. */
export function withClearedProgress(it: JfItem): JfItem {
  return { ...it, UserData: { ...it.UserData, PlaybackPositionTicks: 0 } };
}

/** Apply `fn` to the episodes whose ids are in `ids`. */
export function patchItems(list: JfItem[], ids: Set<string>, fn: (it: JfItem) => JfItem): JfItem[] {
  return list.map((e) => (ids.has(e.Id) ? fn(e) : e));
}

/** A series counts as watched when it has episodes and every one is watched. */
export const allPlayed = (eps: JfItem[]) => eps.length > 0 && eps.every((e) => e.UserData?.Played);

export const countUnplayed = (eps: JfItem[]) => eps.filter((e) => !e.UserData?.Played).length;
