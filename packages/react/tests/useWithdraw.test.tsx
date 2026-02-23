import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React, { useEffect } from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { useWithdraw } from '../src/hooks/useWithdraw.js';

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

let mockWithdrawFn = vi.fn();

vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() {
      return true;
    }
    getNotes() {
      return [];
    }
    async withdraw(...args: unknown[]) {
      return mockWithdrawFn(...args);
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

function WithdrawTester({ amount }: { amount: bigint }) {
  const { withdraw, isWithdrawing, result, error } = useWithdraw();

  useEffect(() => {
    withdraw({
      note: mockNote,
      withdrawAmount: amount,
      recipient: '0x9999999999999999999999999999999999999999' as `0x${string}`,
      secretKey: '0xaaa' as `0x${string}`,
      maxRelayerFee: 100n,
    }).catch(() => {});
  }, [amount, withdraw]);

  return (
    <div>
      <span data-testid="withdrawing">{String(isWithdrawing)}</span>
      <span data-testid="txHash">{result?.txHash ?? 'none'}</span>
      <span data-testid="hasNewNote">{result?.newNote ? 'yes' : 'no'}</span>
      <span data-testid="error">{error?.message ?? 'none'}</span>
    </div>
  );
}

describe('useWithdraw', () => {
  it('handles partial withdrawal with new note', async () => {
    const partialResult = {
      txHash: '0xddd444' as `0x${string}`,
      newNote: { ...mockNote, amount: 500n, commitment: '0xggg' as `0x${string}` },
      nullifiedCommitment: '0xaaa' as `0x${string}`,
    };
    mockWithdrawFn = vi.fn().mockResolvedValue(partialResult);

    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <WithdrawTester amount={500n} />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('txHash').textContent).toBe('0xddd444');
      expect(screen.getByTestId('hasNewNote').textContent).toBe('yes');
    });
  });

  it('handles full withdrawal without new note', async () => {
    const fullResult = {
      txHash: '0xeee555' as `0x${string}`,
      nullifiedCommitment: '0xaaa' as `0x${string}`,
    };
    mockWithdrawFn = vi.fn().mockResolvedValue(fullResult);

    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <WithdrawTester amount={1000n} />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('txHash').textContent).toBe('0xeee555');
      expect(screen.getByTestId('hasNewNote').textContent).toBe('no');
    });
  });
});
