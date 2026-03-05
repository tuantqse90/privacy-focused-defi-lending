import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';

vi.mock('@privacy-defi/react', () => ({
  useHealthFactor: () => ({ healthFactor: 1.85, isHealthy: true }),
  PrivacyProvider: ({ children }: { children: React.ReactNode }) => children,
  useNotes: () => ({ notes: [], activeNotes: [], isLoading: false, refetch: vi.fn() }),
  useAnonymitySet: () => ({ size: 0, strength: 'Weak' }),
  usePrivacyClient: () => null,
  useDeposit: () => ({ deposit: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useBorrow: () => ({ borrow: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useRepay: () => ({ repay: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useWithdraw: () => ({ withdraw: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
}));

import { NoteCard } from '../../src/components/NoteCard.js';

const mockNote = {
  commitment: '0x' + 'aa'.repeat(32) as `0x${string}`,
  owner: '0x' + 'bb'.repeat(20) as `0x${string}`,
  asset: '0x' + 'cc'.repeat(20) as `0x${string}`,
  amount: 2000000000000000000n,
  debt: 500000000000000000n,
  debtAsset: '0x' + 'dd'.repeat(20) as `0x${string}`,
  protocol: 0,
  nonce: 1n,
  status: 'active' as const,
  leafIndex: 5,
};

describe('NoteCard', () => {
  it('renders note card', () => {
    render(<NoteCard note={mockNote} />);
    expect(screen.getByTestId('note-card')).toBeDefined();
  });

  it('displays formatted amount', () => {
    render(<NoteCard note={mockNote} />);
    expect(screen.getByText(/2/)).toBeDefined();
    expect(screen.getByText(/Collateral/)).toBeDefined();
  });

  it('displays status', () => {
    render(<NoteCard note={mockNote} />);
    expect(screen.getByText(/active/)).toBeDefined();
  });

  it('shows health display when debt > 0', () => {
    render(<NoteCard note={mockNote} />);
    expect(screen.getByTestId('health-display')).toBeDefined();
  });

  it('hides health display when no debt', () => {
    render(<NoteCard note={{ ...mockNote, debt: 0n }} />);
    expect(screen.queryByTestId('health-display')).toBeNull();
  });
});
