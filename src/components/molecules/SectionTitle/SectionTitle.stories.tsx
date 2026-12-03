import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { SectionTitle } from './SectionTitle';

const meta: Meta<typeof SectionTitle> = { title: 'Molecules/SectionTitle', component: SectionTitle, args: { children: 'Upcoming episodes' } };
export default meta;
type Story = StoryObj<typeof SectionTitle>;

export const Default: Story = {};
export const RowTitle: Story = { args: { weight: 400, top: 4, children: "Today's top picks" } };
