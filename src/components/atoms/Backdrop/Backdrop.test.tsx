import React from 'react';
import { render } from '@testing-library/react';
import { Backdrop } from './Backdrop';

test('draws two decorative discs', () => {
  const { container } = render(<Backdrop disc2Top={150} />);
  const root = container.firstChild as HTMLElement;
  expect(root.children).toHaveLength(2);
  expect((root.children[1] as HTMLElement).style.top).toBe('150px');
});
