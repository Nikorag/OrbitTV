import React from 'react';
import { View } from 'react-native';
import { HERO_H } from '../../organisms/HeroBanner/HeroBanner';

export const GRID_W = 912;
export const GRID_H = 720 - HERO_H;

/**
 * Page layout for Movies, TV shows and Recordings: a hero header that stays fixed at the top, and below it
 * the one area that scrolls. The layout owns the structure only; the hero and the grid are passed in.
 */
export function HeroGridLayout({ hero, header, children }: { hero: React.ReactNode; /** Extra content over the hero (rarely needed). */ header?: React.ReactNode; children: React.ReactNode }) {
  return (
    <View style={{ position: 'absolute', left: 344, top: 0, width: GRID_W, height: 720 }}>
      {hero}
      {header}
      <View style={{ position: 'absolute', left: 0, top: HERO_H, width: GRID_W, height: GRID_H }}>{children}</View>
    </View>
  );
}
