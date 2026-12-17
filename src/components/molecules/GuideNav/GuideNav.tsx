import React, { useMemo } from 'react';
import { ScrollView } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { useApp } from '../../../state/AppState';
import { colors } from '../../../theme';

/** The filter that shows only favourite channels. Not a playlist group, so it can't clash with one called "Favourites". */
export const FAVOURITES_FILTER = '\u2605favourites';
const LABELS: Record<string, string> = { All: 'All channels', [FAVOURITES_FILTER]: 'Favourites' };
export const guideFilterLabel = (g: string) => LABELS[g] ?? g;

/**
 * What the TV guide can be narrowed to, in menu order: all channels, favourites (once there are some), then each
 * playlist group. With a single entry there is nothing to choose, and the guide opens straight on the grid.
 */
export function guideFilters(groups: readonly string[], grouped: boolean, hasFavourites: boolean): string[] {
  return ['All', ...(hasFavourites ? [FAVOURITES_FILTER] : []), ...(grouped ? groups : [])];
}

export function useGuideGroups(): string[] {
  const { store, settings, favourites } = useApp();
  return useMemo(
    () => guideFilters(store.groups(), settings.groupBy === 'Playlist group', favourites.length > 0),
    [store, settings.groupBy, favourites.length],
  );
}

/** Second-level menu shown in the sidebar while in the TV guide: the channel filters, with a way back. */
export function GuideNav({ group, onGroup, onFocusIn, preferNav, hidden }: { group: string; onGroup: (g: string) => void; onFocusIn: (focused: boolean) => void; preferNav: boolean; hidden?: boolean }) {
  const groups = useGuideGroups();
  if (hidden) return null;
  const active = groups.includes(group) ? group : 'All';
  return (
    <>
      <T size={30} weight={500} style={{ position: 'absolute', left: 40, top: 280 }}>TV guide</T>
      <T size={15} color={colors.textSoft} style={{ position: 'absolute', left: 40, top: 322 }}>Show channels from</T>
      <ScrollView style={{ position: 'absolute', left: 22, top: 352, width: 276, height: 340 }} showsVerticalScrollIndicator={false}>
        {groups.map((g) => (
          <Focusable
            key={g}
            hasTVPreferredFocus={preferNav && g === active}
            onFocusChange={onFocusIn}
            onPress={() => onGroup(g)}
            style={{ height: 38, paddingHorizontal: 18, justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' }}
            focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
          >
            <T size={g === active ? 21 : 19} weight={g === active ? 600 : 400} color={g === active ? colors.white : colors.textSoft} numberOfLines={1}>
              {guideFilterLabel(g)}
            </T>
          </Focusable>
        ))}
      </ScrollView>
    </>
  );
}
