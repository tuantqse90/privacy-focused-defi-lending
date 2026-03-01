import '../setup.js';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { TransactionStepper } from '../../src/components/TransactionStepper.js';
import type { StepperStep } from '../../src/components/TransactionStepper.js';

describe('TransactionStepper', () => {
  it('renders nothing when no steps', () => {
    const { container } = render(<TransactionStepper steps={[]} />);
    expect(container.innerHTML).toBe('');
  });

  it('renders all steps', () => {
    const steps: StepperStep[] = [
      { label: 'Step 1', status: 'completed' },
      { label: 'Step 2', status: 'active' },
      { label: 'Step 3', status: 'pending' },
    ];
    render(<TransactionStepper steps={steps} />);
    expect(screen.getByText('Step 1')).toBeDefined();
    expect(screen.getByText('Step 2')).toBeDefined();
    expect(screen.getByText('Step 3')).toBeDefined();
  });

  it('renders completed icon', () => {
    render(<TransactionStepper steps={[{ label: 'Done', status: 'completed' }]} />);
    expect(screen.getByTestId('step-completed')).toBeDefined();
  });

  it('renders active spinner', () => {
    render(<TransactionStepper steps={[{ label: 'Working', status: 'active' }]} />);
    expect(screen.getByTestId('step-active')).toBeDefined();
  });

  it('renders error icon', () => {
    render(<TransactionStepper steps={[{ label: 'Failed', status: 'error' }]} />);
    expect(screen.getByTestId('step-error')).toBeDefined();
  });

  it('renders pending hollow circle', () => {
    render(<TransactionStepper steps={[{ label: 'Waiting', status: 'pending' }]} />);
    expect(screen.getByTestId('step-pending')).toBeDefined();
  });
});
