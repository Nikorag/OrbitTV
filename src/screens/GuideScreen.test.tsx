import React from 'react';
import { act, render, screen } from '@testing-library/react';
import { GuideScreen } from './GuideScreen';
import { AppFake } from '../testing/fakeApp';
import { BIG, bigChannels, bigEpg } from '../testing/bigPlaylist';
import { ChannelStore } from '../lib/channelStore';
import { DEFAULT_SETTINGS } from '../lib/storage';

// the remote-control hook only exists in the native React Native build
jest.mock('../lib/tv', () => ({ useTVEventHandler: () => {} }));

const NOW = Date.now();
const channels = bigChannels();
const store = new ChannelStore(channels);
const epg = bigEpg(BIG, NOW, 2);
const programmesFor = (c: { tvgId?: string }) => (c.tvgId && epg.byChannel[c.tvgId]) || [];

const show = (props: Partial<React.ComponentProps<typeof GuideScreen>> = {}, app: Parameters<typeof AppFake>[0]['value'] = {}) =>
  render(
    <AppFake value={{ store, channels: store.all, epg, programmesFor, settings: { ...DEFAULT_SETTINGS, groupBy: 'Channel number', hideEmpty: 'Off' }, ...app }}>
      <GuideScreen onPlay={() => {}} onGoSources={() => {}} {...props} />
    </AppFake>,
  );

/** Rows in the guide grid: each shows its channel name in the left column (the heading repeats the selected one). */
const renderedRows = () => screen.queryAllByText(/Channel \d+/).length - 1;

describe('GuideScreen with a 60,000-channel playlist', () => {
  it('renders only a window of the channels, not all of them', () => {
    const t = Date.now();
    show();
    expect(Date.now() - t).toBeLessThan(5000);
    const rows = renderedRows();
    expect(rows).toBeGreaterThan(0);
    expect(rows).toBeLessThan(100); // 60,000 would take minutes and gigabytes
  });
  it('starts at the first channel by number', () => {
    show();
    expect(screen.getAllByText('Channel 1').length).toBeGreaterThan(0);
    expect(screen.queryByText('Channel 59999')).toBeNull();
  });
  it('shows only the chosen group', () => {
    show({ group: 'Group 7' }, { settings: { ...DEFAULT_SETTINGS, groupBy: 'Playlist group', hideEmpty: 'Off' } });
    const names = screen.queryAllByText(/^Channel \d+/).map((e) => e.textContent!);
    expect(names.length).toBeGreaterThan(0);
    for (const n of names) expect(channels[Number(n.replace(/\D/g, '')) - 1].group).toBe('Group 7');
  });
  it('shows only favourites, from anywhere in the playlist', () => {
    show({ favouritesOnly: true }, { favourites: [channels[50000].id, channels[10].id] });
    expect(screen.getAllByText(/Channel 50001/).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/Channel 11$/).length).toBeGreaterThan(0);
    expect(renderedRows()).toBe(2);
  });
  it('hides channels without guide data across the whole playlist', () => {
    show({}, { settings: { ...DEFAULT_SETTINGS, groupBy: 'Channel number', hideEmpty: 'On' } });
    // even channels have no guide: the first row is channel 1, the second channel 3
    const rows = screen.queryAllByText(/^Channel \d+/).map((e) => Number(e.textContent!.replace(/\D/g, '')));
    expect(rows.length).toBeGreaterThan(2);
    for (const n of rows) expect(n % 2).toBe(1);
  });
  it('associates guide data with its channel', () => {
    show();
    expect(screen.getAllByText('Now on 1').length).toBeGreaterThan(0);
  });
  it('shows the empty state for an empty playlist', () => {
    show({}, { store: new ChannelStore([]), channels: [] });
    expect(screen.getByText('No channels yet')).toBeInTheDocument();
  });
  it('still renders a small playlist in full', () => {
    const small = new ChannelStore(bigChannels(8));
    show({}, { store: small, channels: small.all });
    expect(renderedRows()).toBe(8);
  });
});
