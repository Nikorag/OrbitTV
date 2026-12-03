import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Backdrop } from './Backdrop';

const meta: Meta<typeof Backdrop> = {
  title: 'Atoms/Backdrop',
  component: Backdrop,
  decorators: [(Story) => <View style={{ width: 1280, height: 300 }}><Story /></View>],
};
export default meta;
type Story = StoryObj<typeof Backdrop>;

export const Default: Story = {};
export const LowerSecondDisc: Story = { args: { disc2Top: 150 } };
