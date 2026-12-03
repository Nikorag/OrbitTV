import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { GuideNav } from './GuideNav';
import { AppFake, FIXTURE_CHANNELS } from '../../../testing/fakeApp';
import { DEFAULT_SETTINGS } from '../../../lib/storage';

const meta: Meta<typeof GuideNav> = {
  title: 'Molecules/GuideNav',
  component: GuideNav,
  decorators: [(Story) => <AppFake value={{ channels: FIXTURE_CHANNELS, settings: { ...DEFAULT_SETTINGS, groupBy: 'Playlist group' } }}><View style={{ width: 320, height: 720 }}><Story /></View></AppFake>],
  args: { group: 'All', onGroup: fn(), onFocusIn: fn(), preferNav: false },
};
export default meta;
type Story = StoryObj<typeof GuideNav>;

export const Default: Story = {};
export const OtherGroupSelected: Story = { args: { group: 'UK' } };
export const PicksAGroup: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Entertainment'));
    await expect(args.onGroup).toHaveBeenCalledWith('Entertainment');
  },
};
