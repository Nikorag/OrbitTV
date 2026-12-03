import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { Focusable } from './Focusable';
import { T } from '../T';
import { colors } from '../../../theme';

const meta: Meta<typeof Focusable> = {
  title: 'Atoms/Focusable',
  component: Focusable,
  args: {
    onPress: fn(),
    onFocusChange: fn(),
    accessibilityLabel: 'Play',
    style: { height: 48, paddingHorizontal: 26, justifyContent: 'center', borderWidth: 1, borderColor: 'rgba(255,255,255,0.6)', alignSelf: 'flex-start' },
    focusedStyle: { backgroundColor: colors.focusBg, borderColor: colors.focusBorder },
    children: <T size={19} weight={500}>Play</T>,
  },
};
export default meta;
type Story = StoryObj<typeof Focusable>;

export const Default: Story = {};

/** Tabbing to it (the browser's stand-in for the D-pad) applies `focusedStyle` and reports focus; Enter presses it. */
export const FocusAndPress: Story = {
  play: async ({ canvasElement, args }) => {
    const button = within(canvasElement).getByRole('button', { name: 'Play' });
    await userEvent.tab();
    await expect(button).toHaveFocus();
    await expect(args.onFocusChange).toHaveBeenCalledWith(true);
    await userEvent.keyboard('{Enter}');
    await expect(args.onPress).toHaveBeenCalled();
  },
};

export const Disabled: Story = { args: { disabled: true } };
export const FunctionChild: Story = {
  args: { children: (focused: boolean) => <T size={19} weight={500}>{focused ? 'Focused' : 'Not focused'}</T> },
};
