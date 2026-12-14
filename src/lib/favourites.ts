import type { ChannelStore } from './channelStore';

/**
 * Favourites are stored as the channel ids that were starred, and are never silently dropped. A muxed channel is found
 * under any of its members' ids (its `aliases`), so a favourite saved before a second source was added still finds
 * its channel, and one saved on a channel keeps working if the source that supplied the primary id is removed later.
 */

/** The stored list resolved to today's channel ids (what screens compare against `channel.id`), without duplicates. */
export function resolveFavourites(raw: readonly string[], store: ChannelStore): string[] {
  const out = new Set<string>();
  for (const id of raw) {
    const c = store.get(id);
    if (c) out.add(c.id);
    else if (store.count === 0) out.add(id); // nothing loaded yet: show what is stored rather than flicker empty
  }
  return [...out];
}

/** Add every alias of a starred muxed channel to the stored list, so removing one source later doesn't orphan the star. Null = nothing to add. */
export function expandFavourites(raw: readonly string[], store: ChannelStore): string[] | null {
  if (!store.count || !raw.length) return null;
  const have = new Set(raw);
  const add: string[] = [];
  for (const id of raw) {
    const c = store.get(id);
    if (!c?.aliases) continue;
    for (const x of [c.id, ...c.aliases]) if (!have.has(x)) { have.add(x); add.push(x); }
  }
  return add.length ? [...raw, ...add] : null;
}

/** Star or unstar the channel `id` (any of its ids): unstarring removes every id it is stored under. */
export function toggleFavouriteIds(raw: readonly string[], store: ChannelStore, id: string): string[] {
  const c = store.get(id);
  const ids = new Set([id, ...(c ? [c.id, ...(c.aliases ?? [])] : [])]);
  return raw.some((x) => ids.has(x)) ? raw.filter((x) => !ids.has(x)) : [...raw, ...(c ? [c.id, ...(c.aliases ?? [])] : [id])];
}
