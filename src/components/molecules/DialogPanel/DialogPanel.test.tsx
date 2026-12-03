import React from 'react';
import { render, screen } from '@testing-library/react';
import { DialogPanel } from './DialogPanel';

describe('DialogPanel', () => {
  it('shows eyebrow, title, every line and its buttons', () => {
    render(<DialogPanel eyebrow="E" title="Title" lines={['one', 'two']}><button>Go</button></DialogPanel>);
    for (const t of ['E', 'Title', 'one', 'two']) expect(screen.getByText(t)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Go' })).toBeInTheDocument();
  });
  it('makes the first line brighter than the rest', () => {
    render(<DialogPanel eyebrow="E" title="T" lines={['first', 'second']} />);
    expect(screen.getByText('first').style.color.replace(/\s/g, '')).toContain('255,255,255');
    expect(screen.getByText('second').style.color).not.toBe(screen.getByText('first').style.color);
  });
});
