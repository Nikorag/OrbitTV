import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { PhoneApp } from './PhoneApp';
import { AppFake } from '../testing/fakeApp';
import { installMockJellyfin, mockSession } from '../testing/mockJellyfin';
import { JellyfinClient } from '../lib/jellyfin';
import { fireEvent } from '@testing-library/react';

jest.mock('../lib/tv', () => ({ useTVEventHandler: () => {} }));
jest.mock('../components/organisms/WebVodVideo/WebVodVideo', () => ({ WebVodVideo: () => null }));
jest.mock('../components/organisms/LiveVideoSlot/LiveVideoSlot', () => ({ LiveVideoSlot: () => null }));

let restore: () => void;
beforeEach(() => { restore = installMockJellyfin(); });
afterEach(() => restore());

it('phone Recordings groups by show and lists scheduled recordings', async () => {
  const jf = new JellyfinClient(mockSession);
  render(<AppFake value={{ jf }}><PhoneApp /></AppFake>);
  fireEvent.click(screen.getByLabelText('Menu'));
  fireEvent.click(screen.getByText('Recordings'));
  await waitFor(() => expect(screen.getAllByText('Taskmaster').length).toBeGreaterThan(0));
  expect(screen.getByText('Heat')).toBeTruthy();
});
