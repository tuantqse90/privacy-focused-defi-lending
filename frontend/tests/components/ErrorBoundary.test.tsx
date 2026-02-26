import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { ErrorBoundary } from '../../src/components/ErrorBoundary.js';

function ThrowingComponent({ error }: { error: Error }) {
  throw error;
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('renders children when no error', () => {
    render(
      <ErrorBoundary>
        <div data-testid="child">OK</div>
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('child')).toBeDefined();
  });

  it('renders fallback UI on error', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent error={new Error('Test crash')} />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('error-boundary')).toBeDefined();
    expect(screen.getByTestId('error-details').textContent).toContain('Test crash');
  });

  it('shows reload button', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent error={new Error('fail')} />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('error-reload')).toBeDefined();
  });
});
