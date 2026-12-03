import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Shelf } from './Shelf';
import { Tile } from '../Tile';
import { gradFor } from '../../../data';

const meta: Meta<typeof Shelf> = { title: 'Molecules/Shelf', component: Shelf, args: { title: 'Continue watching' } };
export default meta;
type Story = StoryObj<typeof Shelf>;

export const Default: Story = {
  render: (args) => (
    <Shelf {...args}>
      {['Dune', 'The Bear', 'Heat', 'Alien'].map((t) => <Tile key={t} width={282} height={158} title={t} colors={gradFor(t)} />)}
    </Shelf>
  ),
};
