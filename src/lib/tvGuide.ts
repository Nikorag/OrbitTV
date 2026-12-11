import type { LiveChannel } from './m3u';
import type { EpgProgramme } from './xmltv';

/**
 * The channels and guide Orbit publishes to the Fire TV system (its Live tab and On Now row) through the Android
 * TV Input Framework. The native side (LiveGuideSync.kt) writes this feed into the system TV provider.
 * Only a slice is sent: a playlist can hold 60,000 channels, but the system guide is only useful with a few hundred.
 */
export type GuideFeedProgramme = { title: string; subTitle?: string; desc?: string; category?: string; season?: number; episode?: number; start: number; stop: number };
export type GuideFeedChannel = { id: string; num: number; name: string; logo?: string; url: string; programmes: GuideFeedProgramme[] };

export const MAX_GUIDE_CHANNELS = 300;
export const GUIDE_HOURS = 12;
const MAX_PROGRAMMES = 24;

/** Favourites first, then playlist order; each with the programmes airing now and over the next GUIDE_HOURS. */
export function buildGuideFeed(opts: {
  channels: readonly LiveChannel[];
  programmesFor: (c: LiveChannel) => EpgProgramme[];
  favourites: readonly string[];
  now?: number;
}): GuideFeedChannel[] {
  const { channels, programmesFor, favourites, now = Date.now() } = opts;
  const fav = new Set(favourites);
  const picked: LiveChannel[] = [];
  for (const c of channels) if (fav.has(c.id) && picked.length < MAX_GUIDE_CHANNELS) picked.push(c);
  for (const c of channels) {
    if (picked.length >= MAX_GUIDE_CHANNELS) break;
    if (!fav.has(c.id)) picked.push(c);
  }
  const until = now + GUIDE_HOURS * 3_600_000;
  const usedNums = new Set<number>();
  return picked.map((c) => {
    // The system keys channels by display number, so two with the same number would hide each other.
    let num = Number.isFinite(c.num) ? c.num : 0;
    while (usedNums.has(num)) num++;
    usedNums.add(num);
    const programmes = programmesFor(c)
      .filter((p) => p.title && p.stop > now && p.start < until && p.stop > p.start)
      .slice(0, MAX_PROGRAMMES)
      .map((p) => ({ title: p.title, subTitle: p.subTitle, desc: p.desc, category: p.category, season: p.season, episode: p.episode, start: p.start, stop: p.stop }));
    return { id: c.id, num, name: c.name, logo: c.logo, url: c.url, programmes };
  });
}
