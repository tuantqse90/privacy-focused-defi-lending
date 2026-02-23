import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { useNotes } from '../src/hooks/useNotes.js';

const mockNotes = [
  {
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
  },
  {
    commitment: '0xddd' as `0x${string}`,
    owner: '0xbbb' as `0x${string}`,
    asset: '0xccc' as `0x${string}`,
    amount: 500n,
    debt: 0n,
    debtAsset: '0x0000000000000000000000000000000000000000' as `0x${string}`,
    protocol: 0,
    nonce: 2n,
    status: 'spent' as const,
    leafIndex: 1,
  },
];

vi.mock('@privacy-defi/sdk', () => ({
  PrivacyClient: class {
    async connect() {}
    get isConnected() {
      return true;
    }
    getNotes() {
      return mockNotes;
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

function NotesDisplay() {
  const { notes, activeNotes, isLoading } = useNotes();
  if (isLoading) return <div data-testid="loading">Loading</div>;
  return (
    <div>
      <span data-testid="total">{notes.length}</span>
      <span data-testid="active">{activeNotes.length}</span>
    </div>
  );
}

describe('useNotes', () => {
  it('returns notes from client', async () => {
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <NotesDisplay />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('total').textContent).toBe('2');
    });
  });

  it('filters active notes', async () => {
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <NotesDisplay />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('active').textContent).toBe('1');
    });
  });

  it('handles empty notes', async () => {
    const { PrivacyClient } = await import('@privacy-defi/sdk');
    vi.spyOn(PrivacyClient.prototype, 'getNotes').mockReturnValue([]);

    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <NotesDisplay />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('total').textContent).toBe('0');
    });
  });
});
