import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React, { useEffect } from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { useBorrow } from '../src/hooks/useBorrow.js';

const mockNote = {
  commitment: '0xaaa' as `0x${string}`,
  owner: '0xbbb' as `0x${string}`,
  asset: '0xccc' as `0x${string}`,
  amount: 1000n,
  debt: 0n,
  debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
  protocol: 0,
  nonce: 1n,
  status: 'active' as const,
  leafIndex: 0,
};

const mockResult = {
  txHash: '0xbbb222' as `0x${string}`,
  newNote: { ...mockNote, debt: 500n, commitment: '0xeee' as `0x${string}` },
  nullifiedCommitment: '0xaaa' as `0x${string}`,
};

let mockBorrowFn = vi.fn().mockResolvedValue(mockResult);

vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() {
      return true;
    }
    getNotes() {
      return [];
    }
    async borrow(...args: unknown[]) {
      return mockBorrowFn(...args);
    }
  },
  MerkleTreeClient: class {},
  NoteStatus: { Active: 'active', Spent: 'spent', Pending: 'pending' },
  computeHealthFactor: vi.fn(),
}));

const TEST_CONFIG = {
  rpcUrl: 'http://localhost:8545',
  vaultAddress: '0x1111111111111111111111111111111111111111' as `0x${string}`,
  positionManagerAddress: '0x2222222222222222222222222222222222222222' as `0x${string}`,
  relayerUrl: 'http://localhost:3001',
};

function BorrowTester({ shouldBorrow = false }: { shouldBorrow?: boolean }) {
  const { borrow, isBorrowing, result, error } = useBorrow();

  useEffect(() => {
    if (shouldBorrow) {
      borrow({
        note: mockNote,
        borrowAmount: 500n,
        recipient: '0x9999999999999999999999999999999999999999' as `0x${string}`,
        secretKey: '0xaaa' as `0x${string}`,
        maxRelayerFee: 100n,
      }).catch(() => {});
    }
  }, [shouldBorrow, borrow]);

  return (
    <div>
      <span data-testid="borrowing">{String(isBorrowing)}</span>
      <span data-testid="txHash">{result?.txHash ?? 'none'}</span>
      <span data-testid="error">{error?.message ?? 'none'}</span>
    </div>
  );
}

describe('useBorrow', () => {
  it('borrows successfully', async () => {
    mockBorrowFn = vi.fn().mockResolvedValue(mockResult);
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <BorrowTester shouldBorrow />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('txHash').textContent).toBe('0xbbb222');
    });
  });

  it('handles borrow error', async () => {
    mockBorrowFn = vi.fn().mockRejectedValue(new Error('Borrow failed'));
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <BorrowTester shouldBorrow />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Borrow failed');
    });
  });
});
