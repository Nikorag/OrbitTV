import React from 'react';
import { View } from 'react-native';
import { LinearGradient } from '@amazon-devices/expo-linear-gradient';
import { Art } from '../../atoms/Art/Art';
import { T } from '../../atoms/T/T';
import { gradFor } from '../../../data';
import { colors } from '../../../theme';
import { useTitleArt } from '../../../lib/artwork';
import { Eyebrow } from '../../atoms/Eyebrow/Eyebrow';

export const HERO_H = 252;
export const RED = colors.live;

/** What the banner shows: details of whatever tile has the cursor. */
export type HeroInfo = {
  label: string;
  title: string;
  sub?: string;
  meta?: string;
  overview?: string;
  lines?: string[];
  recording?: boolean;
  progress?: number;
  jfUri?: string;
  lookup?: string;
  hint?: string;
};

function HeroArt({ info }: { info: HeroInfo }) {
  const art = useTitleArt(info.jfUri ? undefined : info.lookup ?? info.title, info.hint, true);
  return <Art uri={info.jfUri ?? art.uri} placeholder={info.jfUri ? undefined : art.placeholder} colors={gradFor(info.title)} style={{ position: 'absolute', right: 0, top: 0, width: 560, height: HERO_H }} />;
}

/** Banner across the top: artwork fading in from the right, details of the selected recording on the left. */
export function HeroBanner({ info }: { info: HeroInfo | null }) {
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: 912, height: HERO_H, overflow: 'hidden' }}>
      {info && <HeroArt info={info} />}
      <LinearGradient colors={[colors.heroBlue, colors.heroBlue, 'rgba(11,54,212,0)']} locations={[0, 0.42, 1]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={{ position: 'absolute', left: 0, top: 0, width: 912, height: HERO_H }} />
      <LinearGradient colors={['rgba(11,54,212,0)', 'rgba(11,54,212,0.9)']} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 50 }} />
      {info && (
        <View style={{ position: 'absolute', left: 24, top: 28, width: 470, gap: 5 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <Eyebrow>{info.label}</Eyebrow>
            {info.recording && <View style={{ backgroundColor: RED, paddingHorizontal: 8, paddingVertical: 1 }}><T size={13} weight={600}>RECORDING NOW</T></View>}
          </View>
          <T size={36} weight={600} numberOfLines={1}>{info.title}</T>
          {info.sub ? <T size={19} weight={500} color="#eef3ff" numberOfLines={1}>{info.sub}</T> : null}
          {info.meta ? <T size={16} weight={300} color={colors.textSoft} numberOfLines={1}>{info.meta}</T> : null}
          {info.overview ? <T size={17} weight={300} color="#eef3ff" numberOfLines={3} style={{ lineHeight: 24, marginTop: 4 }}>{info.overview}</T> : null}
          {info.lines?.map((l, i) => <T key={i} size={17} weight={300} color="#eef3ff" numberOfLines={1}>{l}</T>)}
          {info.progress != null && (
            <View style={{ width: 300, height: 4, marginTop: 6, backgroundColor: 'rgba(255,255,255,0.3)' }}>
              <View style={{ width: `${Math.round(info.progress * 100)}%`, height: 4, backgroundColor: colors.accent }} />
            </View>
          )}
        </View>
      )}
    </View>
  );
}

