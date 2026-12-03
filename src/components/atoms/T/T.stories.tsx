import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { T } from './T';

const meta: Meta<typeof T> = {
  title: 'Atoms/T',
  component: T,
  args: { children: 'Orbit puts live TV and Jellyfin in one place', size: 18, weight: 400 },
  argTypes: { weight: { control: 'inline-radio', options: [300, 400, 500, 600] }, size: { control: { type: 'number' } } },
};
export default meta;
type Story = StoryObj<typeof T>;

export const Default: Story = {};
export const Heading: Story = { args: { size: 36, weight: 600 } };
export const Soft: Story = { args: { weight: 300, color: '#e3ecff' } };
export const Truncated: Story = { args: { numberOfLines: 1, style: { width: 220 } } };
export const Weights: Story = {
  render: () => (
    <View style={{ gap: 6 }}>
      {([300, 400, 500, 600] as const).map((w) => <T key={w} size={24} weight={w}>{`Weight ${w}`}</T>)}
    </View>
  ),
};
