import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('@privacy-defi/react', () => ({
  PrivacyProvider: ({ children }: { children: React.ReactNode }) => children,
  useNotes: () => ({ notes: [], activeNotes: [], isLoading: false, refetch: vi.fn() }),
  useAnonymitySet: () => ({ size: 0, strength: 'Weak' }),
  usePrivacyClient: () => null,
  useDeposit: () => ({ deposit: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useBorrow: () => ({ borrow: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useRepay: () => ({ repay: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useWithdraw: () => ({ withdraw: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
}));

import { AnonymityIndicator } from '../../src/components/AnonymityIndicator.js';

describe('AnonymityIndicator', () => {
  it('renders with strength and size', () => {
    render(<AnonymityIndicator strength={'Strong' as any} size={42} />);
    const el = screen.getByTestId('anonymity-indicator');
    expect(el.textContent).toContain('Strong');
    expect(el.textContent).toContain('42');
  });

  it('applies success style for Strong', () => {
    render(<AnonymityIndicator strength={'Strong' as any} size={10} />);
    expect(screen.getByTestId('anonymity-indicator').className).toContain('monad-success');
  });

  it('applies warning style for Moderate', () => {
    render(<AnonymityIndicator strength={'Moderate' as any} size={5} />);
    expect(screen.getByTestId('anonymity-indicator').className).toContain('monad-warning');
  });

  it('applies danger style for Weak', () => {
    render(<AnonymityIndicator strength={'Weak' as any} size={1} />);
    expect(screen.getByTestId('anonymity-indicator').className).toContain('monad-danger');
  });
});
