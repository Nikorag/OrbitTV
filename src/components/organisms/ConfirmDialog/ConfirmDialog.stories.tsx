import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';
import { ConfirmDialog } from './ConfirmDialog';

const meta: Meta<typeof ConfirmDialog> = {
  title: 'Organisms/ConfirmDialog',
  component: ConfirmDialog,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 520 }}><Story /></div>],
  args: { eyebrow: 'DELETE RECORDING', title: 'Heat', lines: ['Sat 29 Dec, 22:33', 'This removes the recording from your server. It cannot be undone.'], confirmLabel: 'Delete recording', onKeep: fn(), onConfirm: fn(async () => {}) },
};
export default meta;
type Story = StoryObj<typeof ConfirmDialog>;

export const Default: Story = {};
export const Confirms: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Delete recording'));
    await expect(args.onConfirm).toHaveBeenCalled();
  },
};
export const KeepIsFocusedFirst: Story = {
  play: async ({ canvasElement }) => {
    await waitFor(() => expect(within(canvasElement).getByText('Keep it').closest('[role="button"]')).toHaveFocus());
  },
};
