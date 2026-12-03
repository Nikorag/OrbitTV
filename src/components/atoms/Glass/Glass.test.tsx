import React from 'react';
import { render, screen } from '@testing-library/react';
import { Glass } from './Glass';

test('wraps its children and accepts a style', () => {
  render(<Glass style={{ width: 200 }}><span>inside</span></Glass>);
  expect(screen.getByText('inside')).toBeInTheDocument();
});
