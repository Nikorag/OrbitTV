import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { GuideNav } from './GuideNav';
import { AppFake, FIXTURE_CHANNELS } from '../../../testing/fakeApp';
import { DEFAULT_SETTINGS, Settings } from '../../../lib/storage';

const wrap = (settings: Settings = { ...DEFAULT_SETTINGS, groupBy: 'Playlist group' }) => (ui: React.ReactElement) => <AppFake value={{ channels: FIXTURE_CHANNELS, settings }}>{ui}</AppFake>;
const props = { group: 'All', onGroup: () => {}, onFocusIn: () => {}, preferNav: false };

describe('GuideNav', () => {
  it('lists All first, then each playlist group once', () => {
    render(wrap()(<GuideNav {...props} />));
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['All', 'UK', 'Entertainment']);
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
    expect(screen.getByText('All')).toHaveStyle({ fontSize: '19px' });
  });
  it('renders nothing when hidden', () => {
    const { container } = render(wrap()(<GuideNav {...props} hidden />));
    expect(container.textContent).toBe('');
  });
});
