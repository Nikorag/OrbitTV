import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { Badge } from './Badge';

const meta: Meta<typeof Badge> = { title: 'Atoms/Badge', component: Badge, args: { children: 'HD' } };
export default meta;
type Story = StoryObj<typeof Badge>;

export const Default: Story = {};
export const Small: Story = { args: { size: 12 } };
export const FixedHeight: Story = { args: { height: 20 } };
