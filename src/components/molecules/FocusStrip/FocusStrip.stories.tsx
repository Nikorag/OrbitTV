import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { FocusStrip } from './FocusStrip';
import { Tile } from '../Tile';
import { gradFor } from '../../../data';

const meta: Meta<typeof FocusStrip> = { title: 'Molecules/FocusStrip', component: FocusStrip };
export default meta;
type Story = StoryObj<typeof FocusStrip>;

export const Default: Story = {
  render: () => (
    <FocusStrip>
      {['Dune', 'The Bear', 'Heat', 'Alien', 'Arrival', 'Jaws'].map((t) => <Tile key={t} width={282} height={158} title={t} colors={gradFor(t)} />)}
    </FocusStrip>
  ),
};
