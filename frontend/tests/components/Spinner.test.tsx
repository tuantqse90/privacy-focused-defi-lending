import '../../tests/setup.js';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { Spinner } from '../../src/components/Spinner.js';

describe('Spinner', () => {
  it('renders with default size', () => {
    render(<Spinner />);
    const el = screen.getByTestId('spinner');
    expect(el).toBeDefined();
    expect(el.getAttribute('data-size')).toBe('md');
  });

  it('renders with sm and lg sizes', () => {
    const { unmount } = render(<Spinner size="sm" />);
    expect(screen.getByTestId('spinner').getAttribute('data-size')).toBe('sm');
    unmount();

    render(<Spinner size="lg" />);
    expect(screen.getByTestId('spinner').getAttribute('data-size')).toBe('lg');
  });
});
