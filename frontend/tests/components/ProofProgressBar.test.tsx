import '../../tests/setup.js';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { ProofProgressBar } from '../../src/components/ProofProgressBar.js';

describe('ProofProgressBar', () => {
  it('returns null when progress is null', () => {
    const { container } = render(
      <ProofProgressBar progress={null} estimatedTimeRemaining={null} />,
    );
    expect(container.innerHTML).toBe('');
  });

  it('shows preparing stage label', () => {
    render(
      <ProofProgressBar
        progress={{ stage: 'preparing', percent: 10 }}
        estimatedTimeRemaining={null}
      />,
    );
    expect(screen.getByTestId('proof-stage').textContent).toBe('Preparing inputs...');
  });

  it('shows proving stage label', () => {
    render(
      <ProofProgressBar
        progress={{ stage: 'proving', percent: 50 }}
        estimatedTimeRemaining={5000}
      />,
    );
    expect(screen.getByTestId('proof-stage').textContent).toBe('Generating ZK proof...');
    expect(screen.getByTestId('proof-time').textContent).toBe('~5s remaining');
  });

  it('shows done stage', () => {
    render(
      <ProofProgressBar
        progress={{ stage: 'done', percent: 100 }}
        estimatedTimeRemaining={0}
      />,
    );
    expect(screen.getByTestId('proof-stage').textContent).toBe('Proof complete');
  });

  it('sets fill width from percent', () => {
    render(
      <ProofProgressBar
        progress={{ stage: 'proving', percent: 75 }}
        estimatedTimeRemaining={null}
      />,
    );
    const fill = screen.getByTestId('proof-fill');
    expect(fill.style.width).toBe('75%');
  });
});
