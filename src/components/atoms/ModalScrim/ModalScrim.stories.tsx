import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { ModalScrim } from './ModalScrim';
import { T } from '../T';

const meta: Meta<typeof ModalScrim> = {
  title: 'Atoms/ModalScrim',
  component: ModalScrim,
  parameters: { layout: 'fullscreen' },
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 720 }}><Story /></div>],
};
export default meta;
type Story = StoryObj<typeof ModalScrim>;

export const Default: Story = { render: (args) => <ModalScrim {...args}><T size={32} weight={500}>Dialog goes here</T></ModalScrim> };
