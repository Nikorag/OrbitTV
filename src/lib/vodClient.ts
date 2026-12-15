import { JfError } from './jellyfin';
import type { JfItem, JfLiveChannel, JfProgram, JfSeriesTimer, JfSession, JfTimer, JfView, MediaClient, MediaServerKind } from './jellyfin';
import type { JfStream } from './tracks';

/** One playable film or episode of a VOD library. */
import { lookupVod } from './vodMeta';
import type { VodIds } from './vodMeta';
import { loadVodCache, MAX_AGE_MS, saveVodCache } from './vodCache';

export type Entry = { ids?: VodIds; id: string; name: string; year?: number; group: string; logo?: string; backdrop?: string; overview?: string; genres?: string[]; url: string; show?: string; season?: number; episode?: number };
export type Show = { ids?: VodIds; id: string; name: string; logo?: string; backdrop?: string; overview?: string; year?: number; genres?: string[]; episodes: Entry[] };
export type Library = { movies: Entry[]; shows: Show[]; byId: Map<string, Entry | { id: string }> };

const providerIds = (ids?: VodIds) => (ids && (ids.tmdb || ids.tvdb || ids.imdb) ? { ...(ids.tmdb ? { Tmdb: ids.tmdb } : {}), ...(ids.tvdb ? { Tvdb: ids.tvdb } : {}), ...(ids.imdb ? { Imdb: ids.imdb } : {}) } : undefined);

export const movieItem = (e: Entry): JfItem => ({
  Id: e.id, Name: e.name, Type: 'Movie', ProductionYear: e.year, Overview: e.overview, Genres: e.genres ?? (e.group ? [e.group] : undefined),
  ImageTags: e.logo ? { Primary: e.logo } : undefined, BackdropImageTags: e.backdrop ? [e.backdrop] : undefined, MediaSources: [{ Id: e.id }], UserData: {}, ProviderIds: providerIds(e.ids),
});
export const showItem = (s: Show): JfItem => ({
  Id: s.id, Name: s.name, Type: 'Series', ProductionYear: s.year, Overview: s.overview, Genres: s.genres,
  ImageTags: s.logo ? { Primary: s.logo } : undefined, BackdropImageTags: s.backdrop ? [s.backdrop] : undefined, UserData: {}, ProviderIds: providerIds(s.ids),
});
export const episodeItem = (e: Entry, seriesId: string): JfItem => ({
  Id: e.id, Name: e.name, Type: 'Episode', Overview: e.overview, SeriesId: seriesId, SeriesName: e.show, ParentIndexNumber: e.season, IndexNumber: e.episode,
  ImageTags: e.logo ? { Primary: e.logo } : undefined, MediaSources: [{ Id: e.id }], UserData: {},
});

/**
 * A film-and-series library with no media server behind it (an M3U playlist, an Xtream provider): browse, search and
 * play work; there is no watched state, Continue watching, recording or transcoding. A subclass supplies the
 * library, and (when listing is cheap but detail is not) the episodes of a show and extra detail for one item.
 */
export abstract class VodClient implements MediaClient {
  abstract readonly kind: MediaServerKind;
  /** The library once it has loaded, so directUrl() can answer synchronously (an item can only be played after it was listed). */
  protected loaded: Library | null = null;
  private pending: Promise<Library> | null = null;
  constructor(public s: JfSession) {}

  /** Download and parse the whole catalogue from the source. */
  protected abstract fetchLibrary(): Promise<Library>;
  /** The name of this library's cache file (see vodCache.cacheName). */
  protected abstract cacheName(): string;
  /** Episodes of a show when they are not part of the listing. */
  protected async fetchEpisodes(_show: Show): Promise<void> {}
  /** Fuller detail from the provider for one film or show (synopsis, artwork) when the listing does not have it. */
  protected async fetchDetail(_id: string): Promise<void> {}

  /**
   * The catalogue: from the cache on the device when there is one (refreshed behind the scenes once it is old), otherwise
   * downloaded now. Downloading tens of thousands of titles takes long enough that it must not happen on every launch.
   */
  protected lib(): Promise<Library> {
    return (this.pending ??= (async () => {
      const name = this.cacheName();
      const hit = await loadVodCache(name);
      if (hit) {
        if (Date.now() - hit.at > MAX_AGE_MS) this.refresh(name);
        return (this.loaded = hit.library);
      }
      const l = await this.fetchLibrary();
      saveVodCache(name, l);
      return (this.loaded = l);
    })().catch((e) => { this.pending = null; throw e; }));
  }
  private refresh(name: string) {
    this.fetchLibrary().then((l) => { saveVodCache(name, l); this.loaded = l; this.pending = Promise.resolve(l); }, () => {});
  }
  /** Start loading now so the first screen does not wait for it. */
  protected warm() { this.lib().catch(() => {}); }

  private linked = new WeakSet<object>();
  /**
   * Match a film or show to TMDB / TVDB (see vodMeta.ts) and fill in what the provider left out. Waits a few seconds at
   * most: a slow lookup carries on in the background and is used the next time the title is opened.
   */
  private async link(kind: 'movie' | 'series', t: Entry | Show) {
    if (this.linked.has(t)) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const meta = await Promise.race([lookupVod(kind, t.name, t.year, t.ids), new Promise<null>((r) => { timer = setTimeout(() => r(null), 4000); })]).finally(() => clearTimeout(timer));
    if (!meta) return;
    this.linked.add(t);
    t.ids = { ...meta.ids, ...Object.fromEntries(Object.entries(t.ids ?? {}).filter(([, v]) => v)) };
    t.overview ||= meta.overview;
    t.year ??= meta.year;
    t.genres ??= meta.genres;
    t.backdrop ??= meta.backdrop;
    t.logo ??= meta.poster;
  }

  private async all(types: string): Promise<JfItem[]> {
    const l = await this.lib();
    return types.includes('Series') ? l.shows.map(showItem) : l.movies.map(movieItem);
  }

  // ---- no watched state or server-side features ---------------------------
  async setPlayed(): Promise<void> {}
  async clearProgress(): Promise<void> {}
  async liveChannels(): Promise<JfLiveChannel[]> { return []; }
  async livePrograms(_c: string, _f: number, _t: number): Promise<JfProgram[]> { return []; }
  async recordProgram(): Promise<void> { throw new JfError('Recording is not available here.'); }
  async recordSeries(): Promise<void> { throw new JfError('Recording is not available here.'); }
  async timers(): Promise<JfTimer[]> { return []; }
  async seriesTimers(): Promise<JfSeriesTimer[]> { return []; }
  async tunerCount(): Promise<number> { return 0; }
  async cancelTimer(): Promise<void> {}
  async cancelSeriesTimer(): Promise<void> {}
  async deleteRecording(): Promise<void> {}
  async recordings(): Promise<JfItem[]> { return []; }
  async nextUp(): Promise<JfItem[]> { return []; }
  async resume(): Promise<JfItem[]> { return []; }
  reportStart() { return Promise.resolve(); }
  reportProgress() { return Promise.resolve(); }
  reportStopped() { return Promise.resolve(); }

  // ---- library ------------------------------------------------------------
  async views(): Promise<JfView[]> {
    const l = await this.lib();
    return [
      ...(l.movies.length ? [{ Id: 'movies', Name: 'Movies', CollectionType: 'movies' }] : []),
      ...(l.shows.length ? [{ Id: 'shows', Name: 'TV Shows', CollectionType: 'tvshows' }] : []),
    ];
  }

  /** Newest first means last in the list, which is where providers add new titles. */
  async latest(types: string, limit = 16): Promise<JfItem[]> { return (await this.all(types)).reverse().slice(0, limit); }

  async libraryPage(opts: { types: string; maxRating?: string; startIndex?: number; limit?: number; sortBy?: string }): Promise<{ items: JfItem[]; total: number }> {
    let items = await this.all(opts.types);
    if (opts.sortBy === 'DateCreated') items = items.reverse();
    else items = items.sort((a, b) => a.Name.localeCompare(b.Name));
    const start = opts.startIndex ?? 0;
    return { items: items.slice(start, start + (opts.limit ?? 200)), total: items.length };
  }
  async library(opts: { types: string; maxRating?: string; limit?: number }): Promise<JfItem[]> { return (await this.libraryPage(opts)).items; }

  async search(term: string, limit = 30): Promise<JfItem[]> {
    const q = term.trim().toLowerCase();
    if (!q) return [];
    const l = await this.lib();
    return [...l.movies.filter((m) => m.name.toLowerCase().includes(q)).map(movieItem), ...l.shows.filter((s) => s.name.toLowerCase().includes(q)).map(showItem)].slice(0, limit);
  }

  async item(id: string): Promise<JfItem> {
    const l = await this.lib();
    const show = l.shows.find((s) => s.id === id);
    if (show) { await this.fetchDetail(id); await this.link('series', show); return showItem(show); }
    const e = l.byId.get(id) as Entry | undefined;
    if (!e || !('url' in e)) throw new JfError('Not found', 404);
    if (e.show) return episodeItem(e, l.shows.find((s) => s.name === e.show)?.id ?? '');
    await this.fetchDetail(id);
    await this.link('movie', e);
    return movieItem(e);
  }

  async mediaStreams(): Promise<JfStream[]> { return []; }

  async episodes(seriesId: string): Promise<JfItem[]> {
    const s = (await this.lib()).shows.find((x) => x.id === seriesId);
    if (!s) return [];
    if (!s.episodes.length) await this.fetchEpisodes(s);
    return s.episodes.map((e) => episodeItem(e, s.id));
  }

  // ---- images and playback --------------------------------------------------
  poster(it: JfItem) { return it.ImageTags?.Primary; }
  landscape(it: JfItem) { return it.BackdropImageTags?.[0] ?? it.ImageTags?.Primary; }
  backdrop(it: JfItem) { return it.BackdropImageTags?.[0]; }

  directUrl(id: string): string {
    const e = this.loaded?.byId.get(id);
    return e && 'url' in e ? e.url : '';
  }
  // No transcoder behind a library like this: the stream is played as it is.
  hlsUrl(id: string, _playSessionId?: string, _maxBitrate?: number): string { return this.directUrl(id); }
}
