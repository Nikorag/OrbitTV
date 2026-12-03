import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { LibraryScreen } from './LibraryScreen';
import { AppFake } from '../testing/fakeApp';
import { installMockJellyfin, mockJellyfin, MOCK_MOVIES } from '../testing/mockJellyfin';

let restore: () => void;
beforeEach(() => { restore = installMockJellyfin(); });
afterEach(() => restore());

const show = (kind: 'movies' | 'shows', jf: ReturnType<typeof mockJellyfin> | null = mockJellyfin()) =>
  render(<AppFake value={{ jf }}><LibraryScreen kind={kind} onOpen={() => {}} onGoSources={() => {}} /></AppFake>);

describe('LibraryScreen', () => {
  it('asks you to sign in when there is no server', () => {
    show('movies', null);
    expect(screen.getByText('Sign in to your Jellyfin server to browse your library.')).toBeInTheDocument();
  });
  it('shows a hero for the first film and a landscape tile for every film', async () => {
    show('movies');
    expect(await screen.findByText('MOVIES · 12')).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(MOCK_MOVIES.length);
    expect(screen.getAllByText('Alien').length).toBeGreaterThan(1); // hero title and tile
  });
  it('lists series under TV shows', async () => {
    show('shows');
    expect(await screen.findByText('TV SHOWS · 12')).toBeInTheDocument();
    expect(screen.getAllByText('Alien').length).toBeGreaterThan(1); // hero + tile
  });
  it('moves the hero to whichever tile has the cursor', async () => {
    show('movies');
    await screen.findByText('MOVIES · 12');
    await act(async () => { fireEvent.focus(screen.getAllByRole('button')[2]); });
    expect(screen.getAllByText('Blade Runner').length).toBeGreaterThan(1);
    expect(screen.getByText(/Blade Runner is a story/)).toBeInTheDocument();
  });
  it('opens an item', async () => {
    const onOpen = jest.fn();
    render(<AppFake value={{ jf: mockJellyfin() }}><LibraryScreen kind="movies" onOpen={onOpen} onGoSources={() => {}} /></AppFake>);
    await screen.findByText('MOVIES · 12');
    fireEvent.click(screen.getAllByRole('button')[1]);
    expect(onOpen).toHaveBeenCalledWith('Movie1');
  });
});
