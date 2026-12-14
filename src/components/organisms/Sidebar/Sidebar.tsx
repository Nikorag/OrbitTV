import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { colors } from '../../../theme';
import { T } from '../../atoms/T/T';
import { Art } from '../../atoms/Art/Art';
import { Focusable } from '../../atoms/Focusable/Focusable';
import { Glow } from '../../atoms/Glow/Glow';
import { LivePreview } from '../LivePreview/LivePreview';
import { VodVideoSlot } from '../VodVideoSlot/VodVideoSlot';
import { OrbitMark } from '../../atoms/OrbitMark/OrbitMark';
import { useApp } from '../../../state/AppState';
import { launcherAvailable } from '../../../lib/launcher';
import { useProgrammeArt } from '../../../lib/artwork';
import type { MenuKey, Preview } from '../../../data';

export const MENU: { key: MenuKey; label: string }[] = [
  { key: 'home', label: 'Home' },
  { key: 'guide', label: 'TV guide' },
  { key: 'recordings', label: 'Recordings' },
  { key: 'favourites', label: 'Favourites' },
  { key: 'movies', label: 'Movies' },
  { key: 'shows', label: 'TV shows' },
  { key: 'search', label: 'Search' },
  { key: 'apps', label: 'Apps' },
  { key: 'sources', label: 'Settings' },
  { key: 'quit', label: 'Quit' },
];

function clock(d: Date) {
  const h = d.getHours();
  return `${h % 12 || 12}.${d.getMinutes().toString().padStart(2, '0')}${h >= 12 ? 'pm' : 'am'}`;
}

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 15000);
    return () => clearInterval(id);
  }, []);
  return clock(now);
}

/** Its own component so the 15-second tick redraws only the clock, not the menu and preview window. */
function Clock() {
  return <T size={22} style={{ marginLeft: 14 }}>{useClock()}</T>;
}

type Props = {
  active: MenuKey;
  onSelect: (k: MenuKey) => void;
  preview: Preview;
  showClock?: boolean;
  /** Whether the menu (rather than the screen content) should hold preferred focus. */
  preferMenu?: boolean;
  /** Replace the menu with custom content (used by Settings). */
  children?: React.ReactNode;
};

export function Sidebar({ active, onSelect, preview, showClock = true, preferMenu = true, children }: Props) {
  // The Apps entry only exists where the app can list and launch other apps (the Android TV build).
  const items = MENU.filter((m) => m.key !== 'apps' || launcherAvailable);
  return (
    <View style={{ position: 'absolute', left: 0, top: 0, width: 320, height: 720 }}>
      <LinearGradient colors={[colors.sideA, colors.sideB]} style={{ position: 'absolute', left: 0, top: 0, right: 0, bottom: 0 }} />
      <View style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: 2, backgroundColor: 'rgba(255,255,255,0.14)' }} />

      <View style={{ position: 'absolute', left: 30, top: 24, height: 44, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <OrbitMark height={30} />
        <T size={30} weight={600} style={{ letterSpacing: -0.5 }}>Orbit</T>
        {showClock && <Clock />}
      </View>

      <PreviewWindow preview={preview} />

      {children ?? (
        <View style={{ position: 'absolute', left: 22, top: 292, width: 276, gap: 2 }}>
          {items.map((m) => (
            <MenuItem key={m.key} label={m.label} height={items.length > 9 ? 37 : 40} selected={m.key === active} onPress={() => onSelect(m.key)} preferred={preferMenu && m.key === active} />
          ))}
        </View>
      )}
    </View>
  );
}

/** The preview window: live picture when streaming, otherwise what's on (show art or category placeholder). */
function PreviewWindow({ preview }: { preview: Preview }) {
  return preview.channel ? <ChannelPreview preview={preview} /> : <PreviewArt preview={preview} />;
}

function ChannelPreview({ preview }: { preview: Preview }) {
  const { programmesFor } = useApp();
  const ch = preview.channel!;
  const now = Date.now();
  const art = useProgrammeArt(programmesFor(ch).find((p) => p.start <= now && now < p.stop), ch);
  return <PreviewArt preview={preview} uri={art.uri} placeholder={art.placeholder} />;
}

function PreviewArt({ preview, uri, placeholder }: { preview: Preview; uri?: string; placeholder?: number }) {
  return (
    <Art uri={placeholder ? uri : preview.image} placeholder={placeholder} colors={preview.colors} style={{ position: 'absolute', left: 22, top: 107, width: 276, height: 168 }}>
      {preview.liveUrl ? <LivePreview key={preview.liveUrl} url={preview.liveUrl} alternates={preview.liveAlternates} /> : null}
      {preview.vodParked ? <VodVideoSlot /> : null}
      <View style={{ position: 'absolute', left: 8, bottom: 8, right: 8, flexDirection: 'row' }}>
        <View style={{ backgroundColor: colors.shade, paddingHorizontal: 8, paddingVertical: 3, flexShrink: 1 }}>
          <T size={13} weight={500} numberOfLines={1}>{preview.label}</T>
        </View>
      </View>
    </Art>
  );
}

function MenuItem({ label, selected, onPress, preferred, height = 40 }: { label: string; selected: boolean; onPress: () => void; preferred: boolean; height?: number }) {
  return (
    <Focusable
      onPress={onPress}
      hasTVPreferredFocus={preferred}
      style={{ height, paddingHorizontal: 20, justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' }}
      focusedStyle={{ backgroundColor: colors.focusBg, borderColor: colors.focusBorder }}
    >
      {(focused) => (
        <>
          <T size={19} weight={focused || selected ? 600 : 400} color={focused || selected ? colors.white : colors.textSoft}>{label}</T>
          {focused && <Glow />}
        </>
      )}
    </Focusable>
  );
}
