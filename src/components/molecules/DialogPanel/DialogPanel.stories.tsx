import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { DialogPanel } from './DialogPanel';
import { Button } from '../../atoms/Button';

const meta: Meta<typeof DialogPanel> = {
  title: 'Molecules/DialogPanel',
  component: DialogPanel,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 520 }}><Story /></div>],
  args: { eyebrow: 'RECORDING IN PROGRESS', title: 'This could interrupt a recording', lines: ['Watching ITV would use a stream that is being used to record Taskmaster on Dave.', 'The recording may be cut short or fail.'] },
};
export default meta;
type Story = StoryObj<typeof DialogPanel>;

export const Default: Story = { render: (args) => <DialogPanel {...args}><Button preferred label="Cancel" /><Button label="Watch anyway" /></DialogPanel> };
export const TitleOnly: Story = { args: { lines: [] }, render: (args) => <DialogPanel {...args}><Button preferred label="OK" /></DialogPanel> };
