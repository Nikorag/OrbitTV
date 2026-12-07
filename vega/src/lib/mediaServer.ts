import { JellyfinClient, signIn } from './jellyfin';
import type { JfSession, MediaClient, MediaServerKind } from './jellyfin';
import { PlexClient, plexSignIn } from './plex';

export const SERVER_KINDS: MediaServerKind[] = ['jellyfin', 'emby', 'plex'];
export const SERVER_NAMES: Record<MediaServerKind, string> = { jellyfin: 'Jellyfin', emby: 'Emby', plex: 'Plex' };
export const DEFAULT_PORT: Record<MediaServerKind, string> = { jellyfin: '8096', emby: '8096', plex: '32400' };

export const createClient = (s: JfSession): MediaClient => (s.kind === 'plex' ? new PlexClient(s) : new JellyfinClient(s));

/** Sign in to the chosen kind of server. For Plex the "password" is the X-Plex-Token. */
export function signInTo(kind: MediaServerKind, baseUrl: string, user: string, secret: string, deviceId: string): Promise<JfSession> {
  return kind === 'plex' ? plexSignIn(baseUrl, user, secret, deviceId) : signIn(baseUrl, user, secret, deviceId, kind);
}
