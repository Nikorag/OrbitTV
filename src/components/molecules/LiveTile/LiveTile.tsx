import React from 'react';
import { Tile } from '../Tile/Tile';
import { useApp } from '../../../state/AppState';
import { useProgrammeArt } from '../../../lib/artwork';
import { gradFor } from '../../../data';
import type { LiveChannel } from '../../../lib/m3u';
import type { EpgProgramme } from '../../../lib/xmltv';
import { colors as palette } from '../../../theme';

/** Tile for a live channel showing what's on: show artwork (online lookup) or a category placeholder, not the channel logo. */
export function LiveTile({ c, prog, width, height, title, subtitle, onPress, onFocusChange }: { c: LiveChannel; prog?: EpgProgramme; width: number; height: number; title?: string; subtitle?: string; onPress: () => void; onFocusChange?: (focused: boolean) => void }) {
  const { programmesFor } = useApp();
  const now = Date.now();
  const p = prog ?? programmesFor(c).find((x) => x.start <= now && now < x.stop);
  const art = useProgrammeArt(p, c);
  return (
    <Tile width={width} height={height} title={title ?? p?.title ?? c.name} subtitle={subtitle ?? (p ? c.name : undefined)} colors={gradFor(c.name)} uri={art.uri} placeholder={art.placeholder} badge={{ label: `live ${c.num}`, color: palette.live }} onPress={onPress} onFocusChange={onFocusChange} />
  );
}
