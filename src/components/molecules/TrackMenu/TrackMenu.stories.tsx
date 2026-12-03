import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { TrackMenu } from './TrackMenu';
import type { JfStream } from '../../../lib/tracks';

const streams: JfStream[] = [
  { Index: 0, Type: 'Video' },
  { Index: 1, Type: 'Audio', Language: 'eng', DisplayTitle: 'English - TrueHD 5.1', IsDefault: true },
  { Index: 2, Type: 'Audio', Language: 'fra', DisplayTitle: 'French - AC3 5.1' },
  { Index: 3, Type: 'Subtitle', Language: 'eng', DisplayTitle: 'English - SRT' },
  { Index: 4, Type: 'Subtitle', Language: 'spa', DisplayTitle: 'Spanish - SRT' },
];

const meta: Meta<typeof TrackMenu> = {
  title: 'Molecules/TrackMenu',
  component: TrackMenu,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 520 }}><Story /></div>],
  args: { streams, choice: {}, onChoose: fn(), onClose: fn() },
};
export default meta;
type Story = StoryObj<typeof TrackMenu>;

export const Default: Story = {};
export const SubtitlesOn: Story = { args: { choice: { subtitle: 3 } } };
export const AudioOnly: Story = { args: { streams: streams.filter((s) => s.Type !== 'Subtitle') } };
export const PicksSubtitles: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText(/Spanish/));
    await expect(args.onChoose).toHaveBeenCalledWith({ subtitle: 4 });
    await expect(args.onClose).toHaveBeenCalled();
  },
};
