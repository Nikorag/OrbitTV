import type { JfItem } from './jellyfin';

/** The "Up next" card appears when this many seconds remain... */
export const NEXT_WINDOW_S = 30;
/** ...and plays the next episode automatically after this long if you do nothing. */
export const NEXT_COUNTDOWN_S = 10;

const order = (a: JfItem, b: JfItem) =>
  (a.ParentIndexNumber ?? 0) - (b.ParentIndexNumber ?? 0) || (a.IndexNumber ?? 0) - (b.IndexNumber ?? 0);

/** The episode after `currentId` in season/episode order, or null for the last one. Specials (season 0) are skipped unless you are watching one. */
export function nextEpisode(episodes: JfItem[], currentId: string): JfItem | null {
  const sorted = [...episodes].sort(order);
  const i = sorted.findIndex((e) => e.Id === currentId);
  if (i < 0) return null;
  const inSpecials = (sorted[i].ParentIndexNumber ?? 0) === 0;
  for (const e of sorted.slice(i + 1)) {
    if (inSpecials || (e.ParentIndexNumber ?? 0) > 0) return e;
  }
  return null;
}

/** Whether the card should be on screen: only in the final stretch of something long enough to have one. */
export const inNextWindow = (cur: number, dur: number, windowS = NEXT_WINDOW_S) => dur > windowS * 2 && cur > 0 && dur - cur <= windowS;

/** Playback has reached the end. */
export const hasEnded = (cur: number, dur: number) => dur > 0 && cur > 0 && dur - cur <= 1;
