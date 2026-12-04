import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { APP_VERSION } from '../lib/version';
import { SERVER_KINDS, SERVER_NAMES, DEFAULT_PORT } from '../lib/mediaServer';
import type { Settings } from '../lib/storage';
import { colors, fonts } from '../theme';
import { Chip, PAD, Title } from './ui';

const input = { height: 46, paddingHorizontal: 14, backgroundColor: 'rgba(255,255,255,0.16)', color: colors.white, fontFamily: fonts[400], fontSize: 16 } as any;

function Field({ label, value, onCommit, placeholder, secret, hint }: { label: string; value: string; onCommit: (v: string) => void; placeholder?: string; secret?: boolean; hint?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  return (
    <View style={{ gap: 6 }}>
      <T size={14} weight={500} color={colors.textSoft}>{label}</T>
      <TextInput value={v} onChangeText={setV} onBlur={() => v !== value && onCommit(v.trim())} placeholder={placeholder} placeholderTextColor="rgba(255,255,255,0.45)" secureTextEntry={secret} autoCapitalize="none" autoCorrect={false} style={input} />
      {hint ? <T size={12} weight={300} color={colors.textSoft} style={{ lineHeight: 17 }}>{hint}</T> : null}
    </View>
  );
}

function Button({ label, onPress, primary, disabled }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return (
    <Pressable disabled={disabled} onPress={onPress} style={{ height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center', backgroundColor: primary ? colors.white : 'transparent', borderWidth: primary ? 0 : 1, borderColor: colors.outline, opacity: disabled ? 0.5 : 1 }}>
      <T size={16} weight={600} color={primary ? colors.bgB : colors.white}>{label}</T>
    </Pressable>
  );
}

/** The essentials from Sources: which media server, the playlist and the guide. */
export function PhoneSettings() {
  const app = useApp();
  const { settings, update } = app;
  const [secret, setSecret] = useState('');
  const kind = settings.serverKind;
  const plex = kind === 'plex';
  const connected = app.jfStatus.kind === 'ok' && !!app.jf;
  const set = (k: keyof Settings) => (v: string) => update({ [k]: v } as Partial<Settings>);
  const status = app.jfStatus;

  return (
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 40 }}>
      <Title>Settings</Title>
      <View style={{ paddingHorizontal: PAD, gap: 14 }}>
        <T size={20} weight={500}>Media server</T>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {SERVER_KINDS.map((k) => <Chip key={k} label={SERVER_NAMES[k]} active={k === kind} onPress={() => { if (k !== kind) { if (connected) app.disconnectJellyfin(); update({ serverKind: k }); } }} />)}
        </View>
        <Field label="Server address" value={settings.jfUrl} onCommit={set('jfUrl')} placeholder={`https://media.example.com or 192.168.1.10:${DEFAULT_PORT[kind]}`} />
        <Field label={plex ? 'Name (optional)' : 'Username'} value={settings.jfUser} onCommit={set('jfUser')} placeholder={plex ? 'Your name' : 'Your user'} />
        <View style={{ gap: 6 }}>
          <T size={14} weight={500} color={colors.textSoft}>{plex ? 'Plex token (X-Plex-Token)' : 'Password'}</T>
          <TextInput value={secret} onChangeText={setSecret} secureTextEntry placeholder={connected ? 'Signed in. Enter again to re-sign in.' : plex ? 'Token' : 'Password'} placeholderTextColor="rgba(255,255,255,0.45)" autoCapitalize="none" autoCorrect={false} style={input} />
        </View>
        <Button primary disabled={status.kind === 'busy' || (!secret && !plex)} label={status.kind === 'busy' ? 'Signing in…' : connected ? 'Sign in again' : 'Sign in'} onPress={() => { app.connectJellyfin(secret); setSecret(''); }} />
        {connected && <Button label="Sign out" onPress={app.disconnectJellyfin} />}
        <T size={14} weight={300} color={status.kind === 'error' ? colors.errorText : status.kind === 'ok' ? colors.ok : colors.textSoft}>{status.message ?? 'Not connected'}</T>

        <T size={20} weight={500} style={{ marginTop: 18 }}>Live TV</T>
        <Field label="Playlist URL (M3U)" value={settings.m3uUrl} onCommit={set('m3uUrl')} placeholder="https://…/playlist.m3u" />
        <Field label="Guide URL (XMLTV)" value={settings.epgUrl} onCommit={set('epgUrl')} placeholder="https://…/guide.xml" />
        <Button label={app.liveStatus.kind === 'busy' ? 'Loading…' : 'Reload playlist and guide'} disabled={app.liveStatus.kind === 'busy'} onPress={() => app.refreshLive()} />
        <T size={14} weight={300} color={app.liveStatus.kind === 'error' ? colors.errorText : colors.textSoft}>{app.liveStatus.message ?? ''}</T>

        <T size={13} weight={300} color={colors.textSoft} style={{ marginTop: 18, lineHeight: 19 }}>
          In a browser, your media server and playlist must allow this page to reach them (HTTPS, and CORS for the playlist). Xtream logins, Radarr, Sonarr and Seerr are set up on the TV app. Orbit {APP_VERSION}.
        </T>
      </View>
    </ScrollView>
  );
}
