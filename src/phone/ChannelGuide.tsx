import React, { useEffect, useMemo, useState } from 'react';
import { Image, Pressable, ScrollView, View } from 'react-native';
import { T } from '../components/atoms/T/T';
import { useApp } from '../state/AppState';
import { fmtTime } from '../data';
import { recordingState } from '../lib/recording';
import { dayLabel } from '../lib/recordingsView';
import type { JfTimer } from '../lib/jellyfin';
import type { LiveChannel } from '../lib/m3u';
import { colors } from '../theme';
import { Back, PAD, safeTop } from './ui';
import type { Airing } from './WatchNow';
import { canRecord } from '../lib/mediaServer';

/** One channel's programmes over the next couple of days: the phone's version of a guide row. Tap a programme to watch or record it. */
export function ChannelGuide({ channel, onBack, onOpen }: { channel: LiveChannel; onBack: () => void; onOpen: (a: Airing) => void }) {
  const { jf, programmesFor } = useApp();
  const [timers, setTimers] = useState<JfTimer[]>([]);
  useEffect(() => { if (jf && canRecord(jf.kind)) jf.timers().then(setTimers, () => {}); }, [jf]);
  const now = Date.now();
  const days = useMemo(() => {
    const out: { label: string; rows: ReturnType<typeof programmesFor> }[] = [];
    for (const p of programmesFor(channel).filter((x) => x.stop > now && x.start < now + 48 * 3600_000)) {
      const label = dayLabel(new Date(p.start).toISOString());
      const last = out[out.length - 1];
      if (last && last.label === label) last.rows.push(p); else out.push({ label, rows: [p] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [channel, programmesFor]);

  return (
    <View style={{ flex: 1 }}>
      <View style={{ paddingTop: safeTop, flexDirection: 'row', alignItems: 'center', paddingRight: PAD, gap: 10 }}>
        <Back onPress={onBack} />
        {channel.logo ? <Image source={{ uri: channel.logo }} style={{ width: 44, height: 30 }} resizeMode="contain" /> : null}
        <T size={20} weight={500} numberOfLines={1} style={{ flex: 1 }}>{channel.name}</T>
        <T size={14} weight={300} color={colors.textSoft}>{channel.num}</T>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
        {days.length === 0 && <T size={16} weight={300} color={colors.textSoft} style={{ padding: PAD }}>No guide data for this channel.</T>}
        {days.map((d) => (
          <View key={d.label}>
            <T size={18} weight={600} color={colors.accent} style={{ marginTop: 14, marginBottom: 4, paddingHorizontal: PAD }}>{d.label}</T>
            {d.rows.map((p) => {
              const rec = timers.length ? recordingState(timers, channel, p) : 0;
              const on = p.start <= now && now < p.stop;
              return (
                <Pressable key={p.start} onPress={() => onOpen({ channel, prog: p })} style={{ minHeight: 60, paddingHorizontal: PAD, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: 1, borderTopColor: colors.line, backgroundColor: on ? 'rgba(255,255,255,0.1)' : 'transparent' }}>
                  <T size={15} weight={600} style={{ width: 70 }}>{fmtTime(p.start)}</T>
                  <View style={{ flex: 1 }}>
                    <T size={15} weight={on ? 600 : 500} numberOfLines={1}>{p.title}</T>
                    {p.desc ? <T size={12} weight={300} color={colors.textSoft} numberOfLines={1}>{p.desc}</T> : null}
                  </View>
                  {on ? <View style={{ backgroundColor: colors.live, paddingHorizontal: 6, height: 18, justifyContent: 'center' }}><T size={10} weight={600}>NOW</T></View> : null}
                  {rec ? (
                    <View style={{ flexDirection: 'row' }}>
                      {rec === 2 && <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.live, borderWidth: 1.5, borderColor: colors.white, marginRight: -6 }} />}
                      <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: colors.live, borderWidth: 1.5, borderColor: colors.white }} />
                    </View>
                  ) : null}
                </Pressable>
              );
            })}
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
