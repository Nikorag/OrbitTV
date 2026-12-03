import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Art } from './Art';
import { gradFor } from '../../../data';

const meta: Meta<typeof Art> = {
  title: 'Atoms/Art',
  component: Art,
  args: { colors: gradFor('Severance'), style: { width: 282, height: 158 } },
};
export default meta;
type Story = StoryObj<typeof Art>;

/** Gradient shown when an item has no artwork; the colours are derived from the title so they stay stable. */
export const Placeholder: Story = {};
export const OtherTitle: Story = { args: { colors: gradFor('The Bear') } };
