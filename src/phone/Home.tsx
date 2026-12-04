import React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { T } from '../components/atoms/T/T';
import { Art } from '../components/atoms/Art/Art';
import { useApp } from '../state/AppState';
import { gradFor } from '../data';
import { itemTitle, runtimeLabel } from '../lib/jellyfin';
import type { JfItem } from '../lib/jellyfin';
import { colors } from '../theme';
import { Hint, PAD, Thumb } from './ui';

/** Home: a big picture for the title to carry on with (or the newest), then 2-up grids of tiles. */
export function PhoneHome({ onOpen, onSettings }: { onOpen: (id: string) => void; onSettings: () => void }) {
  const { jf, home, homeError } = useApp();
  if (!jf) return (
    <View>
      <Hint>Connect your media server to see your films and shows here.</Hint>
      <Pressable onPress={onSettings} style={{ marginHorizontal: PAD, height: 48, borderRadius: 24, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center' }}>
        <T size={16} weight={600} color={colors.bgB}>Open Settings</T>
      </Pressable>
    </View>
  );
  if (!home) return <Hint>{homeError ?? 'Loading…'}</Hint>;
  const hero: JfItem | undefined = home.resume[0] ?? home.nextUp[0] ?? home.latestMovies[0] ?? home.latestShows[0];
  const sections: [string, JfItem[]][] = [
    ['Continue watching', home.resume.filter((i) => i !== hero)],
    ['Next up', home.nextUp.filter((i) => i !== hero)],
    ['New movies', home.latestMovies.filter((i) => i !== hero)],
    ['New shows', home.latestShows.filter((i) => i !== hero)],
  ];
  return (
    <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
      {hero && (
        <Pressable onPress={() => onOpen(hero.SeriesId ?? hero.Id)}>
          <Art uri={jf.backdrop(hero, 900) ?? jf.landscape(hero, 900)} colors={gradFor(hero.Name)} style={{ width: '100%', aspectRatio: 16 / 9 }}>
            <LinearGradient colors={['transparent', colors.bgB]} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 90 }} />
          </Art>
          <View style={{ paddingHorizontal: PAD, marginTop: -8 }}>
            <T size={28} weight={500} numberOfLines={2}>{hero.SeriesName ?? hero.Name}</T>
            <T size={14} weight={300} color={colors.textSoft}>{[hero.Type === 'Episode' ? itemTitle(hero) : undefined, hero.ProductionYear, runtimeLabel(hero.RunTimeTicks)].filter(Boolean).join(' · ')}</T>
          </View>
        </Pressable>
      )}
      {sections.map(([name, items]) => items.length > 0 && (
        <View key={name} style={{ marginTop: 22 }}>
          <T size={20} weight={500} style={{ paddingHorizontal: PAD, marginBottom: 10 }}>{name}</T>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: PAD, gap: 12 }}>
            {items.slice(0, 6).map((it) => (
              <Thumb key={it.Id} style={{ width: '47.8%' }} title={it.SeriesName ?? it.Name} subtitle={it.Type === 'Episode' ? itemTitle(it) : it.ProductionYear ? String(it.ProductionYear) : undefined} uri={jf.landscape(it, 480)} onPress={() => onOpen(it.SeriesId ?? it.Id)} />
            ))}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
