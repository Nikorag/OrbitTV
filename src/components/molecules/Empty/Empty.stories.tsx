import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { Empty } from './Empty';

const meta: Meta<typeof Empty> = {
  title: 'Molecules/Empty',
  component: Empty,
  args: { title: 'Recordings', body: 'Sign in to your Jellyfin server (with Live TV set up) to see your recordings.', onAction: fn() },
};
export default meta;
type Story = StoryObj<typeof Empty>;

export const MessageOnly: Story = {};
export const WithAction: Story = { args: { action: 'Open Settings' } };
