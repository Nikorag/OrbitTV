import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Pill } from './Pill';

const meta: Meta<typeof Pill> = { title: 'Molecules/Pill', component: Pill, args: { label: 'Now', onPress: fn() } };
export default meta;
type Story = StoryObj<typeof Pill>;

export const Default: Story = {};
export const Wide: Story = { args: { label: 'Show channels from', wide: true } };
export const Presses: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Now'));
    await expect(args.onPress).toHaveBeenCalled();
  },
};
