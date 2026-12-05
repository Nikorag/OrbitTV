import type { LiveUrls } from './xtream';

/**
 * When the cached playlist and guide need downloading again. Kept free of React so it can be unit tested.
 *
 * The guide is only parsed ~36 hours ahead (to keep memory down on a TV stick), so it has to be renewed about once a
 * day whatever the playlist's refresh setting says: with "Weekly" the guide used to run dry after a day and a half,
 * and a TV app that is never closed only ever checked at launch.
 */
const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

/** A guide older than this is downloaded again (unless refreshing is set to Manual). */
export const GUIDE_MAX_AGE = DAY;
/** After a failed guide download, wait this long before trying again on our own. */
export const GUIDE_RETRY_AFTER = HOUR;
/** How often the running app checks whether anything has gone stale. */
export const STALE_CHECK_EVERY = 30 * 60 * 1000;

export type RefreshSetting = 'Manual' | 'Daily' | 'Weekly';
export type LiveMeta = {
  m3uUrl: string;
  epgUrl: string;
  /** When the playlist was last downloaded. */
  fetchedAt: number;
  /** When the guide in memory was downloaded; undefined when there is none. */
  guideAt?: number;
  /** When a guide download was last attempted (successful or not). */
  guideTriedAt?: number;
};

export const refreshInterval = (r: RefreshSetting) => (r === 'Daily' ? DAY : r === 'Weekly' ? 7 * DAY : Infinity);

/** 'all' = download the playlist and guide; 'guide' = the playlist is fine, only the guide is old or missing. */
export function liveStaleness(meta: LiveMeta | null, urls: LiveUrls, refresh: RefreshSetting, now: number): 'all' | 'guide' | 'none' {
  if (!urls.m3uUrl) return 'none';
  if (!meta || meta.m3uUrl !== urls.m3uUrl) return 'all';
  if (now - meta.fetchedAt > refreshInterval(refresh)) return 'all';
  if (!urls.epgUrl) return 'none';
  if (meta.epgUrl !== urls.epgUrl) return 'guide'; // a different guide was chosen: fetch it even on Manual
  if (refresh === 'Manual') return 'none';
  const recentlyTried = meta.guideTriedAt !== undefined && now - meta.guideTriedAt < GUIDE_RETRY_AFTER;
  if (meta.guideAt === undefined) return recentlyTried ? 'none' : 'guide';
  if (now - meta.guideAt > GUIDE_MAX_AGE) return recentlyTried ? 'none' : 'guide';
  return 'none';
}
