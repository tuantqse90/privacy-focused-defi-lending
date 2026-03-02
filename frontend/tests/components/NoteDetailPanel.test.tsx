import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { NoteDetailPanel } from '../../src/components/NoteDetailPanel.js';

// Mock @privacy-defi/react useHealthFactor
vi.mock('@privacy-defi/react', () => ({
  useHealthFactor: () => ({ healthFactor: 1.85, isHealthy: true }),
  PrivacyProvider: ({ children }: { children: React.ReactNode }) => children,
  useNotes: () => ({ notes: [], activeNotes: [], isLoading: false, refetch: vi.fn() }),
  useAnonymitySet: () => ({ size: 0, strength: 'weak' }),
  usePrivacyClient: () => null,
  useDeposit: () => ({ deposit: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useBorrow: () => ({ borrow: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useRepay: () => ({ repay: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
  useWithdraw: () => ({ withdraw: vi.fn(), proofProgress: null, estimatedTimeRemaining: null }),
}));

const mockNote = {
  commitment: '0xaaa111222333444555666777888999000aaabbbcccdddeeefff000111' as `0x${string}`,
  owner: '0xbbb' as `0x${string}`,
  asset: '0xccc111222333444555666777888999000aaabbbcc' as `0x${string}`,
  amount: 1000000000000000000n,
  debt: 500000000000000000n,
  debtAsset: '0xddd' as `0x${string}`,
  protocol: 0,
  nonce: 1n,
  status: 'active' as const,
  leafIndex: 5,
};

const mockNoteNoDebt = {
  ...mockNote,
  commitment: '0xbbb222333' as `0x${string}`,
  debt: 0n,
  leafIndex: undefined,
};

describe('NoteDetailPanel', () => {
  it('displays all note fields', () => {
    render(<NoteDetailPanel note={mockNote} />);
    expect(screen.getByTestId('note-detail-panel')).toBeDefined();
    expect(screen.getByTestId('detail-commitment')).toBeDefined();
    expect(screen.getByTestId('detail-asset')).toBeDefined();
    expect(screen.getByTestId('detail-amount')).toBeDefined();
    expect(screen.getByTestId('detail-debt')).toBeDefined();
    expect(screen.getByTestId('detail-health')).toBeDefined();
    expect(screen.getByTestId('detail-protocol')).toBeDefined();
    expect(screen.getByTestId('detail-leaf-index')).toBeDefined();
    expect(screen.getByTestId('detail-status')).toBeDefined();
  });

  it('shows full untruncated commitment', () => {
    render(<NoteDetailPanel note={mockNote} />);
    const commitmentEl = screen.getByTestId('detail-commitment');
    expect(commitmentEl.textContent).toContain(mockNote.commitment);
  });

  it('shows None for zero debt', () => {
    render(<NoteDetailPanel note={mockNoteNoDebt} />);
    const debtEl = screen.getByTestId('detail-debt');
    expect(debtEl.textContent).toContain('labels.none');
    expect(screen.queryByTestId('detail-health')).toBeNull();
  });

  it('shows Pending when leafIndex is undefined', () => {
    render(<NoteDetailPanel note={mockNoteNoDebt} />);
    const leafEl = screen.getByTestId('detail-leaf-index');
    expect(leafEl.textContent).toContain('status.pending');
  });

  it('calls onClose when close button clicked', () => {
    const onClose = vi.fn();
    render(<NoteDetailPanel note={mockNote} onClose={onClose} />);
    fireEvent.click(screen.getByTestId('note-detail-close'));
    expect(onClose).toHaveBeenCalled();
  });

  it('does not render close button without onClose prop', () => {
    render(<NoteDetailPanel note={mockNote} />);
    expect(screen.queryByTestId('note-detail-close')).toBeNull();
  });
});
