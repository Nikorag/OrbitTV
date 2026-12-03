import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { HeroGridLayout } from './HeroGridLayout';
import { HeroBanner } from '../../organisms/HeroBanner';
import { Tile } from '../../molecules/Tile';
import { AppFake } from '../../../testing/fakeApp';
import { gradFor } from '../../../data';

const meta: Meta<typeof HeroGridLayout> = {
  title: 'Templates/HeroGridLayout',
  component: HeroGridLayout,
  decorators: [(Story) => <AppFake><div style={{ position: 'relative', width: 1280, height: 720 }}><Story /></div></AppFake>],
  parameters: { layout: 'fullscreen' },
};
export default meta;
type Story = StoryObj<typeof HeroGridLayout>;

const titles = ['Alien', 'Arrival', 'Blade Runner', 'Brazil', 'Casablanca', 'Dune', 'Gladiator', 'Heat', 'Inception'];

/** Movies, TV shows and Recordings share this: a fixed hero header and one scrolling area beneath it. */
export const Default: Story = {
  render: () => (
    <HeroGridLayout hero={<HeroBanner info={{ label: 'MOVIES · 9', title: 'Alien', meta: '1979 · 1h 57m · 18', overview: 'After a space merchant vessel receives an unknown transmission as a distress call, one of the crew is attacked by a mysterious life form.' }} />}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16, padding: 12 }}>
        {titles.map((t) => <Tile key={t} width={282} height={158} title={t} colors={gradFor(t)} />)}
      </View>
    </HeroGridLayout>
  ),
};
