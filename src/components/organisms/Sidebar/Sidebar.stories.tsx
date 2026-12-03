import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Sidebar } from './Sidebar';
import { AppFake } from '../../../testing/fakeApp';
import { gradFor } from '../../../data';

const meta: Meta<typeof Sidebar> = {
  title: 'Organisms/Sidebar',
  component: Sidebar,
  decorators: [(Story) => <AppFake><div style={{ position: 'relative', width: 320, height: 720 }}><Story /></div></AppFake>],
  args: { active: 'home', onSelect: fn(), showClock: false, preview: { label: 'Now playing', colors: gradFor('Now playing') } },
  argTypes: { active: { control: 'select', options: ['home', 'guide', 'recordings', 'favourites', 'movies', 'shows', 'search', 'sources', 'quit'] } },
};
export default meta;
type Story = StoryObj<typeof Sidebar>;

export const Home: Story = {};
export const RecordingsSelected: Story = { args: { active: 'recordings' } };
export const WithChannelPreview: Story = { args: { preview: { label: '5 Dave', colors: gradFor('Dave') } } };
export const Selects: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Movies'));
    await expect(args.onSelect).toHaveBeenCalledWith('movies');
  },
};
