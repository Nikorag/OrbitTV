import { JellyfinClient } from '../lib/jellyfin';
import type { JfItem, JfTimer } from '../lib/jellyfin';

/** A Jellyfin server that lives in memory: fixed library, recordings and timers, for page stories and tests. */
export const MOCK_BASE = 'http://jellyfin.invalid';
export const mockSession = { baseUrl: MOCK_BASE, token: 'token', userId: 'u1', userName: 'jamie', deviceId: 'device' };
export const mockJellyfin = () => new JellyfinClient(mockSession);

const NAMES = ['Alien', 'Arrival', 'Blade Runner', 'Brazil', 'Casablanca', 'Dune', 'Gladiator', 'Heat', 'Inception', 'Jaws', 'Memento', 'Oldboy'];
const item = (type: string, prefix: string) => (n: string, i: number): JfItem => ({
  Id: `${prefix}${i}`, Name: n, Type: type, ProductionYear: 1980 + i, OfficialRating: 'PG-13', RunTimeTicks: 7200 * 1e7, Genres: ['Drama', 'Sci-Fi'],
  Overview: `${n} is a story that goes on for a while so the overview wraps in the banner.`, UserData: { PlaybackPositionTicks: i % 3 ? 0 : 1800 * 1e7 },
} as JfItem);
export const MOCK_MOVIES = NAMES.map(item('Movie', 'Movie'));
export const MOCK_SHOWS = NAMES.map(item('Series', 'Series'));

const at = (ms: number) => new Date(Date.UTC(2030, 0, 1, 20, 0, 0) + ms).toISOString();
export const MOCK_RECORDINGS = [
  { Id: 'r1', Name: 'Taskmaster', SeriesName: 'Taskmaster', EpisodeTitle: 'The Big Sleep', ChannelName: 'Dave', StartDate: at(-86400000), RunTimeTicks: 3600 * 1e7, Overview: 'Five comedians take on silly tasks.', IsSeries: true, UserData: {} },
  { Id: 'r2', Name: 'Taskmaster', SeriesName: 'Taskmaster', EpisodeTitle: 'Pasta', ChannelName: 'Dave', StartDate: at(-172800000), RunTimeTicks: 3600 * 1e7, IsSeries: true, UserData: {} },
  { Id: 'r3', Name: 'Heat', IsMovie: true, ChannelName: 'Film4', StartDate: at(-250000000), RunTimeTicks: 10200 * 1e7, ProductionYear: 1995, UserData: {} },
] as JfItem[];
export const MOCK_TIMERS: JfTimer[] = [{ Id: 't1', Name: 'Taskmaster', ChannelName: 'Dave', StartDate: at(3600000), EndDate: at(7200000), Status: 'New', PrePaddingSeconds: 0 }];

function respond(url: string): unknown {
  const u = url.replace(MOCK_BASE, '').split('?')[0];
  const type = /IncludeItemTypes=Movie/.test(url) ? MOCK_MOVIES : MOCK_SHOWS;
  if (/\/Users\/u1\/Items$/.test(u) && /IncludeItemTypes=(Movie|Series)/.test(url)) return { Items: type, TotalRecordCount: type.length };
  if (u === '/LiveTv/Recordings') return { Items: MOCK_RECORDINGS };
  if (u === '/LiveTv/Timers') return { Items: MOCK_TIMERS };
  if (u === '/LiveTv/SeriesTimers') return { Items: [] };
  if (u === '/System/Configuration/livetv') return { TunerHosts: [{ TunerCount: 2 }] };
  if (/\/Items\/Resume$/.test(u)) return { Items: MOCK_MOVIES.slice(0, 4) };
  if (/\/Items\/Latest$/.test(u)) return MOCK_MOVIES.slice(4, 9);
  return { Items: [], TotalRecordCount: 0 };
}

/** Route fetches to the mock server. Returns a function that restores the real fetch. */
export function installMockJellyfin(): () => void {
  const real = globalThis.fetch;
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : (input as Request).url;
    if (new URL(url, 'http://localhost').origin !== MOCK_BASE) return real(input, init);
    const body = JSON.stringify(respond(url));
    return { ok: true, status: 200, text: async () => body, json: async () => JSON.parse(body) } as Response;
  }) as typeof fetch;
  return () => { globalThis.fetch = real; };
}
