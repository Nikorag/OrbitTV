import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { SourcesScreen } from './SourcesScreen';
import { AppFake } from '../testing/fakeApp';
import { DEFAULT_SETTINGS } from '../lib/storage';

const meta: Meta<typeof SourcesScreen> = {
  title: 'Pages/Settings',
  component: SourcesScreen,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 720 }}><Story /></div>],
};
export default meta;
type Story = StoryObj<typeof SourcesScreen>;

const withSettings = (s: Partial<typeof DEFAULT_SETTINGS>) => (Story: React.ComponentType) => <AppFake value={{ settings: { ...DEFAULT_SETTINGS, ...s } }}><Story /></AppFake>;

export const IptvM3U: Story = { args: { section: 'iptv' }, decorators: [withSettings({ iptvSource: 'M3U', m3uUrl: 'https://example.invalid/playlist.m3u' })] };
export const IptvXtream: Story = { args: { section: 'iptv' }, decorators: [withSettings({ iptvSource: 'Xtream', xtreamUrl: 'http://provider.invalid:8080', xtreamUser: 'bob', xtreamPass: 'secret' })] };
export const Jellyfin: Story = { args: { section: 'jellyfin' }, decorators: [withSettings({ jfUrl: 'http://192.168.1.10:8096', jfUser: 'jamie' })] };
