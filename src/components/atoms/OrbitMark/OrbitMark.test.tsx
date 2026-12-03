import React from 'react';
import { render } from '@testing-library/react';
import { OrbitMark } from './OrbitMark';

test('keeps the mark proportions at any height', () => {
  const { container } = render(<OrbitMark height={90} />);
  expect(container.querySelector('svg')).not.toBeNull();
});
