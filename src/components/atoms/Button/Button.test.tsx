import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Button } from './Button';

describe('Button', () => {
  it('shows its label and presses', () => {
    const onPress = jest.fn();
    render(<Button label="Play" onPress={onPress} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('does not press when disabled', () => {
    const onPress = jest.fn();
    render(<Button label="Play" onPress={onPress} disabled />);
    fireEvent.click(screen.getByText('Play'));
    expect(onPress).not.toHaveBeenCalled();
  });
  it('is the standard 48px button, or the 50px large one', () => {
    const { rerender } = render(<Button label="A" />);
    expect(screen.getByRole('button')).toHaveStyle({ height: '48px' });
    expect(screen.getByText('A')).toHaveStyle({ fontSize: '19px' });
    rerender(<Button label="A" size="large" />);
    expect(screen.getByRole('button')).toHaveStyle({ height: '50px' });
    expect(screen.getByText('A')).toHaveStyle({ fontSize: '20px' });
  });
  it('accepts one-off overrides', () => {
    render(<Button label="A" height={52} textSize={20} textWeight={400} />);
    expect(screen.getByRole('button')).toHaveStyle({ height: '52px' });
    expect(screen.getByText('A')).toHaveStyle({ fontFamily: 'Figtree_400Regular' });
  });
  it('turns red when a danger button is focused', () => {
    render(<Button label="Delete" danger />);
    const b = screen.getByRole('button');
    fireEvent.focus(b);
    expect(b.style.backgroundColor.replace(/\s/g, '')).toContain('163,29,29');
  });
  it('draws a heavy white frame when focused, without changing size', () => {
    render(<Button label="Play S1 E1" />);
    const b = screen.getByRole('button');
    const css = () => b.getAttribute('style') ?? '';
    expect(css()).toContain('border-top-width: 1px');
    expect(css()).toContain('padding-left: 28px');
    fireEvent.focus(b);
    expect(css()).toContain('border-top-width: 3px'); // 2px more border...
    expect(css()).toContain('padding-left: 26px'); // ...2px less padding: same overall width
    expect(css()).toContain('border-top-color: rgba(255,255,255,1.00)');
    fireEvent.blur(b);
    expect(css()).toContain('border-top-width: 1px');
    expect(css()).toContain('padding-left: 28px');
  });
  it('reports focus changes', () => {
    const onFocusChange = jest.fn();
    render(<Button label="A" onFocusChange={onFocusChange} />);
    fireEvent.focus(screen.getByRole('button'));
    expect(onFocusChange).toHaveBeenCalledWith(true);
  });
});
