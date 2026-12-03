import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { LiveTile } from './LiveTile';
import { AppFake, FIXTURE_CHANNELS, FIXTURE_NOW, FIXTURE_PROGRAMMES } from '../../../testing/fakeApp';

const meta: Meta<typeof LiveTile> = {
  title: 'Molecules/LiveTile',
  component: LiveTile,
  decorators: [(Story) => <AppFake><Story /></AppFake>],
  args: { c: FIXTURE_CHANNELS[4], prog: { ...FIXTURE_PROGRAMMES[0], start: FIXTURE_NOW - 1, stop: FIXTURE_NOW + 1 }, width: 282, height: 158, onPress: fn() },
};
export default meta;
type Story = StoryObj<typeof LiveTile>;

/** Artwork lookups are blocked in Storybook, so the category placeholder shows. */
export const Default: Story = {};
export const CustomText: Story = { args: { title: 'Dave', subtitle: 'On now' } };
