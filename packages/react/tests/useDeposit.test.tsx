import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor, act } from '@testing-library/react';
import React, { useEffect } from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { useDeposit } from '../src/hooks/useDeposit.js';

const mockResult = {
  txHash: '0xabc123' as `0x${string}`,
  newNote: {
    commitment: '0xdef' as `0x${string}`,
    owner: '0xbbb' as `0x${string}`,
    asset: '0xccc' as `0x${string}`,
    amount: 1000n,
    debt: 0n,
    debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
    protocol: 0,
    nonce: 1n,
    status: 'pending' as const,
  },
};

let mockDepositFn = vi.fn().mockResolvedValue(mockResult);

vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() {
      return true;
    }
    getNotes() {
      return [];
    }
    async deposit(...args: unknown[]) {
      return mockDepositFn(...args);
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
};

const DEPOSIT_PARAMS = {
  asset: '0xccc' as `0x${string}`,
  amount: 1000n,
  protocolId: 0,
  secretKey: '0xaaa' as `0x${string}`,
};

function DepositTester({ shouldDeposit = false, shouldFail = false }: { shouldDeposit?: boolean; shouldFail?: boolean }) {
  const { deposit, isDepositing, txHash, error } = useDeposit();

  useEffect(() => {
    if (shouldDeposit) {
      deposit(DEPOSIT_PARAMS).catch(() => {});
    }
  }, [shouldDeposit, deposit]);

  return (
    <div>
      <span data-testid="depositing">{String(isDepositing)}</span>
      <span data-testid="txHash">{txHash ?? 'none'}</span>
      <span data-testid="error">{error?.message ?? 'none'}</span>
    </div>
  );
}

describe('useDeposit', () => {
  it('deposits successfully and sets txHash', async () => {
    mockDepositFn = vi.fn().mockResolvedValue(mockResult);
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <DepositTester shouldDeposit />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('txHash').textContent).toBe('0xabc123');
    });
  });

  it('shows loading state during deposit', async () => {
    let resolveDeposit: (v: typeof mockResult) => void;
    mockDepositFn = vi.fn().mockImplementation(
      () => new Promise((r) => { resolveDeposit = r; }),
    );

    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <DepositTester shouldDeposit />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('depositing').textContent).toBe('true');
    });

    await act(async () => {
      resolveDeposit!(mockResult);
    });

    await waitFor(() => {
      expect(screen.getByTestId('depositing').textContent).toBe('false');
    });
  });

  it('handles deposit error', async () => {
    mockDepositFn = vi.fn().mockRejectedValue(new Error('Deposit failed'));
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <DepositTester shouldDeposit />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('error').textContent).toBe('Deposit failed');
    });
  });
});
