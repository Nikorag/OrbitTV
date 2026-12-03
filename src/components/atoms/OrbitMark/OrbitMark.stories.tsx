import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { OrbitMark } from './OrbitMark';

const meta: Meta<typeof OrbitMark> = { title: 'Atoms/OrbitMark', component: OrbitMark, args: { height: 80 } };
export default meta;
type Story = StoryObj<typeof OrbitMark>;

export const Default: Story = {};
export const Accent: Story = { args: { color: '#8ad4ff' } };
