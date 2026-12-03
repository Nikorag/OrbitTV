import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { HeroBanner } from './HeroBanner';
import { AppFake } from '../../../testing/fakeApp';

const meta: Meta<typeof HeroBanner> = {
  title: 'Organisms/HeroBanner',
  component: HeroBanner,
  decorators: [(Story) => <AppFake><View style={{ width: 912, height: 252 }}><Story /></View></AppFake>],
};
export default meta;
type Story = StoryObj<typeof HeroBanner>;

const base = { label: 'FILM', title: 'Heat', meta: '1995 · 2h 50m · 15 · Crime, Drama', overview: 'A group of professional bank robbers start to feel the heat from police when they unknowingly leave a clue at their latest heist.', lookup: 'Heat' };

export const Film: Story = { args: { info: base } };
export const Recording: Story = { args: { info: { ...base, label: 'RECORDED', title: 'Taskmaster', sub: 'The Big Sleep · Dave', recording: true, progress: 0.4 } } };
export const Scheduled: Story = { args: { info: { label: 'SCHEDULED', title: 'Upcoming recordings', sub: '2 scheduled', lines: ['Taskmaster · Tue 1 Jan, 21:00', 'The Chase · Wed 2 Jan, 17:00'] } } };
export const Empty: Story = { args: { info: null } };
