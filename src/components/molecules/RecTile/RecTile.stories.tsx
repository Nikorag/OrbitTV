import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { RecTile } from './RecTile';
import { AppFake } from '../../../testing/fakeApp';

const meta: Meta<typeof RecTile> = {
  title: 'Molecules/RecTile',
  component: RecTile,
  decorators: [(Story) => <AppFake><Story /></AppFake>],
  args: { width: 282, height: 158, wide: true, title: 'Taskmaster', subtitle: '2 recordings', onPress: fn() },
};
export default meta;
type Story = StoryObj<typeof RecTile>;

/** With Jellyfin artwork unavailable offline, the tile falls back to its category placeholder. */
export const Default: Story = {};
export const Recording: Story = { args: { badge: { label: 'recording', color: '#e5322d' } } };
