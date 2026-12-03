import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { ChannelBanner } from './ChannelBanner';
import { AppFake, FIXTURE_CHANNELS, FIXTURE_NOW, FIXTURE_PROGRAMMES } from '../../../testing/fakeApp';

const meta: Meta<typeof ChannelBanner> = {
  title: 'Organisms/ChannelBanner',
  component: ChannelBanner,
  decorators: [(Story) => <AppFake><div style={{ position: 'relative', width: 1280, height: 280 }}><Story /></div></AppFake>],
  args: { ch: FIXTURE_CHANNELS[4], t: FIXTURE_NOW, now: FIXTURE_NOW, tuned: true, prev: FIXTURE_CHANNELS[3], next: FIXTURE_CHANNELS[5], programmes: FIXTURE_PROGRAMMES },
};
export default meta;
type Story = StoryObj<typeof ChannelBanner>;

export const OnNow: Story = {};
export const HdChannel: Story = { args: { ch: { ...FIXTURE_CHANNELS[0], name: 'BBC One HD' } } };
export const NoGuide: Story = { args: { programmes: [] } };
