import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Tile } from './Tile';
import { gradFor } from '../../../data';

const meta: Meta<typeof Tile> = {
  title: 'Molecules/Tile',
  component: Tile,
  args: { width: 282, height: 158, title: 'Severance', subtitle: '2022', colors: gradFor('Severance'), onPress: fn() },
};
export default meta;
type Story = StoryObj<typeof Tile>;

export const Landscape: Story = {};
export const Poster: Story = { args: { width: 160, height: 240, subtitle: undefined } };
export const WithBadge: Story = { args: { badge: { label: 'recording', color: '#e5322d' } } };
export const WithProgress: Story = { args: { progress: 0.4 } };
export const Dimmed: Story = { args: { dim: true } };
export const LongTitle: Story = { args: { subtitle: undefined, title: 'A very long programme title that has to wrap onto a second line' } };
export const Row: Story = {
  render: (args) => (
    <View style={{ flexDirection: 'row', gap: 16 }}>
      {['Dune', 'The Bear', 'Heat'].map((t) => <Tile key={t} {...args} title={t} colors={gradFor(t)} />)}
    </View>
  ),
};
export const Pressable: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Severance'));
    await expect(args.onPress).toHaveBeenCalled();
  },
};
