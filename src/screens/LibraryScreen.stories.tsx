import React, { useEffect } from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { LibraryScreen } from './LibraryScreen';
import { AppFake } from '../testing/fakeApp';
import { installMockJellyfin, mockJellyfin } from '../testing/mockJellyfin';

const jf = mockJellyfin();
function Mock({ children }: { children: React.ReactNode }) {
  useEffect(() => installMockJellyfin(), []);
  return <AppFake value={{ jf }}><div style={{ position: 'relative', width: 1280, height: 720 }}>{children}</div></AppFake>;
}

const meta: Meta<typeof LibraryScreen> = {
  title: 'Pages/Library',
  component: LibraryScreen,
  decorators: [(Story) => <Mock><Story /></Mock>],
  args: { onOpen: fn(), onGoSources: fn() },
};
export default meta;
type Story = StoryObj<typeof LibraryScreen>;

export const Movies: Story = { args: { kind: 'movies' } };
export const TvShows: Story = { args: { kind: 'shows' } };
export const SignedOut: Story = { args: { kind: 'movies' }, decorators: [(Story) => <AppFake value={{ jf: null }}><div style={{ position: 'relative', width: 1280, height: 400 }}><Story /></div></AppFake>] };
