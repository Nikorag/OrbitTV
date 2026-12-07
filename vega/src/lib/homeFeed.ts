import { useEffect, useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import type { JfItem, MediaClient } from './jellyfin';
import type { LiveChannel } from './m3u';
import type { EpgProgramme } from './xmltv';
import { pickLive } from './picks';
import { loadLastChannel } from './storage';
import { ComingItem, groupBySeries } from './arr';
import { useComingSoon } from './useComingSoon';

/** What Home shows, as hooks, so the TV and phone layouts draw the same content. */

export type HeroData = { kind: 'jf'; item: JfItem } | { kind: 'live'; c: LiveChannel; p: EpgProgramme } | null;

// A few random picks per session (re-rolled when the server connection changes), so the hero doesn't reshuffle on every visit.
const heroPicks = new WeakMap<MediaClient, JfItem[]>();
export const HERO_COUNT = 5;

/** Random films and series from the whole library that have a backdrop picture. */
export function useRandomHeroes(jf: MediaClient | null): JfItem[] | undefined {
  const [items, setItems] = useState<JfItem[] | undefined>(() => (jf ? heroPicks.get(jf) : undefined));
  useEffect(() => {
    setItems(jf ? heroPicks.get(jf) : undefined); // never keep another server's picks
    if (!jf || heroPicks.has(jf)) return;
    let alive = true;
    // A random sample from across the whole library (not just its first page alphabetically).
    Promise.all([jf.libraryPage({ types: 'Movie', limit: 60, sortBy: 'Random' }), jf.libraryPage({ types: 'Series', limit: 60, sortBy: 'Random' })])
      .then(([movies, shows]) => {
        const pool = [...movies.items, ...shows.items].filter((i) => i.BackdropImageTags?.length);
        for (let k = pool.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [pool[k], pool[r]] = [pool[r], pool[k]]; }
        const picks = pool.slice(0, HERO_COUNT);
        heroPicks.set(jf, picks);
        if (alive) setItems(picks);
      })
      .catch(() => { if (alive) setItems([]); }); // no random picks: fall back to the latest titles instead of an empty hero for ever
    return () => { alive = false; };
  }, [jf]);
  return items; // undefined while loading
}

/** Today's top picks: channels worth watching now. */
export function useLiveNow() {
  const { channels, programmesFor, favourites } = useApp();
  const [lastId, setLastId] = useState<string | undefined>();
  useEffect(() => { loadLastChannel().then((v) => v && setLastId(v)); }, []);
  return useMemo(
    () => pickLive({ channels, programmesFor, favourites, lastChannelId: lastId, limit: 4 }).map(({ c, p }) => ({ c, title: p.title })),
    [channels, favourites, programmesFor, lastId],
  );
}

/** Coming soon: upcoming films (Radarr) and series (Sonarr, one tile per series), soonest first. */
export function useSoon(): ComingItem[] {
  const coming = useComingSoon();
  return useMemo(() => [...coming.movies, ...groupBySeries(coming.episodes)].sort((a, b) => a.date - b.date).slice(0, 20), [coming.movies, coming.episodes]);
}

/** The hero slides per Settings > Display > Home hero: random library titles and/or programmes on now. */
export function useHeroSlides(): { slides: HeroData[]; loading: boolean } {
  const { jf, home, channels, programmesFor, settings } = useApp();
  const randomHeroes = useRandomHeroes(jf);
  const liveHeroes = useMemo(() => {
    const now = Date.now();
    // Reservoir sampling: a random HERO_COUNT of the channels on air, without building the list of all of them.
    const pool: { c: LiveChannel; p: EpgProgramme }[] = [];
    let seen = 0;
    for (const c of channels) {
      const p = programmesFor(c).find((x) => x.start <= now && now < x.stop);
      if (!p) continue;
      seen++;
      if (pool.length < HERO_COUNT) pool.push({ c, p });
      else { const r = Math.floor(Math.random() * seen); if (r < HERO_COUNT) pool[r] = { c, p }; }
    }
    for (let k = pool.length - 1; k > 0; k--) { const r = Math.floor(Math.random() * (k + 1)); [pool[k], pool[r]] = [pool[r], pool[k]]; }
    return pool;
  }, [channels, programmesFor]);
  const fallback = home?.latestMovies[0] ?? home?.latestShows[0] ?? home?.resume[0];
  const jfSlides: HeroData[] = (randomHeroes?.length ? randomHeroes : fallback ? [fallback] : []).map((item) => ({ kind: 'jf', item }));
  const liveSlides: HeroData[] = liveHeroes.map((l) => ({ kind: 'live', ...l }));
  const mode = settings.heroSource;
  let slides: HeroData[] = [];
  if (mode === 'Jellyfin') slides = jfSlides;
  else if (mode === 'On Now') slides = liveSlides;
  else for (let k = 0; k < Math.max(jfSlides.length, liveSlides.length); k++) slides.push(...[jfSlides[k], liveSlides[k]].filter(Boolean) as HeroData[]);
  if (!slides.length) slides = jfSlides.length ? jfSlides : liveSlides;
  return { slides, loading: !!jf && randomHeroes === undefined && !slides.length };
}
