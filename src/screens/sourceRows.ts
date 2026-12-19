import { useMemo, useState } from 'react';
import { useApp } from '../state/AppState';
import { APP_VERSION } from '../lib/version';
import { DEFAULT_PORT, SERVER_KINDS, SERVER_NAMES } from '../lib/mediaServer';
import type { Settings } from '../lib/storage';
import { loadComingSoon } from '../lib/arr';
import { checkSeerr, seerrReady } from '../lib/seerr';
import { phoneSetupAvailable } from '../lib/phoneSetupNative';
import { mqttAvailable } from '../lib/mqtt/tcpTransport';
import { useHaStatus } from '../lib/haStatus';
import { Navigate, useIptvRows } from './iptvRows';

export const SECTIONS = [
  { key: 'jellyfin', label: 'Media server' },
  { key: 'iptv', label: 'IPTV sources' },
  { key: 'upcoming', label: 'Coming soon' },
  { key: 'playback', label: 'Playback' },
  { key: 'display', label: 'Display' },
  { key: 'homeassistant', label: 'Home Assistant' },
  { key: 'about', label: 'About' },
];

export type Row = {
  id: string;
  label: string;
  hint?: string;
  value: string;
  tone?: 'ok' | 'error';
  /** Not focusable, just shows information. */
  info?: boolean;
  /** Takes focus when the row appears (the first row of a sub-page, or the one just returned from). */
  preferred?: boolean;
  onPress?: () => void;
};

export type Editing = { title: string; initial: string; secret?: boolean; placeholder?: string; onSubmit: (v: string) => void };


/** The settings rows for one Settings section: shared by the TV screen and the phone layout, so both offer exactly the same settings. `setEditing` opens whatever text editor the layout uses. */
export function useSourceRows(section: string, setEditing: (e: Editing | null) => void, page = 'status', navigate?: Navigate, onPhoneSetup?: () => void): Row[] {
  const app = useApp();
  const { settings, update } = app;
  const ha = useHaStatus();
  const [arrCheck, setArrCheck] = useState<{ radarr?: string; sonarr?: string; seerr?: string; busy?: boolean }>({});

  const text = (key: 'jfUrl' | 'jfUser' | 'm3uUrl' | 'epgUrl' | 'xtreamUrl' | 'xtreamUser' | 'xtreamPass' | 'tmdbKey' | 'radarrUrl' | 'radarrKey' | 'sonarrUrl' | 'sonarrKey' | 'seerrUrl' | 'seerrLanguage' | 'mqttHost' | 'mqttPort' | 'mqttUser' | 'mqttName', title: string, placeholder: string) => () =>
    setEditing({ title, initial: settings[key], placeholder, onSubmit: (v) => { update({ [key]: v } as Partial<Settings>); setEditing(null); } });

  const cycle = <K extends keyof Settings>(key: K, options: Settings[K][]) => () =>
    update({ [key]: options[(options.indexOf(settings[key]) + 1) % options.length] } as Partial<Settings>);

  // IPTV sources > Settings.
  const lineupRows: Row[] = useMemo(() => [
          {
            id: 'tmdb', label: 'TMDB API key (optional)', hint: 'Used to find programme artwork (movies and TV) before falling back to TVMaze. Get a free key at themoviedb.org.',
            value: settings.tmdbKey ? `••••${settings.tmdbKey.slice(-4)}` : 'Not set', onPress: () => setEditing({ title: 'TMDB API key (leave empty to use TVMaze only)', initial: settings.tmdbKey, secret: true, placeholder: 'API key or read access token', onSubmit: (v) => { update({ tmdbKey: v }); setEditing(null); } }),
          },
          { id: 'refresh', label: 'Refresh playlists', value: settings.refresh, onPress: cycle('refresh', ['Manual', 'Daily', 'Weekly']) },
          { id: 'group', label: 'Group channels by', hint: 'If set to playlist group, channels use the group-title tag from your M3U file.', value: settings.groupBy, onPress: cycle('groupBy', ['Playlist group', 'Channel number']) },
          { id: 'hide', label: 'Hide empty channels', hint: 'Hide channels with no guide data once a guide is loaded.', value: settings.hideEmpty, onPress: cycle('hideEmpty', ['On', 'Off']) },
  ], [settings]);
  const iptvRows = useIptvRows(section === 'iptv', page, setEditing, lineupRows, navigate);

  const rows: Row[] = useMemo(() => {
    const jfConnected = app.jfStatus.kind === 'ok' && !!app.jf;
    const kind = settings.serverKind;
    const name = SERVER_NAMES[kind];
    const plex = kind === 'plex';
    const m3u = kind === 'm3u';
    switch (section) {
      case 'jellyfin':
        return [
          ...(onPhoneSetup && phoneSetupAvailable ? [{ id: 'phone-setup', label: 'Set up from your phone', hint: 'Scan a QR code and fill in your server addresses and keys on your phone instead of typing them here. Works over your home Wi-Fi only.', value: 'Show QR code', onPress: onPhoneSetup } as Row] : []),
          {
            id: 'jf-kind', label: 'Media server', hint: 'Jellyfin, Emby, Plex, an M3U playlist of films and series, or the films and series of an Xtream provider (VOD). Live TV recording needs Jellyfin or Emby; Plex covers your movies and shows; M3U and Xtream have no watched state or recording.', value: name,
            onPress: () => { const next = SERVER_KINDS[(SERVER_KINDS.indexOf(kind) + 1) % SERVER_KINDS.length]; if (jfConnected) app.disconnectJellyfin(); update({ serverKind: next }); },
          },
          { id: 'jf-url', label: m3u ? 'Playlist address' : 'Server address', value: settings.jfUrl || 'Not set', onPress: text('jfUrl', m3u ? 'M3U playlist address' : `${name} server address`, m3u ? 'https://example.com/vod.m3u' : kind === 'xtream' ? 'http://provider.example.com:8080' : `http://192.168.1.10:${DEFAULT_PORT[kind]}`) },
          ...(m3u ? [] : [{ id: 'jf-user', label: plex ? 'Name (optional)' : 'Username', value: settings.jfUser || (plex ? 'Plex' : 'Not set'), onPress: text('jfUser', plex ? 'Name to show' : `${name} username`, plex ? 'Your name' : `Your ${name} user`) } as Row]),
          ...(m3u ? [{ id: 'jf-pass', label: jfConnected ? 'Reload playlist' : 'Load playlist', hint: 'Fetches the playlist and lists its films and series. Entries are treated as VOD when they sit in a group such as Movies or Series, have /movie/ or /series/ in the address, or have S01E02 in the name.', value: app.jfStatus.kind === 'busy' ? 'Loading…' : 'Press OK', onPress: () => { app.connectJellyfin(''); } } as Row] : [{
            id: 'jf-pass', label: jfConnected ? 'Sign in again' : plex ? 'Plex token' : 'Password',
            hint: plex ? 'Your X-Plex-Token (in Plex Web: open any item, ⋯, Get Info, View XML, and copy X-Plex-Token from the address). Stored on this device.' : kind === 'xtream' ? 'Your Xtream password. It is stored on this device because the provider needs it in every stream address.' : 'Enter your password to sign in. Only the access token is stored, never the password.',
            value: app.jfStatus.kind === 'busy' ? 'Signing in…' : plex ? 'Enter token' : 'Enter password',
            onPress: () => setEditing({ title: plex ? 'Plex token' : `${name} password`, initial: '', secret: true, onSubmit: (v) => { setEditing(null); app.connectJellyfin(v); } }),
          } as Row]),
          { id: 'jf-status', label: 'Status', value: app.jfStatus.message ?? 'Not connected', tone: app.jfStatus.kind === 'ok' ? 'ok' : app.jfStatus.kind === 'error' ? 'error' : undefined, info: true },
          ...(jfConnected ? [{ id: 'jf-out', label: 'Sign out', value: '', onPress: app.disconnectJellyfin } as Row] : []),
        ];
      case 'iptv':
        return [];
      case 'upcoming': {
        const mask = (k: string) => (k ? `••••${k.slice(-4)}` : 'Not set');
        const check = async () => {
          setArrCheck({ busy: true });
          const d = await loadComingSoon({ url: settings.radarrUrl, key: settings.radarrKey }, { url: settings.sonarrUrl, key: settings.sonarrKey }, true);
          const line = (on: boolean, err: string | undefined, n: number, what: string) => (!on ? 'Not set up' : err ? err : `Connected: ${n} upcoming ${what}`);
          setArrCheck({
            radarr: line(!!(settings.radarrUrl && settings.radarrKey), d.errors.radarr, d.movies.length, 'film' + (d.movies.length === 1 ? '' : 's')),
            sonarr: line(!!(settings.sonarrUrl && settings.sonarrKey), d.errors.sonarr, d.episodes.length, 'episode' + (d.episodes.length === 1 ? '' : 's')),
          });
        };
        const checkSeerrNow = async () => {
          setArrCheck((c) => ({ ...c, busy: true, seerr: undefined }));
          let seerr: string;
          if (!seerrReady({ url: settings.seerrUrl, key: settings.seerrKey })) seerr = 'Not set up';
          else {
            try { const n = await checkSeerr({ url: settings.seerrUrl, key: settings.seerrKey }); seerr = `Connected: ${n} request${n === 1 ? '' : 's'}`; }
            catch (e) { seerr = e instanceof Error ? e.message : String(e); }
          }
          setArrCheck((c) => ({ ...c, busy: false, seerr }));
        };
        const tone = (s?: string) => (!s ? undefined : s.startsWith('Connected') ? ('ok' as const) : s === 'Not set up' ? undefined : ('error' as const));
        return [
          { id: 'rad-url', label: 'Radarr address', hint: 'Upcoming films appear in a Coming soon row on Home.', value: settings.radarrUrl || 'Not set', onPress: text('radarrUrl', 'Radarr address', 'http://192.168.1.10:7878') },
          { id: 'rad-key', label: 'Radarr API key', hint: 'Radarr > Settings > General > API Key.', value: mask(settings.radarrKey), onPress: () => setEditing({ title: 'Radarr API key', initial: settings.radarrKey, secret: true, onSubmit: (v) => { update({ radarrKey: v }); setEditing(null); } }) },
          { id: 'son-url', label: 'Sonarr address', hint: 'Upcoming episodes appear on Home and in a Coming soon tab on each series.', value: settings.sonarrUrl || 'Not set', onPress: text('sonarrUrl', 'Sonarr address', 'http://192.168.1.10:8989') },
          { id: 'son-key', label: 'Sonarr API key', hint: 'Sonarr > Settings > General > API Key.', value: mask(settings.sonarrKey), onPress: () => setEditing({ title: 'Sonarr API key', initial: settings.sonarrKey, secret: true, onSubmit: (v) => { update({ sonarrKey: v }); setEditing(null); } }) },
          { id: 'arr-test', label: 'Check connections', value: arrCheck.busy ? 'Checking…' : 'Press OK', onPress: () => { check(); } },
          ...(arrCheck.radarr ? [{ id: 'rad-status', label: 'Radarr', value: arrCheck.radarr, tone: tone(arrCheck.radarr), info: true } as Row] : []),
          ...(arrCheck.sonarr ? [{ id: 'son-status', label: 'Sonarr', value: arrCheck.sonarr, tone: tone(arrCheck.sonarr), info: true } as Row] : []),
          { id: 'seerr-url', label: 'Seerr address', hint: 'Seerr, Jellyseerr or Overseerr. Search then offers a Request button for films and shows that are not in your library, and Home lists your requests.', value: settings.seerrUrl || 'Not set', onPress: text('seerrUrl', 'Seerr address', 'http://192.168.1.10:5055') },
          { id: 'seerr-key', label: 'Seerr API key', hint: 'Seerr > Settings > General > API Key. Requests are made as that account.', value: mask(settings.seerrKey), onPress: () => setEditing({ title: 'Seerr API key', initial: settings.seerrKey, secret: true, onSubmit: (v) => { update({ seerrKey: v }); setEditing(null); } }) },
          { id: 'seerr-lang', label: 'Seerr language', hint: 'Language for search results and titles, as a TMDB code: en, en-GB, de, fr, es... Leave empty to use the Seerr server default.', value: settings.seerrLanguage || 'Server default', onPress: text('seerrLanguage', 'Seerr language code', 'en') },
          { id: 'seerr-test', label: 'Check Seerr', value: arrCheck.busy ? 'Checking…' : 'Press OK', onPress: () => { checkSeerrNow(); } },
          ...(arrCheck.seerr ? [{ id: 'seerr-status', label: 'Seerr', value: arrCheck.seerr, tone: tone(arrCheck.seerr), info: true } as Row] : []),
        ];
      }
      case 'playback':
        return [
          { id: 'resume', label: 'Resume last channel', hint: 'On startup, play the last channel you watched in the preview window. Press Back to make it full screen.', value: settings.resumeLast, onPress: cycle('resumeLast', ['On', 'Off']) },
          { id: 'direct', label: 'Prefer direct play', hint: 'Play the original file when the device can decode it. Falls back to server transcoding automatically.', value: settings.directPlay, onPress: cycle('directPlay', ['On', 'Off']) },
          { id: 'next', label: 'Autoplay next episode', hint: 'In the last 30 seconds of an episode an Up next card appears: press OK to play it now, Back to cancel, or do nothing and it starts after 10 seconds.', value: settings.autoplayNext, onPress: cycle('autoplayNext', ['On', 'Off']) },
          { id: 'guard', label: 'Recording guard', hint: 'Ask before tuning a channel that would take a stream from a recording in progress. Auto uses the tuner count from Jellyfin (admin accounts) or 1; or set how many streams you can run at once.', value: settings.recordingGuard, onPress: cycle('recordingGuard', ['Auto', '1', '2', '3', '4', 'Off']) },
          { id: 'fromstart', label: 'Offer to watch from start', hint: 'When you tune to a programme that is also in your Jellyfin library (or being recorded), a card offers to play it from the beginning. It goes away by itself after 5 seconds.', value: settings.offerFromStart, onPress: cycle('offerFromStart', ['On', 'Off']) },
          { id: 'quality', label: 'Transcode quality', hint: 'Bitrate limit used when the server has to transcode.', value: settings.maxQuality, onPress: cycle('maxQuality', ['Auto', '1080p', '720p']) },
        ];
      case 'homeassistant': {
        if (!mqttAvailable) return [{ id: 'ha-na', label: 'Home Assistant', hint: 'Publishing to an MQTT broker needs the Android TV app. It is not available on this device.', value: 'Not available', info: true }];
        const stateText = settings.mqttEnabled !== 'On' ? 'Off' : !settings.mqttHost.trim() ? 'Enter the broker address' : ha.state === 'connected' ? 'Connected' : ha.state === 'connecting' ? 'Connecting…' : ha.state === 'error' ? ha.message ?? 'Not connected' : 'Starting…';
        return [
          { id: 'ha-on', label: 'Publish to Home Assistant', hint: 'Shows Orbit in Home Assistant as a device (through its MQTT integration) with what is playing and Play, Pause and Stop buttons. Home Assistant has no media player for MQTT, so these appear as sensors and buttons. Needs the MQTT integration and a broker such as the Mosquitto add-on.', value: settings.mqttEnabled, onPress: cycle('mqttEnabled', ['On', 'Off']) },
          { id: 'ha-host', label: 'Broker address', hint: 'The address of your MQTT broker: usually the same machine as Home Assistant.', value: settings.mqttHost || 'Not set', onPress: text('mqttHost', 'MQTT broker address', '192.168.1.10') },
          { id: 'ha-port', label: 'Broker port', hint: 'Plain MQTT, normally 1883. TLS (8883) is not supported.', value: settings.mqttPort || '1883', onPress: text('mqttPort', 'MQTT broker port', '1883') },
          { id: 'ha-user', label: 'Username', hint: 'The MQTT user to sign in as (in the Mosquitto add-on: a Home Assistant user or one from its logins). Leave empty if the broker allows anonymous connections.', value: settings.mqttUser || 'Not set', onPress: text('mqttUser', 'MQTT username', 'mqtt-user') },
          { id: 'ha-pass', label: 'Password', value: settings.mqttPass ? '••••••••' : 'Not set', onPress: () => setEditing({ title: 'MQTT password', initial: settings.mqttPass, secret: true, onSubmit: (v) => { update({ mqttPass: v }); setEditing(null); } }) },
          { id: 'ha-name', label: 'Device name', hint: 'What the device is called in Home Assistant. Use a different name for each TV.', value: settings.mqttName || 'Orbit', onPress: text('mqttName', 'Device name in Home Assistant', 'Living room TV') },
          { id: 'ha-status', label: 'Status', value: stateText, tone: ha.state === 'connected' ? 'ok' : ha.state === 'error' ? 'error' : undefined, info: true },
        ];
      }
      case 'display':
        return [
          { id: 'clock', label: 'Show clock', value: settings.showClock, onPress: cycle('showClock', ['On', 'Off']) },
          { id: 'hero', label: 'Home hero', hint: 'Mixed picks a random Jellyfin title or a programme that is on now.', value: settings.heroSource, onPress: cycle('heroSource', ['Mixed', 'Jellyfin', 'On Now']) },
        ];
      default:
        return [
          { id: 'ver', label: 'Version', value: APP_VERSION, info: true },
          { id: 'priv', label: 'Privacy', hint: 'Both sources stay on your device. Orbit only streams what your server and playlist provide.', value: '', info: true },
        ];
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [section, settings, app.jfStatus, app.jf, arrCheck, onPhoneSetup, ha]);
  return section === 'iptv' ? iptvRows : rows;
}
