import { proxied } from './proxy';
import { APP_VERSION } from './version';
import { JfError, normalizeUrl, TICKS } from './jellyfin';
import type { JfItem, JfLiveChannel, JfProgram, JfSeriesTimer, JfSession, JfTimer, JfView, MediaClient } from './jellyfin';
import type { JfStream } from './tracks';

/**
 * Plex Media Server, adapted to the app's media-server shape (the Jellyfin-style `JfItem`s the screens use).
 * Libraries, Continue watching, search, artwork, playback and watched state work. Live TV and recording are not
 * available on Plex through this client: those calls return nothing or say so.
 *
 * Signing in takes the server address and an X-Plex-Token (Plex has no username/password login on the server itself).
 */

const PRODUCT = 'Orbit TV';
const ID = 'com.plexapp.plugins.library';
const MS_TO_TICKS = TICKS / 1000;

type PlexStream = { id: number; streamType: number; index?: number; language?: string; languageCode?: string; codec?: string; displayTitle?: string; extendedDisplayTitle?: string; channels?: number; default?: boolean; forced?: boolean; selected?: boolean; key?: string };
type PlexMeta = {
  ratingKey: string; title: string; type: string; summary?: string; year?: number; duration?: number; contentRating?: string;
  Genre?: { tag: string }[]; grandparentRatingKey?: string; grandparentTitle?: string; parentIndex?: number; index?: number;
  thumb?: string; art?: string; grandparentThumb?: string; grandparentArt?: string; viewOffset?: number; viewCount?: number;
  Media?: { Part?: { key: string; Stream?: PlexStream[] }[] }[];
};
type Container<T = PlexMeta> = { MediaContainer: { size?: number; totalSize?: number; Metadata?: T[]; Directory?: { key: string; title: string; type: string }[]; Hub?: { type: string; Metadata?: PlexMeta[] }[] } };

const TYPES: Record<string, string> = { movie: 'Movie', show: 'Series', season: 'Season', episode: 'Episode' };

export function plexItem(m: PlexMeta): JfItem {
  const episode = m.type === 'episode';
  return {
    Id: m.ratingKey,
    Name: m.title,
    Type: TYPES[m.type] ?? m.type,
    Overview: m.summary,
    ProductionYear: m.year,
    RunTimeTicks: m.duration ? m.duration * MS_TO_TICKS : undefined,
    OfficialRating: m.contentRating,
    Genres: m.Genre?.map((g) => g.tag),
    SeriesId: m.grandparentRatingKey,
    SeriesName: m.grandparentTitle,
    ParentIndexNumber: m.parentIndex,
    IndexNumber: m.index,
    // On Plex these hold image paths (not cache tags); poster()/landscape()/backdrop() below turn them into URLs.
    ImageTags: { Primary: (episode ? m.grandparentThumb ?? m.thumb : m.thumb) || undefined, Thumb: (episode ? m.thumb : m.art) || undefined },
    BackdropImageTags: m.art ? [m.art] : undefined,
    ParentBackdropItemId: m.grandparentRatingKey,
    ParentBackdropImageTags: m.grandparentArt ? [m.grandparentArt] : undefined,
    UserData: { PlaybackPositionTicks: m.viewOffset ? m.viewOffset * MS_TO_TICKS : 0, Played: (m.viewCount ?? 0) > 0 },
    MediaSources: m.Media?.length ? [{ Id: m.ratingKey }] : undefined,
  };
}

export class PlexClient implements MediaClient {
  readonly kind = 'plex' as const;
  /** Where each video's file is on the server, filled in as items are read. */
  private parts = new Map<string, string>();
  /** Server address for URLs the browser loads directly (images, video); goes through the proxy on an https page. */
  private get root() { return proxied(this.s.baseUrl); }
  private sections: Promise<{ key: string; title: string; type: string }[]> | null = null;
  constructor(public s: JfSession) {}

  private headers(): Record<string, string> {
    return {
      Accept: 'application/json',
      'X-Plex-Token': this.s.token,
      'X-Plex-Client-Identifier': this.s.deviceId,
      'X-Plex-Product': PRODUCT,
      'X-Plex-Version': APP_VERSION,
      'X-Plex-Platform': 'Android',
      'X-Plex-Device': 'Android TV',
    };
  }

  private async get<T = Container>(path: string): Promise<T> {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), 20000);
    try {
      const res = await fetch(`${this.s.baseUrl}${path}`, { signal: ctl.signal, headers: this.headers() });
      if (res.status === 401) throw new JfError('Not authorised', 401);
      if (!res.ok) throw new JfError(`Server returned ${res.status}`, res.status);
      const text = await res.text();
      return (text ? JSON.parse(text) : undefined) as T;
    } catch (e) {
      if (e instanceof JfError) throw e;
      if ((e as Error).name === 'AbortError') throw new JfError('Server did not respond');
      throw new JfError('Cannot reach server. Check the address.');
    } finally {
      clearTimeout(timer);
    }
  }
  private fire(path: string) { return this.get(path).then(() => {}, () => {}); }

  private items(r: Container) {
    const out = (r.MediaContainer.Metadata ?? []).map((m) => { this.remember(m); return plexItem(m); });
    return out;
  }
  private remember(m: PlexMeta) {
    const key = m.Media?.[0]?.Part?.[0]?.key;
    if (key) this.parts.set(m.ratingKey, key);
  }

  private librarySections() {
    if (!this.sections) this.sections = this.get('/library/sections').then((r) => r.MediaContainer.Directory ?? []).catch((e) => { this.sections = null; throw e; });
    return this.sections;
  }
  private async sectionsFor(types: string) {
    const want = types.includes('Series') ? 'show' : 'movie';
    return (await this.librarySections()).filter((d) => d.type === want);
  }

  // ---- watched state ------------------------------------------------------
  setPlayed(id: string, played: boolean) { return this.get(`/:/${played ? 'scrobble' : 'unscrobble'}?key=${id}&identifier=${ID}`).then(() => {}); }
  clearProgress(id: string) { return this.get(`/:/progress?key=${id}&identifier=${ID}&time=0&state=stopped`).then(() => {}); }

  // ---- Live TV and recording: not available through Plex here -------------
  async liveChannels(): Promise<JfLiveChannel[]> { return []; }
  async livePrograms(_c: string, _f: number, _t: number): Promise<JfProgram[]> { return []; }
  async recordProgram(): Promise<void> { throw new JfError('Recording is not available with Plex.'); }
  async recordSeries(): Promise<void> { throw new JfError('Recording is not available with Plex.'); }
  async timers(): Promise<JfTimer[]> { return []; }
  async seriesTimers(): Promise<JfSeriesTimer[]> { return []; }
  async tunerCount(): Promise<number> { return 0; }
  async cancelTimer(): Promise<void> {}
  async cancelSeriesTimer(): Promise<void> {}
  async deleteRecording(): Promise<void> {}
  async recordings(): Promise<JfItem[]> { return []; }

  // ---- library -----------------------------------------------------------
  async views(): Promise<JfView[]> {
    return (await this.librarySections()).map((d) => ({ Id: d.key, Name: d.title, CollectionType: d.type === 'show' ? 'tvshows' : d.type === 'movie' ? 'movies' : d.type }));
  }

  /** Plex's On Deck: in-progress items plus the next episode of shows being watched. */
  private async onDeck(limit: number) {
    return this.items(await this.get(`/library/onDeck?X-Plex-Container-Start=0&X-Plex-Container-Size=${limit * 2}`));
  }
  async resume(limit = 12): Promise<JfItem[]> {
    return (await this.onDeck(limit)).filter((i) => (i.UserData?.PlaybackPositionTicks ?? 0) > 0).slice(0, limit);
  }
  async nextUp(limit = 16): Promise<JfItem[]> {
    return (await this.onDeck(limit)).filter((i) => !(i.UserData?.PlaybackPositionTicks ?? 0) && i.Type === 'Episode').slice(0, limit);
  }

  async latest(types: string, limit = 16): Promise<JfItem[]> {
    const secs = await this.sectionsFor(types);
    const lists = await Promise.all(secs.map((d) => this.get(`/library/sections/${d.key}/recentlyAdded?X-Plex-Container-Start=0&X-Plex-Container-Size=${limit}${d.type === 'show' ? '&type=2' : ''}`).then((r) => this.items(r))));
    return lists.flat().slice(0, limit);
  }

  /** One page across all libraries of that kind (movies, or shows). Parental rating limits are not applied on Plex. */
  async libraryPage(opts: { types: string; maxRating?: string; startIndex?: number; limit?: number; sortBy?: string }): Promise<{ items: JfItem[]; total: number }> {
    const secs = await this.sectionsFor(opts.types);
    const start = opts.startIndex ?? 0;
    const limit = opts.limit ?? 200;
    const sort = opts.sortBy && opts.sortBy !== 'SortName' ? `&sort=${encodeURIComponent(opts.sortBy)}` : '&sort=titleSort';
    // totals first, so a page can span the end of one library and the start of the next
    const sizes = await Promise.all(secs.map((d) => this.get(`/library/sections/${d.key}/all?X-Plex-Container-Start=0&X-Plex-Container-Size=0`).then((r) => r.MediaContainer.totalSize ?? r.MediaContainer.size ?? 0)));
    const total = sizes.reduce((a, b) => a + b, 0);
    const items: JfItem[] = [];
    let offset = 0;
    for (let i = 0; i < secs.length && items.length < limit; i++) {
      const from = Math.max(0, start + items.length - offset);
      if (from < sizes[i]) {
        const r = await this.get(`/library/sections/${secs[i].key}/all?X-Plex-Container-Start=${from}&X-Plex-Container-Size=${limit - items.length}${sort}`);
        items.push(...this.items(r));
      }
      offset += sizes[i];
    }
    return { items, total };
  }
  async library(opts: { types: string; maxRating?: string; limit?: number }): Promise<JfItem[]> { return (await this.libraryPage(opts)).items; }

  async search(term: string, limit = 30): Promise<JfItem[]> {
    const r = await this.get(`/hubs/search?query=${encodeURIComponent(term)}&limit=${limit}`);
    const out: JfItem[] = [];
    for (const hub of r.MediaContainer.Hub ?? []) {
      if (hub.type !== 'movie' && hub.type !== 'show') continue;
      for (const m of hub.Metadata ?? []) { this.remember(m); out.push(plexItem(m)); }
    }
    return out.slice(0, limit);
  }

  async item(id: string): Promise<JfItem> {
    const r = await this.get(`/library/metadata/${id}`);
    const m = r.MediaContainer.Metadata?.[0];
    if (!m) throw new JfError('Not found', 404);
    this.remember(m);
    return plexItem(m);
  }

  async mediaStreams(id: string): Promise<JfStream[]> {
    const r = await this.get(`/library/metadata/${id}`);
    const m = r.MediaContainer.Metadata?.[0];
    if (m) this.remember(m);
    const streams = m?.Media?.[0]?.Part?.[0]?.Stream ?? [];
    const KIND: Record<number, string> = { 1: 'Video', 2: 'Audio', 3: 'Subtitle' };
    // `Index` carries Plex's stream id, which is what the transcoder takes to pick a track
    return streams.filter((x) => KIND[x.streamType]).map((x) => ({
      Index: x.id, Type: KIND[x.streamType], Language: x.languageCode ?? x.language, DisplayTitle: x.extendedDisplayTitle ?? x.displayTitle,
      Codec: x.codec, Channels: x.channels, IsDefault: x.default || x.selected, IsForced: x.forced, IsExternal: !!x.key,
    }));
  }

  async episodes(seriesId: string): Promise<JfItem[]> { return this.items(await this.get(`/library/metadata/${seriesId}/allLeaves`)); }

  // ---- images -----------------------------------------------------------
  private img(path: string | undefined, w: number, h: number) {
    return path ? `${this.root}/photo/:/transcode?width=${w}&height=${h}&minSize=1&upscale=0&url=${encodeURIComponent(path)}&X-Plex-Token=${this.s.token}` : undefined;
  }
  poster(it: JfItem, width = 400) { return this.img(it.ImageTags?.Primary, width, Math.round(width * 1.5)); }
  landscape(it: JfItem, width = 640) {
    const p = it.ImageTags?.Thumb ?? it.BackdropImageTags?.[0] ?? it.ParentBackdropImageTags?.[0];
    return p ? this.img(p, width, Math.round((width * 9) / 16)) : this.poster(it, width);
  }
  backdrop(it: JfItem, width = 1280) { return this.img(it.BackdropImageTags?.[0] ?? it.ParentBackdropImageTags?.[0], width, Math.round((width * 9) / 16)); }

  // ---- playback ---------------------------------------------------------
  /** The original file. Needs the file's location, learned when the item was read; otherwise falls back to a transcode. */
  directUrl(id: string): string {
    const part = this.parts.get(id);
    return part ? `${this.root}${part}?download=0&X-Plex-Token=${this.s.token}` : this.hlsUrl(id, id, 20000000);
  }

  hlsUrl(id: string, playSessionId: string, maxBitrate: number, webSafe = false, tracks: { audio?: number; subtitle?: number | null; subtitleText?: boolean } = {}): string {
    const q = [
      `path=${encodeURIComponent(`/library/metadata/${id}`)}`,
      'mediaIndex=0', 'partIndex=0', 'protocol=hls', 'fastSeek=1', 'directPlay=0', 'directStream=1',
      `maxVideoBitrate=${Math.round(maxBitrate / 1000)}`,
      `videoCodec=${webSafe ? 'h264' : 'h264,hevc'}`,
      `audioCodec=${webSafe ? 'aac,mp3' : 'aac,ac3,eac3,mp3'}`,
      `session=${encodeURIComponent(playSessionId)}`,
      `X-Plex-Client-Identifier=${encodeURIComponent(this.s.deviceId)}`,
      `X-Plex-Product=${encodeURIComponent(PRODUCT)}`,
      'X-Plex-Platform=Android',
      `X-Plex-Token=${this.s.token}`,
    ];
    if (tracks.audio !== undefined) q.push(`audioStreamID=${tracks.audio}`);
    if (tracks.subtitle != null) q.push(`subtitleStreamID=${tracks.subtitle}`, 'subtitles=burn');
    else if (tracks.subtitle === null) q.push('subtitleStreamID=0');
    return `${this.root}/video/:/transcode/universal/start.m3u8?${q.join('&')}`;
  }

  private timeline(id: string, state: 'playing' | 'paused' | 'stopped', posTicks: number) {
    return this.fire(`/:/timeline?ratingKey=${id}&key=${encodeURIComponent(`/library/metadata/${id}`)}&identifier=${ID}&state=${state}&time=${Math.round(posTicks / MS_TO_TICKS)}`);
  }
  reportStart(id: string, _sessionId: string, posTicks: number) { return this.timeline(id, 'playing', posTicks); }
  reportProgress(id: string, _sessionId: string, posTicks: number, paused: boolean) { return this.timeline(id, paused ? 'paused' : 'playing', posTicks); }
  reportStopped(id: string, _sessionId: string, posTicks: number) { return this.timeline(id, 'stopped', posTicks); }
}

/** Check the server and token, and make a session. `token` is the X-Plex-Token. */
export async function plexSignIn(baseUrl: string, name: string, token: string, deviceId: string): Promise<JfSession> {
  const base = normalizeUrl(baseUrl);
  const session: JfSession = { baseUrl: base, token: token.trim(), userId: 'plex', userName: name || 'Plex', deviceId, kind: 'plex' };
  try {
    await new PlexClient(session).views();
  } catch (e) {
    if (e instanceof JfError && e.status === 401) throw new JfError('That token was not accepted', 401);
    throw e;
  }
  return session;
}
