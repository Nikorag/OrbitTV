import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Disc } from './Disc';

const meta: Meta<typeof Disc> = {
  title: 'Atoms/Disc',
  component: Disc,
  decorators: [(Story) => <View style={{ width: 320, height: 320 }}><Story /></View>],
  args: { left: 20, top: 20, size: 200, color: 'rgba(245,197,122,0.95)' },
};
export default meta;
type Story = StoryObj<typeof Disc>;

export const Default: Story = {};
export const Faint: Story = { args: { color: 'rgba(120,160,255,0.16)' } };
