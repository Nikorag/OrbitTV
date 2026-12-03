import React from 'react';
import { View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Glass } from '../../atoms/Glass/Glass';
import { fmtTime } from '../../../data';
import { colors } from '../../../theme';

export function clockStr(sec: number) {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return `${h ? h + ':' : ''}${h ? String(m).padStart(2, '0') : m}:${String(s).padStart(2, '0')}`;
}

const BAR_L = 190;
const BAR_W = 900;

function PlayGlyph({ playing, seekDir }: { playing: boolean; seekDir: 'back' | 'fwd' | null }) {
  if (seekDir) return <T size={15} weight={600} color="#fff">{seekDir === 'back' ? '◀◀' : '▶▶'}</T>;
  if (!playing) return <T size={17} weight={600} color="#fff" style={{ marginLeft: 3 }}>▶</T>;
  return (
    <View style={{ flexDirection: 'row', gap: 4 }}>
      <View style={{ width: 5, height: 16, backgroundColor: colors.white }} />
      <View style={{ width: 5, height: 16, backgroundColor: colors.white }} />
    </View>
  );
}

/** Sky-style play / pause / seek controls for Jellyfin video. */
export function VodControls({ title, cur, dur, playing, seekDir, now, hint }: { title: string; cur: number; dur: number; playing: boolean; seekDir: 'back' | 'fwd' | null; now: number; hint?: string }) {
  const pct = dur > 0 ? Math.min(1, Math.max(0, cur / dur)) : 0;
  const x = BAR_L + pct * BAR_W;
  const day = new Date(now).toLocaleDateString(undefined, { weekday: 'long' });
  return (
    <Glass style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 270 }}>
      <T size={28} weight={500} numberOfLines={1} style={{ position: 'absolute', left: BAR_L, width: BAR_W, top: 50, textAlign: 'center' }}>{title}</T>
      <T size={22} weight={500} style={{ position: 'absolute', left: 60, top: 130, width: 120 }}>{clockStr(0)}</T>
      <View style={{ position: 'absolute', left: BAR_L, top: 142, width: BAR_W, height: 4, backgroundColor: 'rgba(255,255,255,0.35)' }}>
        <View style={{ width: pct * BAR_W, height: 4, backgroundColor: 'rgba(255,255,255,0.9)' }} />
      </View>
      <T size={22} weight={500} style={{ position: 'absolute', left: BAR_L + BAR_W + 24, top: 130 }}>{clockStr(dur)}</T>
      <View style={{ position: 'absolute', left: x - 24, top: 120, width: 48, height: 48, borderRadius: 24, borderWidth: 3, borderColor: '#2b86d9', backgroundColor: '#17508f', alignItems: 'center', justifyContent: 'center' }}>
        <PlayGlyph playing={playing} seekDir={seekDir} />
      </View>
      <T size={21} weight={500} color="#8ad4ff" style={{ position: 'absolute', left: x - 50, width: 100, textAlign: 'center', top: 180 }}>{clockStr(cur)}</T>
      <T size={21} weight={300} color="#e3ecff" style={{ position: 'absolute', left: 60, top: 210 }}>{day}, {fmtTime(now)}</T>
      {hint ? <T size={19} weight={300} color="#8ad4ff" style={{ position: 'absolute', right: 60, top: 212 }}>{hint}</T> : null}
    </Glass>
  );
}
