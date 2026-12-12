import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { PhoneApp } from './PhoneApp';
import { AppFake } from '../testing/fakeApp';

jest.mock('../lib/tv', () => ({ useTVEventHandler: () => {} }));
jest.mock('../components/organisms/WebVodVideo/WebVodVideo', () => ({ WebVodVideo: () => null }));
jest.mock('../components/organisms/LiveVideoSlot/LiveVideoSlot', () => ({ LiveVideoSlot: () => null }));

const show = () => render(<AppFake><PhoneApp /></AppFake>);

describe('PhoneApp', () => {
  it('opens on Watch Now and moves between screens from the menu', () => {
    show();
    expect(screen.getByText('Watch Now')).toBeTruthy();
    fireEvent.click(screen.getByLabelText('Menu'));
    fireEvent.click(screen.getByText('Settings'));
    expect(screen.getAllByText('Media server').length).toBeGreaterThan(0); // the section and its row
    expect(screen.getByText('Server address')).toBeTruthy();
    // every Settings section is reachable, including the arrs and Seerr
    fireEvent.click(screen.getByText('Coming soon'));
    expect(screen.getByText('Radarr address')).toBeTruthy();
    expect(screen.getByText('Seerr address')).toBeTruthy();
  });

  it('search is one tap away from the header', () => {
    show();
    fireEvent.click(screen.getByLabelText('Search'));
    expect(screen.getByPlaceholderText(/Search channels/)).toBeTruthy();
  });

  it('asks you to connect when there is no media server and no channels', () => {
    render(<AppFake value={{ channels: [] }}><PhoneApp /></AppFake>);
    fireEvent.click(screen.getByLabelText('Menu'));
    fireEvent.click(screen.getByText('Home'));
    expect(screen.getByText(/Nothing here yet/)).toBeTruthy();
  });

  it('a tapped programme offers Watch and Favourite, and Record needs Jellyfin or Emby', () => {
    show();
    fireEvent.click(screen.getAllByText('Taskmaster')[0]);
    expect(screen.getByText(/^Watch (now|channel)$/)).toBeTruthy();
    expect(screen.getByText('Add channel to favourites')).toBeTruthy();
    expect(screen.getByText(/Sign in to Jellyfin or Emby in Settings to record/)).toBeTruthy();
  });
});

describe('PhoneApp player', () => {
  it('opens a channel in the player with channel zapping', () => {
    show();
    fireEvent.click(screen.getAllByText('Taskmaster')[0]);
    fireEvent.click(screen.getByText(/^Watch (now|channel)$/));
    // the guard checks for a running recording first (none without a server), then the player opens
    return screen.findByLabelText('Next channel').then((next) => {
      expect(next).toBeTruthy();
      expect(screen.getByLabelText('Previous channel')).toBeTruthy();
    });
  });
});
