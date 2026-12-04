import React, { useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { Glow } from '../components/atoms/Glow/Glow';
import { EditModal } from '../components/organisms/EditModal/EditModal';
import { colors } from '../theme';
import { APP_VERSION } from '../lib/version';
import { useApp } from '../state/AppState';
import { DEFAULT_PORT, SERVER_KINDS, SERVER_NAMES } from '../lib/mediaServer';
import type { Settings } from '../lib/storage';
import { loadComingSoon } from '../lib/arr';
import { checkSeerr, seerrReady } from '../lib/seerr';

export const SECTIONS = [
  { key: 'jellyfin', label: 'Media server' },
  { key: 'iptv', label: 'IPTV playlist' },
  { key: 'upcoming', label: 'Coming soon' },
  { key: 'playback', label: 'Playback' },
  { key: 'display', label: 'Display' },
  { key: 'about', label: 'About' },
];

/** Left-hand section list shown in the sidebar on the Sources screen. */
export function SourcesNav({ section, onSection, preferNav = true }: { section: string; onSection: (k: string) => void; preferNav?: boolean }) {
  return (
    <>
      <T size={30} weight={500} style={{ position: 'absolute', left: 40, top: 348 }}>Sources</T>
      <View style={{ position: 'absolute', left: 40, top: 400 }}>
        {SECTIONS.map((s) => (
          <Focusable key={s.key} hasTVPreferredFocus={preferNav && s.key === section} onFocusChange={(f) => f && onSection(s.key)} style={{ height: 36, justifyContent: 'center' }}>
            {(f) => <T size={f || s.key === section ? 22 : 18} weight={f || s.key === section ? 600 : 400} color={f || s.key === section ? colors.white : colors.textSoft}>{s.label}</T>}
          </Focusable>
        ))}
      </View>
    </>
  );
}

type Row = {
  id: string;
  label: string;
  hint?: string;
  value: string;
  tone?: 'ok' | 'error';
  /** Not focusable, just shows information. */
  info?: boolean;
  onPress?: () => void;
};

type Editing = { title: string; initial: string; secret?: boolean; placeholder?: string; onSubmit: (v: string) => void };

export function SourcesScreen({ section }: { section: string }) {
  const app = useApp();
  const { settings, update } = app;
  const [editing, setEditing] = useState<Editing | null>(null);
  const [arrCheck, setArrCheck] = useState<{ radarr?: string; sonarr?: string; seerr?: string; busy?: boolean }>({});

  const text = (key: 'jfUrl' | 'jfUser' | 'm3uUrl' | 'epgUrl' | 'xtreamUrl' | 'xtreamUser' | 'xtreamPass' | 'tmdbKey' | 'radarrUrl' | 'radarrKey' | 'sonarrUrl' | 'sonarrKey' | 'seerrUrl', title: string, placeholder: string) => () =>
    setEditing({ title, initial: settings[key], placeholder, onSubmit: (v) => { update({ [key]: v } as Partial<Settings>); setEditing(null); } });

  const cycle = <K extends keyof Settings>(key: K, options: Settings[K][]) => () =>
    update({ [key]: options[(options.indexOf(settings[key]) + 1) % options.length] } as Partial<Settings>);

  const rows: Row[] = useMemo(() => {
    const jfConnected = app.jfStatus.kind === 'ok' && !!app.jf;
    const kind = settings.serverKind;
    const name = SERVER_NAMES[kind];
    const plex = kind === 'plex';
    const live = app.liveStatus;
    switch (section) {
      case 'jellyfin':
        return [
          {
            id: 'jf-kind', label: 'Media server', hint: 'Jellyfin, Emby or Plex. Live TV recording needs Jellyfin or Emby; Plex covers your movies and shows.', value: name,
            onPress: () => { const next = SERVER_KINDS[(SERVER_KINDS.indexOf(kind) + 1) % SERVER_KINDS.length]; if (jfConnected) app.disconnectJellyfin(); update({ serverKind: next }); },
          },
          { id: 'jf-url', label: 'Server address', value: settings.jfUrl || 'Not set', onPress: text('jfUrl', `${name} server address`, `http://192.168.1.10:${DEFAULT_PORT[kind]}`) },
          { id: 'jf-user', label: plex ? 'Name (optional)' : 'Username', value: settings.jfUser || (plex ? 'Plex' : 'Not set'), onPress: text('jfUser', plex ? 'Name to show' : `${name} username`, plex ? 'Your name' : `Your ${name} user`) },
          {
            id: 'jf-pass', label: jfConnected ? 'Sign in again' : plex ? 'Plex token' : 'Password',
            hint: plex ? 'Your X-Plex-Token (in Plex Web: open any item, ⋯, Get Info, View XML, and copy X-Plex-Token from the address). Stored on this device.' : 'Enter your password to sign in. Only the access token is stored, never the password.',
            value: app.jfStatus.kind === 'busy' ? 'Signing in…' : plex ? 'Enter token' : 'Enter password',
            onPress: () => setEditing({ title: plex ? 'Plex token' : `${name} password`, initial: '', secret: true, onSubmit: (v) => { setEditing(null); app.connectJellyfin(v); } }),
          },
          { id: 'jf-status', label: 'Status', value: app.jfStatus.message ?? 'Not connected', tone: app.jfStatus.kind === 'ok' ? 'ok' : app.jfStatus.kind === 'error' ? 'error' : undefined, info: true },
          ...(jfConnected ? [{ id: 'jf-out', label: 'Sign out', value: '', onPress: app.disconnectJellyfin } as Row] : []),
        ];
      case 'iptv':
        return [
          { id: 'src', label: 'Provider type', hint: 'M3U: a playlist URL and optional XMLTV guide. Xtream: server, username and password.', value: settings.iptvSource, onPress: cycle('iptvSource', ['M3U', 'Xtream']) },
          ...(settings.iptvSource === 'Xtream' ? [
          { id: 'xt-url', label: 'Xtream server', hint: 'For Xtream Codes providers: enter server, username and password and Orbit builds the playlist and guide for you.', value: settings.xtreamUrl || 'Not set', onPress: text('xtreamUrl', 'Xtream server address', 'http://provider.example.com:8080') },
          { id: 'xt-user', label: 'Xtream username', value: settings.xtreamUser || 'Not set', onPress: text('xtreamUser', 'Xtream username', 'Username') },
          { id: 'xt-pass', label: 'Xtream password', value: settings.xtreamPass ? '••••••••' : 'Not set', onPress: () => setEditing({ title: 'Xtream password', initial: settings.xtreamPass, secret: true, onSubmit: (v) => { update({ xtreamPass: v }); setEditing(null); } }) },
          ] as Row[] : [
          { id: 'm3u', label: 'Playlist URL (M3U)', value: settings.m3uUrl || 'Not set', onPress: text('m3uUrl', 'M3U playlist URL', 'https://example.com/playlist.m3u') },
          { id: 'epg', label: 'Guide URL (XMLTV)', value: settings.epgUrl || 'Not set', onPress: text('epgUrl', 'XMLTV guide URL (optional)', 'https://example.com/guide.xml') },
          ] as Row[]),
          {
            id: 'tmdb', label: 'TMDB API key (optional)', hint: 'Used to find programme artwork (movies and TV) before falling back to TVMaze. Get a free key at themoviedb.org.',
            value: settings.tmdbKey ? `••••${settings.tmdbKey.slice(-4)}` : 'Not set', onPress: text('tmdbKey', 'TMDB API key (leave empty to use TVMaze only)', 'API key or read access token'),
          },
          { id: 'reload', label: 'Refresh now', hint: 'Download the playlist and guide again.', value: live.kind === 'busy' ? live.message ?? 'Working…' : 'Press OK', onPress: () => { app.refreshLive(); } },
          { id: 'live-status', label: 'Status', value: live.message ?? 'Nothing loaded', tone: live.kind === 'ok' ? 'ok' : live.kind === 'error' ? 'error' : undefined, info: true },
          { id: 'refresh', label: 'Refresh playlist', value: settings.refresh, onPress: cycle('refresh', ['Manual', 'Daily', 'Weekly']) },
          { id: 'group', label: 'Group channels by', hint: 'If set to playlist group, channels use the group-title tag from your M3U file.', value: settings.groupBy, onPress: cycle('groupBy', ['Playlist group', 'Channel number']) },
          { id: 'resume', label: 'Resume last channel', hint: 'On startup, play the last channel you watched in the preview window. Press Back to make it full screen.', value: settings.resumeLast, onPress: cycle('resumeLast', ['On', 'Off']) },
          { id: 'hide', label: 'Hide empty channels', hint: 'Hide channels with no guide data once a guide is loaded.', value: settings.hideEmpty, onPress: cycle('hideEmpty', ['On', 'Off']) },
        ];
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
          { id: 'seerr-test', label: 'Check Seerr', value: arrCheck.busy ? 'Checking…' : 'Press OK', onPress: () => { checkSeerrNow(); } },
          ...(arrCheck.seerr ? [{ id: 'seerr-status', label: 'Seerr', value: arrCheck.seerr, tone: tone(arrCheck.seerr), info: true } as Row] : []),
        ];
      }
      case 'playback':
        return [
          { id: 'direct', label: 'Prefer direct play', hint: 'Play the original file when the device can decode it. Falls back to server transcoding automatically.', value: settings.directPlay, onPress: cycle('directPlay', ['On', 'Off']) },
          { id: 'next', label: 'Autoplay next episode', hint: 'In the last 30 seconds of an episode an Up next card appears: press OK to play it now, Back to cancel, or do nothing and it starts after 10 seconds.', value: settings.autoplayNext, onPress: cycle('autoplayNext', ['On', 'Off']) },
          { id: 'guard', label: 'Recording guard', hint: 'Ask before tuning a channel that would take a stream from a recording in progress. Auto uses the tuner count from Jellyfin (admin accounts) or 1; or set how many streams you can run at once.', value: settings.recordingGuard, onPress: cycle('recordingGuard', ['Auto', '1', '2', '3', '4', 'Off']) },
          { id: 'fromstart', label: 'Offer to watch from start', hint: 'When you tune to a programme that is also in your Jellyfin library (or being recorded), a card offers to play it from the beginning. It goes away by itself after 5 seconds.', value: settings.offerFromStart, onPress: cycle('offerFromStart', ['On', 'Off']) },
          { id: 'quality', label: 'Transcode quality', hint: 'Bitrate limit used when the server has to transcode.', value: settings.maxQuality, onPress: cycle('maxQuality', ['Auto', '1080p', '720p']) },
        ];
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
  }, [section, settings, app.jfStatus, app.jf, app.liveStatus, arrCheck]);

  return (
    <>
      {/* The list scrolls inside its own full-height box (starting 110px down, rows slide up to the top edge as before). If it were allowed to overflow, focusing a row near the bottom scrolled the
          whole stage (sidebar included) and exposed the empty strip below it. */}
      <ScrollView style={{ position: 'absolute', left: 380, top: 0, width: 820, height: 720 }} contentContainerStyle={{ paddingTop: 110, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <View style={{ borderTopWidth: 1, borderTopColor: colors.line }}>
        {rows.map((r) => {
          const body = (f: boolean) => (
            <>
              <View style={{ gap: 6, flex: 1, paddingRight: 16 }}>
                <T size={20} weight={f || r.hint ? 600 : 400}>{r.label}</T>
                {r.hint ? <T size={16} weight={300} style={{ lineHeight: 22 }}>{r.hint}</T> : null}
              </View>
              <T size={19} weight={f ? 600 : 300} color={r.tone === 'error' ? colors.errorText : r.tone === 'ok' ? colors.ok : f ? colors.white : colors.textSoft} style={{ maxWidth: 380, textAlign: 'right' }} numberOfLines={2} ellipsizeMode="middle">{r.value}</T>
              {f && <Glow />}
            </>
          );
          const base = { minHeight: r.hint ? 84 : 56, paddingHorizontal: 18, paddingVertical: r.hint ? 12 : 0, flexDirection: 'row' as const, alignItems: 'center' as const, borderWidth: 1, borderColor: 'transparent', borderBottomColor: colors.line };
          return r.info ? (
            <View key={r.id} style={base}>{body(false)}</View>
          ) : (
            <Focusable key={r.id} onPress={r.onPress} style={base} focusedStyle={{ backgroundColor: 'rgba(8,36,160,0.55)', borderColor: '#8fb0ff' }}>
              {body}
            </Focusable>
          );
        })}
        </View>
      </ScrollView>
      {editing && <EditModal {...editing} onCancel={() => setEditing(null)} />}
    </>
  );
}
