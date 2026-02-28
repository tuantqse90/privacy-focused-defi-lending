import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { ErrorBoundary } from '../../src/components/ErrorBoundary.js';

function ThrowingComponent({ error }: { error: Error }) {
  throw error;
}

let throwError = true;
function ConditionalThrow() {
  if (throwError) throw new Error('conditional');
  return <div data-testid="recovered">Recovered</div>;
}

describe('ErrorBoundary', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    throwError = true;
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
    expect(screen.getByTestId('error-details')).toBeDefined();
    expect(screen.getByText('Test crash')).toBeDefined();
  });

  it('shows reload button', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent error={new Error('fail')} />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('error-reload')).toBeDefined();
  });

  it('shows retry button that resets error state', () => {
    render(
      <ErrorBoundary>
        <ConditionalThrow />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('error-boundary')).toBeDefined();

    // Fix the component, then retry
    throwError = false;
    fireEvent.click(screen.getByTestId('error-retry'));
    expect(screen.getByTestId('recovered')).toBeDefined();
  });

  it('shows report issue link', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent error={new Error('fail')} />
      </ErrorBoundary>,
    );
    const link = screen.getByTestId('error-report');
    expect(link).toBeDefined();
    expect(link.getAttribute('href')).toContain('github.com');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('has copy error button', () => {
    render(
      <ErrorBoundary>
        <ThrowingComponent error={new Error('copy me')} />
      </ErrorBoundary>,
    );
    expect(screen.getByTestId('error-copy')).toBeDefined();
    expect(screen.getByTestId('error-copy').textContent).toBe('Copy');
  });
});
