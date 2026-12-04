import React, { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import type { JfItem, JfTimer } from '../lib/jellyfin';
import { runtimeLabel } from '../lib/jellyfin';
import { colors } from '../theme';
import { Hint, PAD, Title } from './ui';

const when = (iso?: string) => (iso ? new Date(iso).toLocaleString([], { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '');

/** Recorded programmes (tap to play) and what is scheduled (tap Cancel to remove). */
export function PhoneRecordings({ onPlay }: { onPlay: (item: JfItem, resumeTicks: number) => void }) {
  const { jf } = useApp();
  const [recs, setRecs] = useState<JfItem[] | null>(null);
  const [timers, setTimers] = useState<JfTimer[]>([]);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(() => {
    if (!jf) return;
    Promise.all([jf.recordings(), jf.timers()]).then(([r, t]) => { setRecs(r); setTimers(t); setError(null); }, (e) => setError(e instanceof Error ? e.message : String(e)));
  }, [jf]);
  useEffect(load, [load]);

  if (!jf) return <><Title>Recordings</Title><Hint>Connect Jellyfin or Emby in Settings to see your recordings.</Hint></>;
  if (jf.kind === 'plex') return <><Title>Recordings</Title><Hint>Recording isn't available with Plex.</Hint></>;
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      <Title>Recordings</Title>
      {error ? <Hint>{error}</Hint> : !recs ? <Hint>Loading…</Hint> : (
        <>
          {timers.length > 0 && <T size={18} weight={500} style={{ paddingHorizontal: PAD, marginBottom: 6 }}>Scheduled</T>}
          {timers.map((t) => (
            <View key={t.Id} style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: PAD, paddingVertical: 10, gap: 12, borderTopWidth: 1, borderTopColor: colors.line }}>
              <View style={{ flex: 1 }}>
                <T size={15} weight={500} numberOfLines={1}>{t.Name}</T>
                <T size={13} weight={300} color={colors.textSoft}>{[t.ChannelName, when(t.StartDate)].filter(Boolean).join(' · ')}</T>
              </View>
              <Pressable onPress={() => jf.cancelTimer(t.Id).then(load, load)} style={{ paddingHorizontal: 12, height: 34, borderWidth: 1, borderColor: colors.outline, justifyContent: 'center' }}>
                <T size={14} weight={500}>Cancel</T>
              </Pressable>
            </View>
          ))}
          <T size={18} weight={500} style={{ paddingHorizontal: PAD, marginTop: 18, marginBottom: 6 }}>Recorded</T>
          {recs.length === 0 && <Hint>Nothing recorded yet.</Hint>}
          {recs.map((r) => (
            <Pressable key={r.Id} onPress={() => onPlay(r, r.UserData?.PlaybackPositionTicks ?? 0)} style={{ flexDirection: 'row', gap: 12, paddingHorizontal: PAD, paddingVertical: 8, borderTopWidth: 1, borderTopColor: colors.line }}>
              <Art uri={jf.landscape(r, 320)} colors={gradFor(r.Name)} style={{ width: 120, aspectRatio: 16 / 9 }} />
              <View style={{ flex: 1, gap: 2 }}>
                <T size={15} weight={500} numberOfLines={2}>{r.Name}</T>
                <T size={13} weight={300} color={colors.textSoft} numberOfLines={2}>{[r.EpisodeTitle, r.ChannelName, runtimeLabel(r.RunTimeTicks), r.Status === 'InProgress' ? 'Recording now' : undefined].filter(Boolean).join(' · ')}</T>
              </View>
            </Pressable>
          ))}
        </>
      )}
    </ScrollView>
  );
}
