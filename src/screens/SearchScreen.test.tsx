import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { SearchScreen } from './SearchScreen';
import { AppFake } from '../testing/fakeApp';
import { ContentFocusContext } from '../lib/contentFocus';

jest.mock('../lib/tv', () => ({ useTVEventHandler: () => {} }));

describe('SearchScreen focus', () => {
  it('results that appear while typing do not claim focus from the letter strip', () => {
    // as after picking "Search" in the side menu: the first focusable on the screen may claim focus
    const ctx = { current: { active: true, taken: false } };
    render(
      <ContentFocusContext.Provider value={ctx}>
        <AppFake>
          <SearchScreen onOpen={() => {}} onPlay={() => {}} />
        </AppFake>
      </ContentFocusContext.Provider>,
    );
    expect(ctx.current.taken).toBe(false); // the strip names itself preferred; it doesn't use the claim
    act(() => { fireEvent.keyDown(window, { key: 'b' }); }); // type "B": BBC One / BBC Two appear
    expect(screen.getAllByText(/BBC/).length).toBeGreaterThan(0);
    expect(ctx.current.taken).toBe(false); // nothing in the results took the claim
  });
});
