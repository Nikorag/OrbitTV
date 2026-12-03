import React from 'react';
import { Image, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Glass } from '../../atoms/Glass/Glass';
import { Eyebrow } from '../../atoms/Eyebrow/Eyebrow';
import { NEXT_COUNTDOWN_S } from '../../../lib/nextEpisode';
import { colors } from '../../../theme';

/** Up next / Watch from start card over the video, in the same glass look as the live TV channel overlay. */
export function NextBanner({ imageUri, title, code, overview, secs, running, heading = 'Up next', status, okLabel = 'Play now', backLabel = 'Cancel', total = NEXT_COUNTDOWN_S }: { imageUri?: string; title: string; code: string; overview?: string; secs: number; running: boolean; heading?: string; status?: string; okLabel?: string; backLabel?: string; total?: number }) {
  const pct = running ? Math.min(1, Math.max(0, 1 - secs / total)) : 0;
  const action = (key: string, label: string, top: number, primary?: boolean) => (
    <View style={{ position: 'absolute', left: 1040, top, width: 200, height: 70, justifyContent: 'center', paddingHorizontal: 18, backgroundColor: primary ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: primary ? colors.white : 'rgba(255,255,255,0.35)' }}>
      <Eyebrow size={13} color="#8ad4ff">{key}</Eyebrow>
      <T size={21} weight={600}>{label}</T>
    </View>
  );
  return (
    <Glass style={{ position: 'absolute', left: 0, right: 0, bottom: 24, height: 236 }}>
      {/* left: what this is, and the countdown */}
      <View style={{ position: 'absolute', left: 50, width: 270, top: 84, alignItems: 'flex-end', gap: 6 }}>
        <T size={26} weight={600}>{heading}</T>
        <T size={19} weight={300} color="#e0e0e0">{status ?? (running ? `Playing in ${secs}s` : 'Paused')}</T>
      </View>

      {/* the next episode */}
      <View style={{ position: 'absolute', left: 350, top: 16, width: 650, height: 204, flexDirection: 'row', padding: 12, gap: 20, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}>
        <View style={{ width: 230 }}>
          <View style={{ width: 230, height: 129, overflow: 'hidden', backgroundColor: '#111' }}>
            {imageUri ? <Image source={{ uri: imageUri }} style={{ width: 230, height: 129 }} resizeMode="cover" /> : null}
          </View>
          <View style={{ height: 3, backgroundColor: colors.line }}>
            <View style={{ height: 3, width: `${pct * 100}%`, backgroundColor: '#5fc3e8' }} />
          </View>
          <T size={21} weight={600} style={{ marginTop: 12 }}>{code}</T>
        </View>
        <View style={{ flex: 1, gap: 10, paddingTop: 2 }}>
          <T size={24} weight={600} numberOfLines={1}>{title}</T>
          <T size={19} weight={400} color="#f2f2f2" numberOfLines={4} style={{ lineHeight: 28 }}>{overview ?? ''}</T>
        </View>
      </View>

      {/* actions */}
      {action('OK', okLabel, 30, true)}
      {action('BACK', backLabel, 116)}
    </Glass>
  );
}

