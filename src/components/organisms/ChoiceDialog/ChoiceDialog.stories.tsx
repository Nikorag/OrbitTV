import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { ChoiceDialog } from './ChoiceDialog';

const meta: Meta<typeof ChoiceDialog> = {
  title: 'Organisms/ChoiceDialog',
  component: ChoiceDialog,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 600 }}><Story /></div>],
  args: {
    eyebrow: 'RECORDING ABOUT TO START', title: 'Taskmaster',
    lines: ['Taskmaster starts recording on Dave in 2 minutes.', 'Watching BBC One may interrupt it.'],
    onBack: fn(),
    choices: [{ label: 'Keep watching', run: fn() }, { label: 'Switch to Dave', run: fn() }, { label: 'Cancel this recording', danger: true, run: fn() }, { label: 'Stop watching', run: fn() }],
  },
};
export default meta;
type Story = StoryObj<typeof ChoiceDialog>;

export const Default: Story = {};
export const RunsAChoice: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Switch to Dave'));
    await expect(args.choices[1].run).toHaveBeenCalled();
  },
};
