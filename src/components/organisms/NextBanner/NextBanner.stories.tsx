import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { NextBanner } from './NextBanner';

const meta: Meta<typeof NextBanner> = {
  title: 'Organisms/NextBanner',
  component: NextBanner,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 280 }}><Story /></div>],
  args: { title: 'The We We Are', code: 'S1:E4', overview: 'Mark and Helly are forced to reckon with the consequences of their actions.', secs: 8, running: true },
};
export default meta;
type Story = StoryObj<typeof NextBanner>;

export const UpNext: Story = {};
export const Paused: Story = { args: { running: false } };
export const WatchFromStart: Story = { args: { heading: 'From the start', status: 'It is in your library', okLabel: 'Watch from start', backLabel: 'Keep watching live' } };
