import React, { useEffect, useRef } from 'react';
import { act, render } from '@testing-library/react';
import { FocusLayer, useFocusMemory } from '../../../lib/focusLayer';

/** A stand-in for Focusable: reports itself to the layer when focused, and can claim focus when it (re)appears. */
function Item({ id, grab, onMount }: { id: string; grab?: boolean; onMount?: (on: boolean) => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  const remember = useFocusMemory();
  useEffect(() => { if (grab) ref.current?.focus(); }, [grab]);
  useEffect(() => { onMount?.(true); return () => onMount?.(false); }, [onMount]);
  return <button ref={ref} data-testid={id} onFocus={() => remember?.(ref)} />;
}

const settle = () => act(() => { jest.advanceTimersByTime(100); });

describe('FocusLayer', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('gives focus back to the element the viewer left from when the level shows again', () => {
    const ui = (visible: boolean) => <FocusLayer visible={visible}><Item id="first" grab /><Item id="second" /></FocusLayer>;
    const { getByTestId, rerender } = render(ui(true));
    settle();
    expect(document.activeElement).toBe(getByTestId('first')); // the screen's own default, untouched on first show
    act(() => getByTestId('second').focus());
    rerender(ui(false));
    act(() => (document.activeElement as HTMLElement).blur());
    rerender(ui(true)); // "first" claims focus again as it reappears; the layer must still restore "second"
    settle();
    expect(document.activeElement).toBe(getByTestId('second'));
  });

  it('keeps a covered level mounted but switches its effects off', () => {
    const mounted = jest.fn();
    const ui = (visible: boolean) => <FocusLayer visible={visible}><Item id="a" onMount={mounted} /></FocusLayer>;
    const { getByTestId, rerender } = render(ui(true));
    expect(mounted).toHaveBeenLastCalledWith(true);
    rerender(ui(false));
    expect(mounted).toHaveBeenLastCalledWith(false); // timers, key handlers and Back handlers are released
    expect(getByTestId('a')).toBeTruthy(); // still in the tree, so its state survives
    rerender(ui(true));
    expect(mounted).toHaveBeenLastCalledWith(true);
  });
});
