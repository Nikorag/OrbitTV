import { Image, Platform } from 'react-native';
import type { JellyfinClient, JfItem } from './jellyfin';

type Key = { types: string; maxRating?: string };
const cache = new WeakMap<JellyfinClient, Map<string, Promise<JfItem[]>>>();
const prefetched = new Set<string>();

/** Library listings are fetched once per session and reused, so screens open instantly. */
export function getLibrary(jf: JellyfinClient, k: Key): Promise<JfItem[]> {
  let m = cache.get(jf);
  if (!m) cache.set(jf, (m = new Map()));
  const id = `${k.types}|${k.maxRating ?? ''}`;
  let p = m.get(id);
  if (!p) {
    p = jf.library({ types: k.types, maxRating: k.maxRating });
    p.catch(() => m!.delete(id));
    m.set(id, p);
  }
  return p;
}

/** Download poster images in the background (a few at a time) so tiles don't pop in while scrolling. */
export async function prefetchPosters(jf: JellyfinClient, items: JfItem[], isCancelled: () => boolean = () => false) {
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
export function warmLibraries(jf: JellyfinClient, isCancelled: () => boolean = () => false) {
  if (Platform.OS !== 'web') return;
  (async () => {
    for (const k of [{ types: 'Movie' }, { types: 'Series' }]) {
      if (isCancelled()) return;
      try {
        dbg(`warm: ${k.types}`);
        await prefetchPosters(jf, await getLibrary(jf, k), isCancelled);
        dbg(`warm: ${k.types} done`);
      } catch {
        /* the library screen surfaces errors itself */
      }
    }
  })();
}
