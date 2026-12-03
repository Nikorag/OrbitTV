import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { RecordingsScreen } from './RecordingsScreen';
import { AppFake } from '../testing/fakeApp';
import { installMockJellyfin, mockJellyfin } from '../testing/mockJellyfin';

let restore: () => void;
beforeEach(() => { restore = installMockJellyfin(); });
afterEach(() => restore());

const show = (jf: ReturnType<typeof mockJellyfin> | null = mockJellyfin()) =>
  render(<AppFake value={{ jf }}><RecordingsScreen onPlay={() => {}} onGoSources={() => {}} /></AppFake>);

describe('RecordingsScreen', () => {
  it('asks you to sign in without a server', () => {
    show(null);
    expect(screen.getByText(/Sign in to your Jellyfin server/)).toBeInTheDocument();
  });
  it('shows Scheduled first, then each show and film once', async () => {
    show();
    expect(await screen.findByText('Upcoming recordings')).toBeInTheDocument();
    const tiles = screen.getAllByRole('button').map((b) => b.textContent);
    expect(tiles[0]).toContain('Scheduled');
    expect(tiles.some((t) => t?.includes('Taskmaster') && t.includes('2 recordings'))).toBe(true);
    expect(tiles.some((t) => t?.includes('Heat') && t.includes('1995'))).toBe(true);
  });
  it('updates the hero as the cursor moves', async () => {
    show();
    await screen.findByText('Upcoming recordings');
    fireEvent.focus(screen.getAllByRole('button')[2]);
    expect(await screen.findByText(/SERIES · 2 RECORDINGS/)).toBeInTheDocument();
  });
  it('opens the show page and Back returns to the list', async () => {
    show();
    await screen.findByText('Upcoming recordings');
    fireEvent.click(screen.getAllByRole('button').find((b) => b.textContent?.includes('2 recordings'))!);
    expect(await screen.findByText('RECORDED SERIES')).toBeInTheDocument();
    pressBack();
    expect(await screen.findByText('Upcoming recordings')).toBeInTheDocument();
  });
});
