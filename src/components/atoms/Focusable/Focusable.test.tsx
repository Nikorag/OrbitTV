import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Focusable } from './Focusable';

const setup = (props = {}) => {
  const onPress = jest.fn();
  const onFocusChange = jest.fn();
  render(
    <Focusable accessibilityLabel="Play" onPress={onPress} onFocusChange={onFocusChange} style={{ borderColor: 'red' }} focusedStyle={{ borderColor: 'blue' }} {...props}>
      {(focused: boolean) => <span>{focused ? 'on' : 'off'}</span>}
    </Focusable>,
  );
  return { onPress, onFocusChange, button: screen.getByRole('button', { name: 'Play' }) };
};

describe('Focusable', () => {
  it('reports focus and blur and passes the state to function children', () => {
    const { button, onFocusChange } = setup();
    expect(screen.getByText('off')).toBeInTheDocument();
    fireEvent.focus(button);
    expect(onFocusChange).toHaveBeenLastCalledWith(true);
    expect(screen.getByText('on')).toBeInTheDocument();
    fireEvent.blur(button);
    expect(onFocusChange).toHaveBeenLastCalledWith(false);
    expect(screen.getByText('off')).toBeInTheDocument();
  });
  it('applies focusedStyle only while focused', () => {
    const { button } = setup();
    expect(button.style.borderTopColor).toContain('255,0,0');
    fireEvent.focus(button);
    expect(button.style.borderTopColor).toContain('0,0,255');
  });
  it('presses on click', () => {
    const { button, onPress } = setup();
    fireEvent.click(button);
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('does not press when disabled', () => {
    const { button, onPress } = setup({ disabled: true });
    fireEvent.click(button);
    expect(onPress).not.toHaveBeenCalled();
  });
  it('takes focus on mount when it has preferred focus (the browser stand-in for the TV focus engine)', () => {
    setup({ hasTVPreferredFocus: true });
    expect(screen.getByRole('button', { name: 'Play' })).toHaveFocus();
  });
  it('marks trapped directions for the browser remote shim', () => {
    const { button } = setup({ trap: ['left', 'right'] });
    expect(button).toHaveAttribute('data-tv-trap', 'left right');
  });
});
