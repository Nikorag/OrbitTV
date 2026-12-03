import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { ProgrammeActions } from './ProgrammeActions';
import { AppFake, FIXTURE_CHANNELS, FIXTURE_PROGRAMMES } from '../../../testing/fakeApp';

const meta: Meta<typeof ProgrammeActions> = {
  title: 'Organisms/ProgrammeActions',
  component: ProgrammeActions,
  decorators: [(Story) => <AppFake><div style={{ position: 'relative', width: 1280, height: 520 }}><Story /></div></AppFake>],
  args: { channel: FIXTURE_CHANNELS[4], prog: FIXTURE_PROGRAMMES[0], isFavourite: false, onToggleFavourite: fn(), onWatch: fn(), onClose: fn() },
};
export default meta;
type Story = StoryObj<typeof ProgrammeActions>;

export const Default: Story = {};
export const Favourite: Story = { args: { isFavourite: true } };
export const NoGuideData: Story = { args: { prog: undefined } };
export const Watches: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Watch channel'));
    await expect(args.onWatch).toHaveBeenCalled();
  },
};
