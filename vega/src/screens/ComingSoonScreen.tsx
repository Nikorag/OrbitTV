import React from 'react';
import { ScrollView, View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { Focusable } from '../components/atoms/Focusable/Focusable';
import { Tile } from '../components/molecules/Tile/Tile';
import { FocusStrip } from '../components/molecules/FocusStrip/FocusStrip';
import { gradFor } from '../data';
import { colors } from '../theme';
import { ComingItem, episodeCode, RELEASE_TEXT, releaseLabel } from '../lib/arr';
import { Eyebrow } from '../components/atoms/Eyebrow/Eyebrow';
import { SectionTitle } from '../components/molecules/SectionTitle/SectionTitle';

const KIND = { movie: 'FILM', series: 'TV SHOW', episode: 'EPISODE' } as const;

/** Details of something Radarr/Sonarr knows is on its way: the Jellyfin detail layout with Play greyed out. */
export function ComingSoonScreen({ item }: { item: ComingItem }) {
  const when = releaseLabel(item.date);
  const availability =
    item.kind === 'movie' && item.releaseKind ? `${RELEASE_TEXT[item.releaseKind]} ${when}` : item.kind === 'series' ? `Next episode ${when}` : `Airs ${when}`;
  const sub = item.kind === 'movie' ? undefined : [item.season !== undefined ? episodeCode(item) : '', item.episodeTitle].filter(Boolean).join(' · ');
  const meta = [item.year, item.certification, item.runtime ? `${item.runtime} min` : '', item.network, item.genres?.slice(0, 3).join(', ')].filter(Boolean).join(' · ');
  const art = item.fanart ?? item.poster;

  return (
    <ScrollView style={{ position: 'absolute', left: 320, top: 0, width: 960, height: 720 }} showsVerticalScrollIndicator={false}>
      <View style={{ width: 960, height: 300, overflow: 'hidden' }}>
        <Art uri={art} colors={gradFor(item.title)} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
        <LinearGradient colors={['rgba(11,54,212,0.1)', colors.heroBlue]} locations={[0.3, 1]} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
        <View style={{ position: 'absolute', left: 36, right: 36, bottom: 8, gap: 8 }}>
          <Eyebrow>{`COMING SOON · ${KIND[item.kind]}`}</Eyebrow>
          <T size={46} weight={600} numberOfLines={2}>{item.title}</T>
          {sub ? <T size={18} color={colors.textSoft}>{sub}</T> : null}
          <T size={18} color={colors.textSoft}>{meta}</T>
        </View>
      </View>

      <View style={{ paddingHorizontal: 36, paddingTop: 16, gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 20 }}>
          {/* Focusable so the screen takes focus (and Back works), but there is nothing to play yet. */}
          <Focusable
            hasTVPreferredFocus
            style={{ height: 48, paddingHorizontal: 28, justifyContent: 'center', borderWidth: 1, borderColor: colors.line, opacity: 0.45 }}
            focusedStyle={{ borderColor: 'rgba(255,255,255,0.45)' }}
          >
            <T size={19} weight={500}>Play</T>
          </Focusable>
          <T size={19} weight={500} color="#eef3ff">{availability}</T>
        </View>
        {item.overview ? <T size={19} weight={300} color="#eef3ff" style={{ lineHeight: 27, maxWidth: 860 }} numberOfLines={7}>{item.overview}</T> : null}
      </View>

      {item.kind === 'series' && item.upcoming && item.upcoming.length > 0 && (
        <>
          <SectionTitle>Upcoming episodes</SectionTitle>
          <FocusStrip style={{ marginTop: 10 }}>
            {item.upcoming.map((e) => (
              <Tile key={e.id} dim width={282} height={158} title={`${episodeCode(e)} - ${e.episodeTitle ?? 'TBA'}`} subtitle={releaseLabel(e.date)} colors={gradFor(e.title)} uri={e.fanart ?? e.poster} />
            ))}
          </FocusStrip>
        </>
      )}
      <View style={{ height: 24 }} />
    </ScrollView>
  );
}
