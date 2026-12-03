import React from 'react';
import { View } from 'react-native';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Glow } from './Glow';

const meta: Meta<typeof Glow> = { title: 'Atoms/Glow', component: Glow };
export default meta;
type Story = StoryObj<typeof Glow>;

/** The white highlight lines above and below a focused menu item. */
export const Default: Story = { render: () => <View style={{ width: 276, height: 40 }}><Glow /></View> };
