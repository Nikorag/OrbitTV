export type MenuKey = 'home' | 'guide' | 'favourites' | 'movies' | 'shows' | 'recordings' | 'search' | 'apps' | 'sources' | 'quit';
export type Grad = readonly [string, string];

const PALETTE: Grad[] = [
  ['#2c6ea8', '#0a1424'],
  ['#3b2a63', '#0f0a1f'],
  ['#1f5a2e', '#08140c'],
  ['#7a2d2d', '#1a0a0e'],
  ['#5a3a1f', '#1d130b'],
  ['#0f4a47', '#0a1f24'],
  ['#4a3a8a', '#130f2a'],
  ['#7a2d5a', '#1a0a14'],
];

/** Deterministic placeholder gradient for items without artwork. */
export function gradFor(seed: string): Grad {
  let h = 0;
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTE[h % PALETTE.length];
}

/** What the sidebar thumbnail shows: the last channel or title you played. */
import type { LiveChannel } from './lib/m3u';
export type Preview = { channel?: LiveChannel; label: string; colors: Grad; image?: string; /** Live stream to show playing in the preview window. */ liveUrl?: string; /** Other streams of the same channel to fall back to. */ liveAlternates?: string[]; /** A Jellyfin video is parked (paused) and shown as a still in the preview. */ vodParked?: boolean; vodItem?: import('./lib/jellyfin').JfItem };

export function fmtTime(ms: number) {
  const d = new Date(ms);
  const h = d.getHours();
  return `${h % 12 || 12}.${d.getMinutes().toString().padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`;
}
