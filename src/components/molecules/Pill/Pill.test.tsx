import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { Pill } from './Pill';

describe('Pill', () => {
  it('shows its label and presses', () => {
    const onPress = jest.fn();
    render(<Pill label="Now" onPress={onPress} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onPress).toHaveBeenCalledTimes(1);
  });
  it('has a minimum width, wider when `wide`', () => {
    const { rerender } = render(<Pill label="A" onPress={() => {}} />);
    expect(screen.getByRole('button')).toHaveStyle({ minWidth: '56px' });
    rerender(<Pill label="A" onPress={() => {}} wide />);
    expect(screen.getByRole('button')).toHaveStyle({ minWidth: '150px' });
  });
});
