import type { JfItem } from './jellyfin';

/**
 * The Next up row: the next unwatched episode of each series being followed. Anything already in
 * Continue watching is left out (it's the same episode, part-way through). Jellyfin returns one episode
 * per series, but we keep only the first per series anyway so a repeat can't appear.
 */
export function nextUpRow(nextUp: JfItem[], resume: JfItem[], limit = 12): JfItem[] {
  const resuming = new Set(resume.map((r) => r.Id));
  const seen = new Set<string>();
  const out: JfItem[] = [];
  for (const it of nextUp) {
    if (it.Type !== 'Episode' || resuming.has(it.Id)) continue;
    const key = it.SeriesId ?? it.Id;
    if (seen.has(key)) continue; // one episode per series
    seen.add(key);
    out.push(it);
    if (out.length >= limit) break;
  }
  return out;
}
