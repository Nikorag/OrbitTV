import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { FAVOURITES_FILTER, GuideNav, guideFilters } from './GuideNav';
import { AppFake, FIXTURE_CHANNELS } from '../../../testing/fakeApp';
import { DEFAULT_SETTINGS, Settings } from '../../../lib/storage';

const wrap = (settings: Settings = { ...DEFAULT_SETTINGS, groupBy: 'Playlist group' }) => (ui: React.ReactElement) => <AppFake value={{ channels: FIXTURE_CHANNELS, settings }}>{ui}</AppFake>;
const props = { group: 'All', onGroup: () => {}, onFocusIn: () => {}, preferNav: false };

describe('GuideNav', () => {
  it('lists all channels first, then each playlist group once', () => {
    render(wrap()(<GuideNav {...props} />));
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All channels', 'UK', 'Entertainment']);
  });
  it('offers Favourites second once a channel has been marked, grouped or not', () => {
    render(<AppFake value={{ channels: FIXTURE_CHANNELS, favourites: ['c1'], settings: { ...DEFAULT_SETTINGS, groupBy: 'Playlist group' } }}><GuideNav {...props} /></AppFake>);
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All channels', 'Favourites', 'UK', 'Entertainment']);
  });
  it('reports the favourites filter by its own key, never a group name', () => {
    const onGroup = jest.fn();
    render(<AppFake value={{ channels: FIXTURE_CHANNELS, favourites: ['c1'] }}><GuideNav {...props} onGroup={onGroup} /></AppFake>);
    fireEvent.click(screen.getByText('Favourites'));
    expect(onGroup).toHaveBeenCalledWith(FAVOURITES_FILTER);
    expect(guideFilters(['Favourites'], true, true)).toEqual(['All', FAVOURITES_FILTER, 'Favourites']);
  });
  it('has nothing to choose between when channels are ungrouped and none is a favourite', () => {
    expect(guideFilters(['UK'], false, false)).toEqual(['All']);
  });
  it('only offers All when channels are not grouped', () => {
    render(wrap({ ...DEFAULT_SETTINGS, groupBy: 'Channel number' })(<GuideNav {...props} />));
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
  it('chooses a group', () => {
    const onGroup = jest.fn();
    render(wrap()(<GuideNav {...props} onGroup={onGroup} />));
    fireEvent.click(screen.getByText('UK'));
    expect(onGroup).toHaveBeenCalledWith('UK');
  });
  it('emphasises the active group', () => {
    render(wrap()(<GuideNav {...props} group="UK" />));
    expect(screen.getByText('UK')).toHaveStyle({ fontSize: '21px' });
    expect(screen.getByText('All channels')).toHaveStyle({ fontSize: '19px' });
  });
  it('renders nothing when hidden', () => {
    const { container } = render(wrap()(<GuideNav {...props} hidden />));
    expect(container.textContent).toBe('');
  });
});
