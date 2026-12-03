import React, { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { T } from '../../atoms/T/T';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { useApp } from '../../../state/AppState';
import { colors } from '../../../theme';

/** Channel groups for the guide filter (All first). Empty list when channels aren't grouped. */
export function useGuideGroups(): string[] {
  const { channels, settings } = useApp();
  return useMemo(
    () => (settings.groupBy === 'Playlist group' ? ['All', ...Array.from(new Set(channels.map((c) => c.group)))] : ['All']),
    [channels, settings.groupBy],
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
              {g}
            </T>
          </Focusable>
        ))}
      </ScrollView>
    </>
  );
}
