import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Button } from './Button';

const meta: Meta<typeof Button> = {
  title: 'Atoms/Button',
  component: Button,
  args: { label: 'Play', onPress: fn(), onFocusChange: fn() },
  argTypes: { size: { control: 'inline-radio', options: ['default', 'large'] } },
};
export default meta;
type Story = StoryObj<typeof Button>;

export const Default: Story = {};
export const Large: Story = { args: { size: 'large', label: 'Watch channel' } };
export const Danger: Story = { args: { danger: true, label: 'Delete recording' } };
export const Disabled: Story = { args: { disabled: true } };
export const Preferred: Story = { args: { preferred: true } };
export const Pressed: Story = {
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByRole('button', { name: /Play/ }));
    await expect(args.onPress).toHaveBeenCalledTimes(1);
  },
};
export const DisabledIgnoresPress: Story = {
  args: { disabled: true },
  play: async ({ canvasElement, args }) => {
    await userEvent.click(within(canvasElement).getByText('Play'));
    await expect(args.onPress).not.toHaveBeenCalled();
  },
};
