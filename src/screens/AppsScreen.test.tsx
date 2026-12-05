import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AppsScreen } from './AppsScreen';
import { launchApp } from '../lib/launcher';

jest.mock('../lib/launcher', () => ({
  launcherAvailable: true,
  listApps: jest.fn(async () => [
    { id: 'com.android.settings', label: 'Settings' },
    { id: 'com.netflix.ninja', label: 'Netflix' },
    { id: 'com.plexapp.android', label: 'Plex' },
    { id: 'com.example.game', label: 'Some Game' },
  ]),
  appIcon: jest.fn(async () => null),
  launchApp: jest.fn(async () => true),
}));

describe('AppsScreen', () => {
  it('shows the streaming apps it finds, plus an All Apps tile, but not other apps', async () => {
    render(<AppsScreen />);
    await waitFor(() => expect(screen.getByText('Netflix')).toBeTruthy());
    expect(screen.getByText('Plex')).toBeTruthy();
    expect(screen.getByText('All Apps')).toBeTruthy();
    expect(screen.queryByText('Some Game')).toBeNull();
    expect(screen.queryByText('Settings')).toBeNull();
  });

  it('starts an app when it is selected', async () => {
    render(<AppsScreen />);
    fireEvent.click(await screen.findByText('Netflix'));
    expect(launchApp).toHaveBeenCalledWith('com.netflix.ninja');
  });

  it('All Apps lists everything installed and adds an app to the carousel', async () => {
    render(<AppsScreen />);
    fireEvent.click(await screen.findByText('All Apps'));
    expect(screen.getByText('Some Game')).toBeTruthy();
    expect(screen.getByText('Settings')).toBeTruthy();
    fireEvent.click(screen.getByText('Some Game'));
    // ticked now: selecting it again would remove it
    expect(screen.getAllByText('✓').length).toBe(3); // Netflix, Plex and Some Game
  });
});
