import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { RequestDialog } from './RequestDialog';

const meta: Meta<typeof RequestDialog> = {
  title: 'Organisms/RequestDialog',
  component: RequestDialog,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 520 }}><Story /></div>],
  args: { cfg: { url: 'http://seerr.invalid', key: 'k' }, onClose: fn(), onRequested: fn() },
};
export default meta;
type Story = StoryObj<typeof RequestDialog>;

const film = { kind: 'movie' as const, id: 438631, title: 'Dune', year: '2021', overview: 'Paul Atreides leads nomadic tribes in a battle to control the desert planet Arrakis.', status: 0 };

export const NotRequested: Story = { args: { item: film } };
export const AlreadyRequested: Story = { args: { item: { ...film, status: 2 } } };
export const Available: Story = { args: { item: { ...film, status: 5 } } };
