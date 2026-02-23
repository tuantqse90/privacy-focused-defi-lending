import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { useHealthFactor } from '../src/hooks/useHealthFactor.js';

const SCALE = 1000000000000000000n; // 1e18

vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() {
      return true;
    }
    getNotes() {
      return [];
    }
  },
  MerkleTreeClient: class {},
  NoteStatus: { Active: 'active', Spent: 'spent', Pending: 'pending' },
  computeHealthFactor: (
    collateral: bigint,
    priceC: bigint,
    debt: bigint,
    priceD: bigint,
    lt: bigint,
  ) => {
    if (debt === 0n) {
      return { numerator: collateral * priceC * lt, denominator: 0n, healthFactor: Infinity, isHealthy: true };
    }
    const num = collateral * priceC * lt;
    const den = debt * priceD * 1000000000000000000n;
    const hf = den > 0n ? Number((num * 10000n) / den) / 10000 : Infinity;
    return { numerator: num, denominator: den, healthFactor: hf, isHealthy: num >= den };
  },
}));

const TEST_CONFIG = {
  rpcUrl: 'http://localhost:8545',
  vaultAddress: '0x1111111111111111111111111111111111111111' as `0x${string}`,
  positionManagerAddress: '0x2222222222222222222222222222222222222222' as `0x${string}`,
};

function HealthDisplay({ note }: { note: Parameters<typeof useHealthFactor>[0] }) {
  const { healthFactor, isHealthy, isLoading } = useHealthFactor(note);
  if (isLoading) return <div data-testid="loading">Loading</div>;
  return (
    <div>
      <span data-testid="hf">{healthFactor === Infinity ? 'Infinity' : healthFactor.toFixed(2)}</span>
      <span data-testid="healthy">{String(isHealthy)}</span>
    </div>
  );
}

describe('useHealthFactor', () => {
  it('computes healthy position', async () => {
    // 100 ETH @ $2000, 50000 stablecoin debt @ $1, LT=80%
    // Hook defaults: priceC=2000e18, priceD=1e18, LT=8e17
    // num = 100e18 * 2000e18 * 8e17 = 1.6e59
    // den = 50000e18 * 1e18 * 1e18 = 5e58 → HF ≈ 3.2
    const note = {
      commitment: '0xaaa' as `0x${string}`,
      owner: '0xbbb' as `0x${string}`,
      asset: '0xccc' as `0x${string}`,
      amount: 100n * SCALE, // 100 ETH
      debt: 50000n * SCALE, // 50000 stablecoin
      debtAsset: '0xddd' as `0x${string}`,
      protocol: 0,
      nonce: 1n,
      status: 'active' as const,
    };

    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <HealthDisplay note={note} />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      const hf = parseFloat(screen.getByTestId('hf').textContent!);
      expect(hf).toBeGreaterThan(1);
      expect(screen.getByTestId('healthy').textContent).toBe('true');
    });
  });

  it('returns Infinity for zero debt', async () => {
    const note = {
      commitment: '0xaaa' as `0x${string}`,
      owner: '0xbbb' as `0x${string}`,
      asset: '0xccc' as `0x${string}`,
      amount: 100n * SCALE,
      debt: 0n,
      debtAsset: '0xddd' as `0x${string}`,
      protocol: 0,
      nonce: 1n,
      status: 'active' as const,
    };

    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <HealthDisplay note={note} />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('hf').textContent).toBe('Infinity');
      expect(screen.getByTestId('healthy').textContent).toBe('true');
    });
  });
});
