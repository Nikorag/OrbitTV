import React, { useEffect } from 'react';
import { BackHandler, ScrollView, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { audioStreams, defaultAudio, JfStream, resolveChoice, streamLabel, subtitleStreams, TrackChoice } from '../../../lib/tracks';
import { colors } from '../../../theme';

function Row({ label, on, preferred, onPress }: { label: string; on: boolean; preferred?: boolean; onPress: () => void }) {
  return (
    <Focusable
      onPress={onPress}
      hasTVPreferredFocus={preferred}
      style={{ minHeight: 48, paddingHorizontal: 18, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1, borderColor: on ? 'rgba(255,255,255,0.7)' : 'rgba(255,255,255,0.2)' }}
      focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
    >
      <T size={20} weight={600} color={colors.accent} style={{ width: 22 }}>{on ? '✓' : ''}</T>
      <T size={20} weight={on ? 600 : 400} numberOfLines={1} style={{ flex: 1 }}>{label}</T>
    </Focusable>
  );
}

/**
 * Audio and subtitle picker for a Jellyfin video. Picking a row calls `onChoose` with just that part of
 * the choice and closes the menu; Back closes it without changing anything.
 */
export function TrackMenu({ streams, choice, onChoose, onClose }: { streams: JfStream[]; choice: TrackChoice; onChoose: (c: TrackChoice) => void; onClose: () => void }) {
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { onClose(); return true; });
    return () => sub.remove();
  }, [onClose]);

  const audio = audioStreams(streams);
  const subs = subtitleStreams(streams);
  const cur = resolveChoice(streams, choice);
  const pick = (c: TrackChoice) => () => { onChoose(c); onClose(); };
  const colStyle = { width: 520, gap: 8 } as const;

  return (
    <View {...({ dataSet: { modal: '1' } } as any)} style={{ position: 'absolute', left: 0, top: 0, width: 1280, height: 720, backgroundColor: 'rgba(3,12,60,0.94)', zIndex: 100, elevation: 100, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ flexDirection: 'row', gap: 40 }}>
        <View style={colStyle}>
          <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>AUDIO</T>
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 8 }}>
            {audio.length === 0 && <T size={18} weight={300} color={colors.textSoft}>No audio tracks</T>}
            {audio.map((s) => (
              <Row key={s.Index} label={streamLabel(s)} on={cur.audio === s.Index} preferred={cur.audio === s.Index || (cur.audio === undefined && s.Index === defaultAudio(streams))} onPress={pick({ audio: s.Index })} />
            ))}
          </ScrollView>
        </View>
        <View style={colStyle}>
          <T size={14} weight={600} color={colors.accent} style={{ letterSpacing: 2 }}>SUBTITLES</T>
          <ScrollView style={{ maxHeight: 460 }} contentContainerStyle={{ gap: 8 }}>
            <Row label="Off" on={cur.subtitle === null} preferred={audio.length === 0 && cur.subtitle === null} onPress={pick({ subtitle: null })} />
            {subs.map((s) => (
              <Row key={s.Index} label={streamLabel(s)} on={cur.subtitle === s.Index} preferred={audio.length === 0 && cur.subtitle === s.Index} onPress={pick({ subtitle: s.Index })} />
            ))}
          </ScrollView>
          {subs.length > 0 && <T size={15} weight={300} color={colors.textSoft}>Subtitles are added to the picture by the server, so Orbit streams from Jellyfin while they are on.</T>}
        </View>
      </View>
    </View>
  );
}
