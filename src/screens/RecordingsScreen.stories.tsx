import React, { useEffect, useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { fn } from 'storybook/test';
import { RecordingsScreen } from './RecordingsScreen';
import { AppFake } from '../testing/fakeApp';
import { installMockJellyfin, mockJellyfin } from '../testing/mockJellyfin';

const jf = mockJellyfin();
function Mock({ children }: { children: React.ReactNode }) {
  // Installed during render: children start fetching in their own effects, which run before this one's.
  const [restore] = useState(() => installMockJellyfin());
  useEffect(() => restore, [restore]);
  return <AppFake value={{ jf }}><div style={{ position: 'relative', width: 1280, height: 720 }}>{children}</div></AppFake>;
}

const meta: Meta<typeof RecordingsScreen> = {
  title: 'Pages/Recordings',
  component: RecordingsScreen,
  decorators: [(Story) => <Mock><Story /></Mock>],
  args: { onPlay: fn(), onGoSources: fn() },
};
export default meta;
type Story = StoryObj<typeof RecordingsScreen>;

export const WithRecordings: Story = {};
export const SignedOut: Story = { decorators: [(Story) => <AppFake value={{ jf: null }}><div style={{ position: 'relative', width: 1280, height: 400 }}><Story /></div></AppFake>] };
