import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { useAnonymitySet } from '../src/hooks/useAnonymitySet.js';

let mockLeafCount = 500;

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
  MerkleTreeClient: class {
    async getLeafCount() {
      return mockLeafCount;
    }
  },
  NoteStatus: { Active: 'active', Spent: 'spent', Pending: 'pending' },
  computeHealthFactor: vi.fn(),
}));

const TEST_CONFIG = {
  rpcUrl: 'http://localhost:8545',
  vaultAddress: '0x1111111111111111111111111111111111111111' as `0x${string}`,
  positionManagerAddress: '0x2222222222222222222222222222222222222222' as `0x${string}`,
  indexerUrl: 'http://localhost:4000/graphql',
};

function AnonymityDisplay({ url }: { url?: string }) {
  const { size, strength, isLoading } = useAnonymitySet(url);
  if (isLoading) return <div data-testid="loading">Loading</div>;
  return (
    <div>
      <span data-testid="size">{size}</span>
      <span data-testid="strength">{strength}</span>
    </div>
  );
}

describe('useAnonymitySet', () => {
  it('returns size and moderate strength', async () => {
    mockLeafCount = 500;
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <AnonymityDisplay url="http://localhost:4000/graphql" />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('size').textContent).toBe('500');
      expect(screen.getByTestId('strength').textContent).toBe('Moderate');
    });
  });

  it('returns strong strength for large set', async () => {
    mockLeafCount = 5000;
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <AnonymityDisplay url="http://localhost:4000/graphql" />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('size').textContent).toBe('5000');
      expect(screen.getByTestId('strength').textContent).toBe('Strong');
    });
  });
});
