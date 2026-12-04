import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { WatchNow, nowNext } from './WatchNow';
import { AppFake, FIXTURE_CHANNELS, FIXTURE_NOW, FIXTURE_PROGRAMMES } from '../testing/fakeApp';

const min = 60000;
const p = (a: number, b: number, title: string) => ({ start: FIXTURE_NOW + a * min, stop: FIXTURE_NOW + b * min, title });

describe('nowNext', () => {
  const list = [p(-60, -30, 'Old'), p(-30, 30, 'Now'), p(30, 90, 'Next'), p(90, 120, 'Later')];
  it('finds what is on and what follows', () => {
    const r = nowNext(list, FIXTURE_NOW);
    expect(r.now?.title).toBe('Now');
    expect(r.next?.title).toBe('Next');
  });
  it('before the first programme, only next', () => {
    const r = nowNext([p(10, 40, 'Soon')], FIXTURE_NOW);
    expect(r.now).toBeUndefined();
    expect(r.next?.title).toBe('Soon');
  });
  it('after the last, nothing', () => expect(nowNext([p(-60, -30, 'Old')], FIXTURE_NOW)).toEqual({}));
});

describe('WatchNow (phone)', () => {
  const real = Date.now;
  beforeAll(() => { Date.now = () => FIXTURE_NOW; });
  afterAll(() => { Date.now = real; });

  it('lists channels with what is on now and next, and opens one when tapped', () => {
    const onOpen = jest.fn();
    render(
      <AppFake value={{ epg: { byChannel: {} } as any, programmesFor: () => FIXTURE_PROGRAMMES }}>
        <WatchNow onOpen={onOpen} />
      </AppFake>,
    );
    expect(screen.getByText('Watch Now')).toBeTruthy();
    expect(screen.getAllByText('Taskmaster').length).toBe(FIXTURE_CHANNELS.length);
    expect(screen.getAllByText('The Chase').length).toBe(FIXTURE_CHANNELS.length);
    fireEvent.click(screen.getAllByText('Taskmaster')[0]);
    expect(onOpen).toHaveBeenCalledWith(expect.objectContaining({ channel: FIXTURE_CHANNELS[0], prog: FIXTURE_PROGRAMMES[0] }));
  });

  it('says so when there are no channels', () => {
    render(<AppFake value={{ channels: [] }}><WatchNow onOpen={() => {}} /></AppFake>);
    expect(screen.getByText(/No channels yet/)).toBeTruthy();
  });
});
