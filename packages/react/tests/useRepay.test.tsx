import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React, { useEffect } from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { useRepay } from '../src/hooks/useRepay.js';

const mockNote = {
  commitment: '0xaaa' as `0x${string}`,
  owner: '0xbbb' as `0x${string}`,
  asset: '0xccc' as `0x${string}`,
  amount: 1000n,
  debt: 500n,
  debtAsset: '0xddd' as `0x${string}`,
  protocol: 0,
  nonce: 1n,
  status: 'active' as const,
  leafIndex: 0,
};

const mockResult = {
  txHash: '0xccc333' as `0x${string}`,
  newNote: { ...mockNote, debt: 0n, commitment: '0xfff' as `0x${string}` },
  nullifiedCommitment: '0xaaa' as `0x${string}`,
};

let mockRepayFn = vi.fn().mockResolvedValue(mockResult);

vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() {
      return true;
    }
    getNotes() {
      return [];
    }
    async repay(...args: unknown[]) {
      return mockRepayFn(...args);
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

function RepayTester({ shouldRepay = false }: { shouldRepay?: boolean }) {
  const { repay, isRepaying, result, error } = useRepay();

  useEffect(() => {
    if (shouldRepay) {
      repay({
        note: mockNote,
        repayAmount: 500n,
        secretKey: '0xaaa' as `0x${string}`,
        maxRelayerFee: 100n,
      }).catch(() => {});
    }
  }, [shouldRepay, repay]);

  return (
    <div>
      <span data-testid="repaying">{String(isRepaying)}</span>
      <span data-testid="txHash">{result?.txHash ?? 'none'}</span>
      <span data-testid="error">{error?.message ?? 'none'}</span>
    </div>
  );
}

describe('useRepay', () => {
  it('repays successfully', async () => {
    mockRepayFn = vi.fn().mockResolvedValue(mockResult);
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <RepayTester shouldRepay />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('txHash').textContent).toBe('0xccc333');
    });
  });

  it('handles repay error', async () => {
    mockRepayFn = vi.fn().mockRejectedValue(new Error('Repay failed'));
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <RepayTester shouldRepay />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Repay failed');
    });
  });
});
