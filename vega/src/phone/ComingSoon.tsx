import React from 'react';
import { ScrollView, View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { gradFor } from '../data';
import { colors } from '../theme';
import { ComingItem, episodeCode, RELEASE_TEXT, releaseLabel } from '../lib/arr';
import { Back, PAD, safeTop, Thumb } from './ui';

const KIND = { movie: 'FILM', series: 'TV SHOW', episode: 'EPISODE' } as const;

/** Something Radarr/Sonarr knows is on its way: when it arrives, what it is about, and the upcoming episodes. */
export function PhoneComingSoon({ item, onBack }: { item: ComingItem; onBack: () => void }) {
  const when = releaseLabel(item.date);
  const availability = item.kind === 'movie' && item.releaseKind ? `${RELEASE_TEXT[item.releaseKind]} ${when}` : item.kind === 'series' ? `Next episode ${when}` : `Airs ${when}`;
  const sub = item.kind === 'movie' ? undefined : [item.season !== undefined ? episodeCode(item) : '', item.episodeTitle].filter(Boolean).join(' · ');
  const meta = [item.year, item.certification, item.runtime ? `${item.runtime} min` : '', item.network, item.genres?.slice(0, 3).join(', ')].filter(Boolean).join(' · ');
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 32 }}>
      <Art uri={item.fanart ?? item.poster} colors={gradFor(item.title)} style={{ width: '100%', aspectRatio: 16 / 9 }}>
        <LinearGradient colors={['rgba(0,0,0,0.45)', 'transparent']} style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 100 }} />
        <LinearGradient colors={['transparent', colors.bgB]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 }} />
        <View style={{ position: 'absolute', left: 4, top: safeTop }}><Back onPress={onBack} /></View>
      </Art>
      <View style={{ paddingHorizontal: PAD, gap: 8 }}>
        <T size={12} weight={500} color={colors.accent}>{`COMING SOON · ${KIND[item.kind]}`}</T>
        <T size={28} weight={500} numberOfLines={3}>{item.title}</T>
        {sub ? <T size={14} weight={300} color={colors.textSoft}>{sub}</T> : null}
        {meta ? <T size={14} weight={300} color={colors.textSoft}>{meta}</T> : null}
        <T size={16} weight={500}>{availability}</T>
        {item.overview ? <T size={15} weight={300} style={{ lineHeight: 22 }}>{item.overview}</T> : null}
        {item.kind === 'series' && item.upcoming && item.upcoming.length > 0 && (
          <View style={{ marginTop: 14, gap: 12 }}>
            <T size={20} weight={500}>Upcoming episodes</T>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              {item.upcoming.map((e) => <Thumb key={e.id} style={{ width: '47.8%' }} title={`${episodeCode(e)} - ${e.episodeTitle ?? 'TBA'}`} subtitle={releaseLabel(e.date)} uri={e.fanart ?? e.poster} onPress={() => {}} />)}
            </View>
          </View>
        )}
      </View>
    </ScrollView>
  );
}
