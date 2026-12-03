import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { SourcesScreen } from './SourcesScreen';
import { AppFake } from '../testing/fakeApp';
import { DEFAULT_SETTINGS, Settings } from '../lib/storage';

const show = (section: string, settings: Partial<Settings> = {}, update = jest.fn()) => {
  render(<AppFake value={{ settings: { ...DEFAULT_SETTINGS, ...settings }, update }}><SourcesScreen section={section} /></AppFake>);
  return update;
};

describe('SourcesScreen: IPTV', () => {
  it('shows only the M3U fields for an M3U provider', () => {
    show('iptv', { iptvSource: 'M3U' });
    expect(screen.getByText('Playlist URL (M3U)')).toBeInTheDocument();
    expect(screen.getByText('Guide URL (XMLTV)')).toBeInTheDocument();
    expect(screen.queryByText('Xtream server')).toBeNull();
  });
  it('shows only the Xtream fields for an Xtream provider', () => {
    show('iptv', { iptvSource: 'Xtream' });
    for (const t of ['Xtream server', 'Xtream username', 'Xtream password']) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.queryByText('Playlist URL (M3U)')).toBeNull();
  });
  it('switches provider type', () => {
    const update = show('iptv', { iptvSource: 'M3U' });
    fireEvent.click(screen.getByText('Provider type'));
    expect(update).toHaveBeenCalledWith({ iptvSource: 'Xtream' });
  });
  it('masks the Xtream password', () => {
    show('iptv', { iptvSource: 'Xtream', xtreamPass: 'secret' });
    expect(screen.queryByText('secret')).toBeNull();
  });
});

describe('SourcesScreen: Jellyfin', () => {
  it('shows the saved server and user', () => {
    show('jellyfin', { jfUrl: 'http://192.168.1.10:8096', jfUser: 'jamie' });
    expect(screen.getByText('http://192.168.1.10:8096')).toBeInTheDocument();
    expect(screen.getByText('jamie')).toBeInTheDocument();
  });
  it('opens the editor for the server address', () => {
    show('jellyfin');
    fireEvent.click(screen.getByText('Server address'));
    expect(screen.getByText('Jellyfin server address')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });
});
