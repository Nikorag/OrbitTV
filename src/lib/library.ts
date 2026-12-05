import { Image, Platform } from 'react-native';
import type { MediaClient, JfItem } from './jellyfin';

type Key = { types: string; maxRating?: string };
export type Loaded = { items: JfItem[]; total: number };
/** Items fetched per request; the grid asks for the next page as you near the end. */
export const PAGE = 100;

const loaded = new WeakMap<MediaClient, Map<string, Loaded>>();
const inflight = new WeakMap<MediaClient, Map<string, Promise<Loaded>>>();
const prefetched = new Set<string>();
const keyOf = (k: Key) => `${k.types}|${k.maxRating ?? ''}`;

/** What has been loaded so far for this listing (so the screen reopens instantly where it left off). */
export const cachedLibrary = (jf: MediaClient, k: Key): Loaded | undefined => loaded.get(jf)?.get(keyOf(k));

/** Load the next page of a listing (the first, if nothing is loaded yet) and add it to what is cached. Overlapping calls share one request. */
export function loadMoreLibrary(jf: MediaClient, k: Key): Promise<Loaded> {
  const id = keyOf(k);
  let flight = inflight.get(jf);
  if (!flight) inflight.set(jf, (flight = new Map()));
  const running = flight.get(id);
  if (running) return running;
  let cache = loaded.get(jf);
  if (!cache) loaded.set(jf, (cache = new Map()));
  const have = cache.get(id);
  if (have && have.items.length >= have.total) return Promise.resolve(have);
  const p = jf
    .libraryPage({ types: k.types, maxRating: k.maxRating, startIndex: have?.items.length ?? 0, limit: PAGE })
    .then((page) => {
      const seen = new Set((have?.items ?? []).map((i) => i.Id));
      const fresh = page.items.filter((i) => !seen.has(i.Id));
      const items = [...(have?.items ?? []), ...fresh];
      // A page that adds nothing means there is no more to fetch (something was removed, or the server's count is off):
      // settle the total there, or the grid would ask for the same page every time the end is reached.
      const next: Loaded = { items, total: fresh.length ? page.total : items.length };
      cache!.set(id, next);
      return next;
    })
    .finally(() => flight!.delete(id));
  flight.set(id, p);
  return p;
}

/** Download poster images in the background (a few at a time) so tiles don't pop in while scrolling. */
export async function prefetchPosters(jf: MediaClient, items: JfItem[], isCancelled: () => boolean = () => false) {
  if (Platform.OS !== 'web') return; // TV boxes have little memory: images load on demand there
  const urls = items.map((i) => jf.poster(i)).filter((u): u is string => !!u && !prefetched.has(u)).slice(0, Platform.OS === 'web' ? 400 : 60);
  let next = 0;
  const worker = async () => {
    while (next < urls.length && !isCancelled()) {
      const u = urls[next++];
      prefetched.add(u);
      try {
        await Image.prefetch(u);
      } catch {
        prefetched.delete(u);
      }
    }
  };
  await Promise.all(Platform.OS === 'web' ? [worker(), worker(), worker(), worker()] : [worker(), worker()]);
}

/** Warm the movie and TV libraries (listing + artwork) shortly after sign-in. */
import { dbg } from './dbg';
export function warmLibraries(jf: MediaClient, isCancelled: () => boolean = () => false) {
  if (Platform.OS !== 'web') return;
  (async () => {
    for (const k of [{ types: 'Movie' }, { types: 'Series' }]) {
      if (isCancelled()) return;
      try {
        dbg(`warm: ${k.types}`);
        await prefetchPosters(jf, (await loadMoreLibrary(jf, k)).items, isCancelled);
        dbg(`warm: ${k.types} done`);
      } catch {
        /* the library screen surfaces errors itself */
      }
    }
  })();
}
