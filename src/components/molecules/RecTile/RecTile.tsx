import React from 'react';
import { Tile } from '../Tile/Tile';
import { gradFor } from '../../../data';
import { useTitleArt } from '../../../lib/artwork';

/** Tile that uses Jellyfin's own image when there is one, otherwise looks the show up online, then falls back to a category placeholder. */
export function RecTile({ title, lookup, hint, jfUri, wide, ...rest }: Omit<React.ComponentProps<typeof Tile>, 'colors' | 'uri' | 'placeholder'> & { lookup?: string; hint?: string; jfUri?: string; wide?: boolean }) {
  // `lookup` is the show to search for (an episode's own title is often just a date).
  const art = useTitleArt(jfUri ? undefined : lookup ?? title, hint, wide);
  return <Tile {...rest} title={title} colors={gradFor(title)} uri={jfUri ?? art.uri} placeholder={jfUri ? undefined : art.placeholder} />;
}
