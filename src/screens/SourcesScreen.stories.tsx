import React from 'react';
import type { Meta, StoryObj } from '@storybook/react-native-web-vite';
import { SourcesScreen } from './SourcesScreen';
import { AppFake } from '../testing/fakeApp';
import { DEFAULT_SETTINGS } from '../lib/storage';
import type { AppValue } from '../state/AppState';
import type { IptvSource } from '../lib/sources';

const meta: Meta<typeof SourcesScreen> = {
  title: 'Pages/Settings',
  component: SourcesScreen,
  decorators: [(Story) => <div style={{ position: 'relative', width: 1280, height: 720 }}><Story /></div>],
};
export default meta;
type Story = StoryObj<typeof SourcesScreen>;

const withSettings = (s: Partial<typeof DEFAULT_SETTINGS>, value: Partial<AppValue> = {}) => (Story: React.ComponentType) => <AppFake value={{ settings: { ...DEFAULT_SETTINGS, ...s }, ...value }}><Story /></AppFake>;

const NOW = Date.UTC(2030, 0, 1, 20, 0, 0);
const SOURCES: IptvSource[] = [
  { id: 'a', kind: 'm3u', name: 'Home IPTV', enabled: true, m3uUrl: 'https://example.invalid/playlist.m3u', epgUrl: '' },
  { id: 'b', kind: 'iptvorg', name: 'IPTV-org: Sports', enabled: true, m3uUrl: 'https://iptv-org.github.io/iptv/categories/sports.m3u', epgUrl: '', preset: { kind: 'category', key: 'sports' } },
  { id: 'c', kind: 'xtream', name: 'Xtream provider', enabled: false, m3uUrl: '', epgUrl: '', xtreamUrl: 'http://provider.invalid:8080', xtreamUser: 'bob', xtreamPass: 'secret' },
];
const STATUS: AppValue['sourceStatus'] = { a: { kind: 'ok', channelCount: 1204, lastSuccessAt: NOW - 3600_000 }, b: { kind: 'error', message: 'HTTP 404', channelCount: 513 } };

export const IptvSources: Story = { args: { section: 'iptv' }, decorators: [withSettings({}, { sources: SOURCES, sourceStatus: STATUS, liveStatus: { kind: 'ok', message: '1650 channels from 2 sources; 1 had problems' } })] };
export const Jellyfin: Story = { args: { section: 'jellyfin' }, decorators: [withSettings({ jfUrl: 'http://192.168.1.10:8096', jfUser: 'jamie' })] };
