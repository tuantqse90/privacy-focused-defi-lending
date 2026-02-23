import { describe, it, expect, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { PrivacyProvider } from '../src/context/PrivacyContext.js';
import { usePrivacyClient } from '../src/hooks/usePrivacyClient.js';

// Mock PrivacyClient
vi.mock('@privacy-defi/sdk', () => {
  class MockPrivacyClient {
    constructor() {}
    async connect() {}
    get isConnected() {
      return true;
    }
    getNotes() {
      return [];
    }
  }
  return {
    PrivacyClient: MockPrivacyClient,
    MerkleTreeClient: class {},
    NoteStatus: { Active: 'active', Spent: 'spent', Pending: 'pending' },
    computeHealthFactor: vi.fn(() => ({
      numerator: 0n,
      denominator: 0n,
      healthFactor: Infinity,
      isHealthy: true,
    })),
  };
});

const TEST_CONFIG = {
  rpcUrl: 'http://localhost:8545',
  vaultAddress: '0x1111111111111111111111111111111111111111' as `0x${string}`,
  positionManagerAddress: '0x2222222222222222222222222222222222222222' as `0x${string}`,
};

function ClientDisplay() {
  const client = usePrivacyClient();
  return <div data-testid="client">{client ? 'connected' : 'disconnected'}</div>;
}

describe('PrivacyProvider', () => {
  it('renders children', async () => {
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <div data-testid="child">Hello</div>
      </PrivacyProvider>,
    );
    expect(screen.getByTestId('child').textContent).toBe('Hello');
  });

  it('provides client after connect', async () => {
    render(
      <PrivacyProvider config={TEST_CONFIG}>
        <ClientDisplay />
      </PrivacyProvider>,
    );

    await waitFor(() => {
      expect(screen.getByTestId('client').textContent).toBe('connected');
    });
  });

  it('throws when usePrivacyClient is used outside provider', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() => render(<ClientDisplay />)).toThrow(
      'usePrivacyContext must be used within a PrivacyProvider',
    );
    spy.mockRestore();
  });
});
