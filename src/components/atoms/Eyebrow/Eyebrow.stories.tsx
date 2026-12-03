import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Eyebrow } from './Eyebrow';

const meta: Meta<typeof Eyebrow> = { title: 'Atoms/Eyebrow', component: Eyebrow, args: { children: 'RECORDING ABOUT TO START' } };
export default meta;
type Story = StoryObj<typeof Eyebrow>;

export const Default: Story = {};
export const Small: Story = { args: { size: 13 } };
export const Warning: Story = { args: { color: '#ffb86b', children: 'RECORDING CLASH' } };
