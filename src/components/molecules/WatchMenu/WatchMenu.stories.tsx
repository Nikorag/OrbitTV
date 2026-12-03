import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { WatchMenu } from './WatchMenu';

const meta: Meta<typeof WatchMenu> = {
  title: 'Molecules/WatchMenu',
  component: WatchMenu,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 520 }}><Story /></div>],
  args: { title: 'Severance', subtitle: 'Season 1, episode 3', onClose: fn(), actions: [{ label: 'Mark as watched', onPress: fn() }, { label: 'Clear progress', onPress: fn() }] },
};
export default meta;
type Story = StoryObj<typeof WatchMenu>;

export const Default: Story = {};
export const RunsAnActionAndCloses: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Mark as watched'));
    await expect(args.actions[0].onPress).toHaveBeenCalled();
    await expect(args.onClose).toHaveBeenCalled();
  },
};
