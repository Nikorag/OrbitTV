import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { MENU, Sidebar } from './Sidebar';
import { AppFake } from '../../../testing/fakeApp';
import { gradFor } from '../../../data';

const preview = { label: 'Now playing', colors: gradFor('x') };
const setup = (props = {}) => {
  const onSelect = jest.fn();
  render(<AppFake><Sidebar active="home" onSelect={onSelect} preview={preview} showClock={false} {...props} /></AppFake>);
  return { onSelect };
};

describe('Sidebar', () => {
  it('lists every menu entry in order', () => {
    setup();
    expect(MENU.map((m) => m.label)).toEqual(['Home', 'TV guide', 'Recordings', 'Favourites', 'Movies', 'TV shows', 'Search', 'Apps', 'Settings', 'Quit']);
    // Apps needs the Android launcher module, so it isn't offered in the browser
    for (const m of MENU.filter((x) => x.key !== 'apps')) expect(screen.getByText(m.label)).toBeInTheDocument();
    expect(screen.queryByText('Apps')).toBeNull();
  });
  it('selects an entry', () => {
    const { onSelect } = setup();
    fireEvent.click(screen.getByText('Settings'));
    expect(onSelect).toHaveBeenCalledWith('sources');
  });
  it('emphasises the active entry', () => {
    setup({ active: 'movies' });
    expect(screen.getByText('Movies')).toHaveStyle({ fontFamily: 'Figtree_600SemiBold' });
    expect(screen.getByText('Home')).toHaveStyle({ fontFamily: 'Figtree_400Regular' });
  });
  it('labels the preview window', () => {
    setup();
    expect(screen.getByText('Now playing')).toBeInTheDocument();
  });
  it('shows the clock only when asked', () => {
    const { rerender } = render(<AppFake><Sidebar active="home" onSelect={() => {}} preview={preview} showClock /></AppFake>);
    expect(screen.getByText(/\d+\.\d\d(am|pm)/)).toBeInTheDocument();
    rerender(<AppFake><Sidebar active="home" onSelect={() => {}} preview={preview} showClock={false} /></AppFake>);
    expect(screen.queryByText(/\d+\.\d\d(am|pm)/)).toBeNull();
  });
  it('replaces the menu with custom content', () => {
    setup({ children: <span>Custom nav</span> });
    expect(screen.getByText('Custom nav')).toBeInTheDocument();
    expect(screen.queryByText('Home')).toBeNull();
  });
});
