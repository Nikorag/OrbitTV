import { APP_VERSION } from './version';
import { proxied } from './proxy';
import type { JfStream } from './tracks';

/** Which kind of media server a session is for. Emby shares Jellyfin's API (with an /emby prefix); Plex has its own (see plex.ts). */
export type MediaServerKind = 'jellyfin' | 'emby' | 'plex' | 'm3u' | 'xtream';

export type JfSession = { baseUrl: string; token: string; userId: string; userName: string; deviceId: string; kind?: MediaServerKind };

export type JfItem = {
  Id: string;
  Name: string;
  Type: string; // Movie | Series | Episode | Season | ...
  Overview?: string;
  ProductionYear?: number;
  RunTimeTicks?: number;
  OfficialRating?: string;
  Genres?: string[];
  SeriesId?: string;
  SeriesName?: string;
  ParentIndexNumber?: number;
  IndexNumber?: number;
  ProviderIds?: Record<string, string>;
  ImageTags?: { Primary?: string; Thumb?: string };
  BackdropImageTags?: string[];
  ImageBlurHashes?: Record<string, Record<string, string>>;
  ParentBackdropItemId?: string;
  ParentBackdropImageTags?: string[];
  UserData?: { PlaybackPositionTicks?: number; Played?: boolean };
  MediaSources?: { Id: string }[];
  // Live TV recordings
  IsSeries?: boolean;
  IsMovie?: boolean;
  EpisodeTitle?: string;
  Status?: string; // Recording status, e.g. InProgress / Completed
  ChannelName?: string;
  StartDate?: string;
  EndDate?: string;
  SeriesTimerId?: string;
  Path?: string;
};

export type JfLiveChannel = { Id: string; Name: string; Number?: string; ChannelNumber?: string };
export type JfProgram = { Id: string; ChannelId: string; Name: string; StartDate: string; EndDate: string; IsSeries?: boolean; TimerId?: string; SeriesTimerId?: string };
export type JfTimer = { Overview?: string; Id: string; ProgramId?: string; ChannelId?: string; ChannelName?: string; Name: string; StartDate: string; EndDate: string; SeriesTimerId?: string; Status?: string; PrePaddingSeconds?: number; PostPaddingSeconds?: number };
export type JfSeriesTimer = { Id: string; Name: string; ChannelName?: string; RecordAnyChannel?: boolean; RecordNewOnly?: boolean; Days?: string[] };

export type JfView = { Id: string; Name: string; CollectionType?: string };

export const TICKS = 10_000_000;
const CLIENT = 'Orbit TV';
const VERSION = APP_VERSION;

export function normalizeUrl(input: string): string {
  let u = input.trim().replace(/\/+$/, '');
  if (u && !/^https?:\/\//i.test(u)) u = `http://${u}`;
  return u;
}

export function authHeader(deviceId: string, token?: string) {
  const parts = [`Client="${CLIENT}"`, `Device="Android TV"`, `DeviceId="${deviceId}"`, `Version="${VERSION}"`];
  if (token) parts.push(`Token="${token}"`);
  return `MediaBrowser ${parts.join(', ')}`;
}

const apiPrefix = (kind?: MediaServerKind) => (kind === 'emby' ? '/emby' : '');

async function request<T>(baseUrl: string, path: string, deviceId: string, token: string | undefined, init?: RequestInit, kind?: MediaServerKind): Promise<T> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const emby = kind === 'emby';
    const res = await fetch(`${baseUrl}${apiPrefix(kind)}${path}`, {
      ...init,
      signal: ctl.signal,
      headers: {
        Accept: 'application/json',
        ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
        ...(emby ? { 'X-Emby-Authorization': authHeader(deviceId, token), ...(token ? { 'X-Emby-Token': token } : {}) } : { Authorization: authHeader(deviceId, token) }),
        ...(init?.headers ?? {}),
      },
    });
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

export class JfError extends Error {
  constructor(message: string, public status?: number) {
    super(message);
  }
}

export async function signIn(baseUrl: string, username: string, password: string, deviceId: string, kind: 'jellyfin' | 'emby' = 'jellyfin'): Promise<JfSession> {
  const base = normalizeUrl(baseUrl);
  try {
    const r = await request<{ AccessToken: string; User: { Id: string; Name: string } }>(
      base, '/Users/AuthenticateByName', deviceId, undefined,
      { method: 'POST', body: JSON.stringify({ Username: username, Pw: password }) }, kind,
    );
    return { baseUrl: base, token: r.AccessToken, userId: r.User.Id, userName: r.User.Name, deviceId, kind };
  } catch (e) {
    if (e instanceof JfError && e.status === 401) throw new JfError('Wrong username or password', 401);
    throw e;
  }
}

export class JellyfinClient implements MediaClient {
  constructor(public s: JfSession) {}
  get kind(): MediaServerKind { return this.s.kind ?? 'jellyfin'; }
  /** Base for URLs the player and image views fetch directly (Emby serves its API under /emby). */
  private get base() { return proxied(`${this.s.baseUrl}${apiPrefix(this.s.kind)}`); }

  private get<T>(path: string) {
    return request<T>(this.s.baseUrl, path, this.s.deviceId, this.s.token, undefined, this.s.kind);
  }
  private postJson<T>(path: string, body: unknown) {
    return request<T>(this.s.baseUrl, path, this.s.deviceId, this.s.token, { method: 'POST', body: JSON.stringify(body) }, this.s.kind);
  }
  private post(path: string, body: unknown) {
    return request<void>(this.s.baseUrl, path, this.s.deviceId, this.s.token, { method: 'POST', body: JSON.stringify(body) }, this.s.kind);
  }

  private del(path: string) {
    return request<void>(this.s.baseUrl, path, this.s.deviceId, this.s.token, { method: 'DELETE' }, this.s.kind);
  }

  // ---- watched state ----------------------------------------------------

  /** Mark a film, episode, season or series watched / unwatched (a season or series applies to all its episodes). Resets the resume position. */
  setPlayed(id: string, played: boolean) {
    const path = `/Users/${this.s.userId}/PlayedItems/${id}`;
    return played ? this.post(path, {}) : this.del(path);
  }
  /** Forget the resume position (the item leaves Continue watching) without changing whether it is watched. */
  clearProgress(id: string) {
    return this.post(`/Users/${this.s.userId}/Items/${id}/UserData`, { PlaybackPositionTicks: 0 });
  }

  // ---- Live TV: recordings and timers -----------------------------------

  async liveChannels(): Promise<JfLiveChannel[]> {
    const r = await this.get<{ Items: JfLiveChannel[] }>(`/LiveTv/Channels?userId=${this.s.userId}&Limit=5000&AddCurrentProgram=false`);
    return r.Items;
  }

  /** Guide entries on one Jellyfin channel overlapping [fromMs, toMs]. */
  async livePrograms(channelId: string, fromMs: number, toMs: number): Promise<JfProgram[]> {
    const r = await this.postJson<{ Items: JfProgram[] }>('/LiveTv/Programs', {
      ChannelIds: [channelId],
      UserId: this.s.userId,
      MinEndDate: new Date(fromMs).toISOString(),
      MaxStartDate: new Date(toMs).toISOString(),
      EnableTotalRecordCount: false,
    });
    return r.Items;
  }

  /** Record one programme (uses the server's default timer settings for it). */
  async recordProgram(programId: string): Promise<void> {
    const d = await this.get<Record<string, unknown>>(`/LiveTv/Timers/Defaults?programId=${programId}`);
    await this.post('/LiveTv/Timers', d);
  }

  /** Record every episode of the programme's series. */
  async recordSeries(programId: string): Promise<void> {
    // Jellyfin has no /LiveTv/SeriesTimers/Defaults (that path is read as a series-timer id and 404s):
    // the one defaults endpoint is /LiveTv/Timers/Defaults, which returns a series-timer template.
    const defaults = this.s.kind === 'emby' ? '/LiveTv/SeriesTimers/Defaults' : '/LiveTv/Timers/Defaults';
    const d = await this.get<Record<string, unknown>>(`${defaults}?programId=${programId}`);
    await this.post('/LiveTv/SeriesTimers', d);
  }

  async timers(): Promise<JfTimer[]> {
    return (await this.get<{ Items: JfTimer[] }>('/LiveTv/Timers')).Items;
  }
  async seriesTimers(): Promise<JfSeriesTimer[]> {
    return (await this.get<{ Items: JfSeriesTimer[] }>('/LiveTv/SeriesTimers')).Items;
  }
  /**
   * Total tuners across the Live TV tuner hosts, read from the server's live TV configuration (admin
   * accounts only). Returns 0 when it can't be read or every host is "unlimited" (TunerCount 0).
   */
  async tunerCount(): Promise<number> {
    try {
      const c = await this.get<{ TunerHosts?: { TunerCount?: number }[] }>('/System/Configuration/livetv');
      return (c.TunerHosts ?? []).reduce((n, h) => n + (h.TunerCount && h.TunerCount > 0 ? h.TunerCount : 0), 0);
    } catch {
      return 0;
    }
  }
  cancelTimer(id: string) {
    return this.del(`/LiveTv/Timers/${id}`);
  }
  cancelSeriesTimer(id: string) {
    return this.del(`/LiveTv/SeriesTimers/${id}`);
  }

  /** Delete a recording (and its file) from the server. */
  deleteRecording(id: string) {
    return this.del(`/LiveTv/Recordings/${id}`);
  }

  /** Finished and in-progress recordings. */
  async recordings(): Promise<JfItem[]> {
    const r = await this.get<{ Items: JfItem[] }>(
      `/LiveTv/Recordings?userId=${this.s.userId}&EnableImages=true&Fields=${JellyfinClient.FIELDS},Path`,
    );
    return r.Items;
  }

  private static FIELDS = 'Overview,Genres,ProductionYear,OfficialRating,RunTimeTicks,ParentBackdropImageTags,ParentBackdropItemId';

  async views(): Promise<JfView[]> {
    const r = await this.get<{ Items: JfView[] }>(`/Users/${this.s.userId}/Views`);
    return r.Items;
  }

  /** The next unwatched episode of each series the user is following (not ones already part-way through). */
  async nextUp(limit = 16): Promise<JfItem[]> {
    const r = await this.get<{ Items: JfItem[] }>(
      `/Shows/NextUp?UserId=${this.s.userId}&Limit=${limit}&EnableResumable=false&EnableRewatching=false&Fields=${JellyfinClient.FIELDS}`,
    );
    return r.Items;
  }

  async resume(limit = 12): Promise<JfItem[]> {
    const r = await this.get<{ Items: JfItem[] }>(
      `/Users/${this.s.userId}/Items/Resume?Limit=${limit}&MediaTypes=Video&Fields=${JellyfinClient.FIELDS}`,
    );
    return r.Items;
  }

  /** Recently added items. `types` e.g. "Movie" or "Movie,Series". */
  async latest(types: string, limit = 16): Promise<JfItem[]> {
    return this.get<JfItem[]>(
      `/Users/${this.s.userId}/Items/Latest?Limit=${limit}&IncludeItemTypes=${types}&Fields=${JellyfinClient.FIELDS}`,
    );
  }

  /** One page of the movie/series library, with the total number of items so callers can load the rest as you scroll. */
  async libraryPage(opts: { types: string; maxRating?: string; startIndex?: number; limit?: number; sortBy?: string }): Promise<{ items: JfItem[]; total: number }> {
    const q = [
      `Recursive=true`,
      `IncludeItemTypes=${opts.types}`,
      `SortBy=${opts.sortBy ?? 'SortName'}`,
      `SortOrder=Ascending`,
      `StartIndex=${opts.startIndex ?? 0}`,
      `Limit=${opts.limit ?? 200}`,
      `EnableTotalRecordCount=true`,
      `Fields=${JellyfinClient.FIELDS}`,
      opts.maxRating ? `MaxOfficialRating=${encodeURIComponent(opts.maxRating)}` : '',
    ].filter(Boolean);
    const r = await this.get<{ Items: JfItem[]; TotalRecordCount?: number }>(`/Users/${this.s.userId}/Items?${q.join('&')}`);
    return { items: r.Items, total: r.TotalRecordCount ?? r.Items.length };
  }

  async library(opts: { types: string; maxRating?: string; limit?: number }): Promise<JfItem[]> {
    return (await this.libraryPage(opts)).items;
  }

  /** Movies and series whose name matches `term`. */
  async search(term: string, limit = 30): Promise<JfItem[]> {
    const q = [
      `Recursive=true`,
      `IncludeItemTypes=Movie,Series`,
      `SearchTerm=${encodeURIComponent(term)}`,
      `SortBy=SortName`,
      `Limit=${limit}`,
      `Fields=${JellyfinClient.FIELDS}`,
    ];
    const r = await this.get<{ Items: JfItem[] }>(`/Users/${this.s.userId}/Items?${q.join('&')}`);
    return r.Items;
  }

  async item(id: string): Promise<JfItem> {
    return this.get<JfItem>(`/Users/${this.s.userId}/Items/${id}`);
  }

  /** Audio, video and subtitle streams of a video's first media source. */
  async mediaStreams(id: string): Promise<JfStream[]> {
    const it = await this.get<{ MediaSources?: { MediaStreams?: JfStream[] }[] }>(`/Users/${this.s.userId}/Items/${id}?Fields=MediaSources`);
    return it.MediaSources?.[0]?.MediaStreams ?? [];
  }

  async episodes(seriesId: string): Promise<JfItem[]> {
    const r = await this.get<{ Items: JfItem[] }>(
      `/Shows/${seriesId}/Episodes?UserId=${this.s.userId}&Fields=Overview,RunTimeTicks`,
    );
    return r.Items;
  }

  // ---- images ---------------------------------------------------------

  poster(it: JfItem, width = 400): string | undefined {
    const tag = it.ImageTags?.Primary;
    return tag ? `${this.base}/Items/${it.Id}/Images/Primary?maxWidth=${width}&tag=${tag}` : undefined;
  }

  /** 16:9 art: Thumb/Backdrop, falling back to the parent's backdrop (episodes) or the poster. */
  landscape(it: JfItem, width = 640): string | undefined {
    const b = this.base;
    if (it.ImageTags?.Thumb) return `${b}/Items/${it.Id}/Images/Thumb?maxWidth=${width}&tag=${it.ImageTags.Thumb}`;
    if (it.BackdropImageTags?.[0]) return `${b}/Items/${it.Id}/Images/Backdrop?maxWidth=${width}&tag=${it.BackdropImageTags[0]}`;
    if (it.ParentBackdropItemId && it.ParentBackdropImageTags?.[0])
      return `${b}/Items/${it.ParentBackdropItemId}/Images/Backdrop?maxWidth=${width}&tag=${it.ParentBackdropImageTags[0]}`;
    return this.poster(it, width);
  }

  backdrop(it: JfItem, width = 1280): string | undefined {
    const b = this.base;
    if (it.BackdropImageTags?.[0]) return `${b}/Items/${it.Id}/Images/Backdrop?maxWidth=${width}&tag=${it.BackdropImageTags[0]}`;
    if (it.ParentBackdropItemId && it.ParentBackdropImageTags?.[0])
      return `${b}/Items/${it.ParentBackdropItemId}/Images/Backdrop?maxWidth=${width}&tag=${it.ParentBackdropImageTags[0]}`;
    return undefined;
  }

  // ---- playback -------------------------------------------------------

  /** Original file, no transcoding. Fails on codecs the device can't decode. */
  directUrl(id: string): string {
    return `${this.base}/Videos/${id}/stream.mp4?static=true&MediaSourceId=${id}&DeviceId=${this.s.deviceId}&ApiKey=${this.s.token}`;
  }

  /** HLS with server-side transcoding as needed. `maxBitrate` in bits per second. */
  /** `webSafe` limits codecs to what every browser decodes (H.264 / AAC). */
  hlsUrl(id: string, playSessionId: string, maxBitrate: number, webSafe = false, tracks: { audio?: number; subtitle?: number | null; subtitleText?: boolean } = {}): string {
    const q = [
      `MediaSourceId=${id}`,
      `DeviceId=${this.s.deviceId}`,
      `PlaySessionId=${playSessionId}`,
      `ApiKey=${this.s.token}`,
      `VideoCodec=${webSafe ? 'h264' : 'h264,hevc'}`,
      `AudioCodec=${webSafe ? 'aac,mp3' : 'aac,ac3,eac3,mp3'}`,
      `MaxStreamingBitrate=${maxBitrate}`,
      `TranscodingMaxAudioChannels=6`,
      `SegmentContainer=ts`,
      `BreakOnNonKeyFrames=true`,
    ];
    if (tracks.audio !== undefined) q.push(`AudioStreamIndex=${tracks.audio}`);
    // Text subtitles travel beside the video (a WebVTT track in the HLS playlist) so the picture is not re-encoded; the
    // player draws them. Picture subtitles (PGS, DVD) can only be burned into the video, which forces a full re-encode.
    if (tracks.subtitle != null) q.push(`SubtitleStreamIndex=${tracks.subtitle}`, `SubtitleMethod=${tracks.subtitleText ? 'Hls' : 'Encode'}`);
    else if (tracks.subtitle === null) q.push(`SubtitleStreamIndex=-1`);
    return `${this.base}/Videos/${id}/master.m3u8?${q.join('&')}`;
  }

  reportStart(id: string, sessionId: string, posTicks: number) {
    return this.post('/Sessions/Playing', { ItemId: id, MediaSourceId: id, PlaySessionId: sessionId, PositionTicks: posTicks, CanSeek: true }).catch(() => {});
  }
  reportProgress(id: string, sessionId: string, posTicks: number, paused: boolean) {
    return this.post('/Sessions/Playing/Progress', { ItemId: id, MediaSourceId: id, PlaySessionId: sessionId, PositionTicks: posTicks, IsPaused: paused }).catch(() => {});
  }
  reportStopped(id: string, sessionId: string, posTicks: number) {
    return this.post('/Sessions/Playing/Stopped', { ItemId: id, MediaSourceId: id, PlaySessionId: sessionId, PositionTicks: posTicks }).catch(() => {});
  }
}

/** What the app needs from a media server. Jellyfin and Emby implement it in this file, Plex in plex.ts. */
export interface MediaClient {
  readonly kind: MediaServerKind;
  setPlayed(id: string, played: boolean): Promise<void>;
  clearProgress(id: string): Promise<void>;
  liveChannels(): Promise<JfLiveChannel[]>;
  livePrograms(channelId: string, fromMs: number, toMs: number): Promise<JfProgram[]>;
  recordProgram(programId: string): Promise<void>;
  recordSeries(programId: string): Promise<void>;
  timers(): Promise<JfTimer[]>;
  seriesTimers(): Promise<JfSeriesTimer[]>;
  tunerCount(): Promise<number>;
  cancelTimer(id: string): Promise<void>;
  cancelSeriesTimer(id: string): Promise<void>;
  deleteRecording(id: string): Promise<void>;
  recordings(): Promise<JfItem[]>;
  views(): Promise<JfView[]>;
  nextUp(limit?: number): Promise<JfItem[]>;
  resume(limit?: number): Promise<JfItem[]>;
  latest(types: string, limit?: number): Promise<JfItem[]>;
  libraryPage(opts: { types: string; maxRating?: string; startIndex?: number; limit?: number; sortBy?: string }): Promise<{ items: JfItem[]; total: number }>;
  library(opts: { types: string; maxRating?: string; limit?: number }): Promise<JfItem[]>;
  search(term: string, limit?: number): Promise<JfItem[]>;
  item(id: string): Promise<JfItem>;
  mediaStreams(id: string): Promise<JfStream[]>;
  episodes(seriesId: string): Promise<JfItem[]>;
  poster(it: JfItem, width?: number): string | undefined;
  landscape(it: JfItem, width?: number): string | undefined;
  backdrop(it: JfItem, width?: number): string | undefined;
  directUrl(id: string): string;
  hlsUrl(id: string, playSessionId: string, maxBitrate: number, webSafe?: boolean, tracks?: { audio?: number; subtitle?: number | null; subtitleText?: boolean }): string;
  reportStart(id: string, sessionId: string, posTicks: number): Promise<void>;
  reportProgress(id: string, sessionId: string, posTicks: number, paused: boolean): Promise<void>;
  reportStopped(id: string, sessionId: string, posTicks: number): Promise<void>;
}

export function runtimeLabel(ticks?: number): string {
  if (!ticks) return '';
  const min = Math.round(ticks / TICKS / 60);
  return min >= 60 ? `${Math.floor(min / 60)}h ${(min % 60).toString().padStart(2, '0')}m` : `${min}m`;
}

export function itemTitle(it: JfItem): string {
  if (it.Type === 'Episode') {
    const se = it.ParentIndexNumber != null && it.IndexNumber != null ? `S${it.ParentIndexNumber} E${it.IndexNumber} · ` : '';
    return `${se}${it.Name}`;
  }
  return it.Name;
}
