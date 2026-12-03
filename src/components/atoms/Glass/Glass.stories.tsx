import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Glass } from './Glass';
import { T } from '../T';

const meta: Meta<typeof Glass> = { title: 'Atoms/Glass', component: Glass };
export default meta;
type Story = StoryObj<typeof Glass>;

export const Default: Story = {
  render: () => (
    <Glass style={{ width: 320, height: 120, padding: 20, justifyContent: 'center' }}>
      <T size={22} weight={500}>Glass panel</T>
    </Glass>
  ),
};
