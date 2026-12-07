import React from 'react';
import { Image, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Glass } from '../../atoms/Glass/Glass';
import { Badge } from '../../atoms/Badge/Badge';
import { fmtTime } from '../../../data';
import { useProgrammeArt } from '../../../lib/artwork';
import type { LiveChannel } from '../../../lib/m3u';
import type { EpgProgramme } from '../../../lib/xmltv';
import { colors } from '../../../theme';

function Thumb({ ch, prog, w, h }: { ch: LiveChannel; prog?: EpgProgramme; w: number; h: number }) {
  const art = useProgrammeArt(prog, ch);
  return (
    <View style={{ width: w, height: h, overflow: 'hidden', backgroundColor: '#111' }}>
      <Image source={art.placeholder} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} resizeMode="cover" />
      {art.uri ? <Image source={{ uri: art.uri }} style={{ position: 'absolute', left: 0, top: 0, width: w, height: h }} resizeMode="cover" /> : null}
    </View>
  );
}

/** Sky-style banner over live TV: the channel, what is on, and what is next. */
export function ChannelBanner({ ch, t, now, programmes }: { ch: LiveChannel; t: number; now: number; tuned: boolean; prev: LiveChannel; next: LiveChannel; programmes: EpgProgramme[] }) {
  const prog = programmes.find((p) => p.start <= t && t < p.stop);
  const idx = prog ? programmes.indexOf(prog) : -1;
  const following = (idx >= 0 ? programmes.slice(idx + 1) : programmes.filter((p) => p.start > t)).slice(0, 2);
  const isNow = !!prog && prog.start <= now && now < prog.stop;
  const pct = prog && isNow ? Math.min(1, (now - prog.start) / (prog.stop - prog.start)) : 0;
  const day = new Date(now).toLocaleDateString(undefined, { weekday: 'long' });
  const hd = /\bHD\b/i.test(ch.name);
  return (
    <Glass style={{ position: 'absolute', left: 0, right: 0, bottom: 24, height: 236 }}>
      {/* left: channel selector */}
      <T size={24} color="#f0f0f0" style={{ position: 'absolute', left: 262, top: 70, width: 40, textAlign: 'center' }}>⌃</T>
      <View style={{ position: 'absolute', left: 50, width: 270, top: 104, flexDirection: 'row', justifyContent: 'flex-end', alignItems: 'center', gap: 16 }}>
        <T size={23} weight={600} numberOfLines={1} style={{ flexShrink: 1 }}>{ch.name}</T>
        <T size={26} weight={400}>{String(ch.num)}</T>
      </View>
      <T size={24} color="#f0f0f0" style={{ position: 'absolute', left: 262, top: 142, width: 40, textAlign: 'center' }}>⌄</T>
      <T size={19} weight={300} color="#e0e0e0" style={{ position: 'absolute', left: 60, top: 188 }}>{day}, {fmtTime(now)}</T>

      {/* selected programme */}
      <View style={{ position: 'absolute', left: 350, top: 16, width: 650, height: 204, flexDirection: 'row', padding: 12, gap: 20, backgroundColor: 'rgba(255,255,255,0.05)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)' }}>
        <View style={{ width: 230 }}>
          <Thumb ch={ch} prog={prog} w={230} h={129} />
          <View style={{ height: 3, backgroundColor: colors.line }}>
            <View style={{ height: 3, width: `${pct * 100}%`, backgroundColor: '#5fc3e8' }} />
          </View>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
            <T size={21} weight={600}>{prog ? fmtTime(prog.start) : ''}</T>
            {hd && <Badge height={20}>HD</Badge>}
          </View>
        </View>
        <View style={{ flex: 1, gap: 10, paddingTop: 2 }}>
          <T size={24} weight={600} numberOfLines={1}>{prog?.title ?? ch.name}</T>
          <T size={19} weight={400} color="#f2f2f2" numberOfLines={4} style={{ lineHeight: 28 }}>{prog?.desc ?? (prog ? `${fmtTime(prog.start)} – ${fmtTime(prog.stop)}` : 'No guide information')}</T>
        </View>
      </View>

      {/* up next */}
      {following.map((p, i) => (
        <View key={p.start} style={{ position: 'absolute', left: 1040 + i * 230, top: 18, width: 200 }}>
          <T size={18} weight={400} numberOfLines={1} color="#ececec">{p.title}</T>
          <View style={{ marginTop: 10 }}><Thumb ch={ch} prog={p} w={200} h={112} /></View>
          <T size={20} weight={600} style={{ marginTop: 12 }}>{fmtTime(p.start)}</T>
        </View>
      ))}
    </Glass>
  );
}

