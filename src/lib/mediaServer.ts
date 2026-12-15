import { JellyfinClient, signIn } from './jellyfin';
import type { JfSession, MediaClient, MediaServerKind } from './jellyfin';
import { PlexClient, plexSignIn } from './plex';
import { M3uVodClient, m3uSignIn } from './m3uVod';
import { XtreamVodClient, xtreamSignIn } from './xtreamVod';

export const SERVER_KINDS: MediaServerKind[] = ['jellyfin', 'emby', 'plex', 'm3u', 'xtream'];
export const SERVER_NAMES: Record<MediaServerKind, string> = { jellyfin: 'Jellyfin', emby: 'Emby', plex: 'Plex', m3u: 'M3U (VOD)', xtream: 'Xtream (VOD)' };
export const DEFAULT_PORT: Record<MediaServerKind, string> = { jellyfin: '8096', emby: '8096', plex: '32400', m3u: '', xtream: '' };

/** Only Jellyfin and Emby can record Live TV. */
export const canRecord = (kind?: MediaServerKind) => kind !== 'plex' && kind !== 'm3u' && kind !== 'xtream';

export const createClient = (s: JfSession): MediaClient => (s.kind === 'plex' ? new PlexClient(s) : s.kind === 'm3u' ? new M3uVodClient(s) : s.kind === 'xtream' ? new XtreamVodClient(s) : new JellyfinClient(s));

/** Sign in to the chosen kind of server. For Plex the "password" is the X-Plex-Token. */
export function signInTo(kind: MediaServerKind, baseUrl: string, user: string, secret: string, deviceId: string): Promise<JfSession> {
  if (kind === 'm3u') return m3uSignIn(baseUrl, deviceId);
  if (kind === 'xtream') return xtreamSignIn(baseUrl, user, secret, deviceId);
  return kind === 'plex' ? plexSignIn(baseUrl, user, secret, deviceId) : signIn(baseUrl, user, secret, deviceId, kind);
}
