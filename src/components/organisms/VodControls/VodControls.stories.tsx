import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { VodControls } from './VodControls';
import { FIXTURE_NOW } from '../../../testing/fakeApp';

const meta: Meta<typeof VodControls> = {
  title: 'Organisms/VodControls',
  component: VodControls,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 300 }}><Story /></div>],
  args: { title: 'Heat', cur: 1800, dur: 10200, playing: true, seekDir: null, now: FIXTURE_NOW, hint: 'Up: audio and subtitles' },
};
export default meta;
type Story = StoryObj<typeof VodControls>;

export const Playing: Story = {};
export const Paused: Story = { args: { playing: false } };
export const SeekingBack: Story = { args: { seekDir: 'back' } };
export const SeekingForward: Story = { args: { seekDir: 'fwd', cur: 6000 } };
