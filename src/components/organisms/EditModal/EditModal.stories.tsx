import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { EditModal } from './EditModal';

const meta: Meta<typeof EditModal> = {
  title: 'Organisms/EditModal',
  component: EditModal,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 420 }}><Story /></div>],
  args: { title: 'Jellyfin server address', initial: 'http://192.168.1.10:8096', placeholder: 'http://192.168.1.10:8096', onSubmit: fn(), onCancel: fn() },
};
export default meta;
type Story = StoryObj<typeof EditModal>;

export const Default: Story = {};
export const Secret: Story = { args: { title: 'Jellyfin password', initial: 'hunter2', secret: true } };
export const Empty: Story = { args: { initial: '' } };
export const SavesTrimmedText: Story = {
  args: { initial: '' },
  play: async ({ canvasElement, args }) => {
    const c = within(canvasElement);
    await userEvent.type(c.getByRole('textbox'), '  http://x  ');
    await userEvent.click(c.getByText('Save'));
    await expect(args.onSubmit).toHaveBeenCalledWith('http://x');
  },
};
