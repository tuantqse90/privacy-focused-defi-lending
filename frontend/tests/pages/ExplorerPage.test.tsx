import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { useAppStore } from '../../src/store/useAppStore.js';

// Mock the useExplorerData hook
const mockRefresh = vi.fn();
const mockLookup = vi.fn();

const MOCK_DATA = {
  merkleTree: { root: '0x' + 'ab'.repeat(32), leafCount: 42, depth: 20 },
  anonymity: { active: 120, nullified: 30, total: 150 },
  eventCounts: { Deposit: 80, Borrow: 40, Repay: 20, Withdraw: 10 },
  recentEvents: [
    { id: '1', eventType: 'Deposit', commitment: '0x' + 'cc'.repeat(32), nullifier: null, blockNumber: 100, txHash: '0x' + 'dd'.repeat(32) },
    { id: '2', eventType: 'Borrow', commitment: null, nullifier: '0x' + 'ee'.repeat(32), blockNumber: 101, txHash: '0x' + 'ff'.repeat(32) },
  ],
  isLoading: false,
  error: null,
  lastUpdated: new Date(),
  refresh: mockRefresh,
  lookupCommitment: mockLookup,
};

let mockExplorerData = { ...MOCK_DATA };

vi.mock('../../src/hooks/useExplorerData.js', () => ({
  useExplorerData: () => mockExplorerData,
}));

// Lazy import after mock
const { ExplorerPage } = await import('../../src/pages/ExplorerPage.js');

describe('ExplorerPage', () => {
  beforeEach(() => {
    mockExplorerData = { ...MOCK_DATA };
    mockRefresh.mockClear();
    mockLookup.mockClear();
    useAppStore.setState({ currentPage: 'explorer' });
  });

  it('shows loading state', () => {
    mockExplorerData = { ...MOCK_DATA, merkleTree: null, isLoading: true };
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('explorer-loading')).toBeDefined();
  });

  it('shows error state with retry button', () => {
    mockExplorerData = { ...MOCK_DATA, merkleTree: null, error: 'Network error', isLoading: false };
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('explorer-error')).toBeDefined();
    fireEvent.click(screen.getByTestId('explorer-retry'));
    expect(mockRefresh).toHaveBeenCalled();
  });

  it('renders Merkle tree stats', () => {
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('merkle-card')).toBeDefined();
    expect(screen.getByTestId('merkle-root')).toBeDefined();
    expect(screen.getByTestId('merkle-leaves').textContent).toContain('42');
    expect(screen.getByTestId('merkle-depth').textContent).toBe('20');
  });

  it('renders fill progress bar', () => {
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('tree-fill-bar')).toBeDefined();
  });

  it('renders anonymity set stats', () => {
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('anonymity-card')).toBeDefined();
    expect(screen.getByTestId('anon-active').textContent).toBe('120');
    expect(screen.getByTestId('anon-nullified').textContent).toBe('30');
    expect(screen.getByTestId('anon-total').textContent).toBe('150');
  });

  it('shows Strong anonymity badge when active >= 100', () => {
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('anon-strength').textContent).toBe('anonymitySet.strong');
  });

  it('shows Moderate anonymity badge when active 10-99', () => {
    mockExplorerData = { ...MOCK_DATA, anonymity: { active: 50, nullified: 10, total: 60 } };
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('anon-strength').textContent).toBe('anonymitySet.moderate');
  });

  it('shows Weak anonymity badge when active < 10', () => {
    mockExplorerData = { ...MOCK_DATA, anonymity: { active: 3, nullified: 1, total: 4 } };
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('anon-strength').textContent).toBe('anonymitySet.weak');
  });

  it('renders protocol activity bars', () => {
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('activity-card')).toBeDefined();
    expect(screen.getByTestId('activity-row-Deposit')).toBeDefined();
    expect(screen.getByTestId('activity-row-Borrow')).toBeDefined();
  });

  it('renders events table', () => {
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('events-table')).toBeDefined();
  });

  it('renders commitment lookup', () => {
    renderWithProviders(<ExplorerPage />);
    expect(screen.getByTestId('commitment-lookup')).toBeDefined();
  });

  it('commitment lookup search returns result', async () => {
    const mockResult = {
      commitment: '0x' + 'aa'.repeat(32),
      status: 'active',
      blockNumber: 42,
      txHash: '0x' + 'bb'.repeat(32),
      hasEncryptedData: true,
      storageMode: 'onchain',
      keyVersion: 1,
    };
    mockLookup.mockResolvedValue(mockResult);

    renderWithProviders(<ExplorerPage />);

    const input = screen.getByTestId('commitment-input');
    fireEvent.change(input, { target: { value: '0x' + 'aa'.repeat(32) } });
    fireEvent.click(screen.getByTestId('commitment-search-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('commitment-result')).toBeDefined();
    });
  });

  it('commitment lookup shows not found', async () => {
    mockLookup.mockResolvedValue(null);

    renderWithProviders(<ExplorerPage />);

    const input = screen.getByTestId('commitment-input');
    fireEvent.change(input, { target: { value: '0xdeadbeef' } });
    fireEvent.click(screen.getByTestId('commitment-search-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('commitment-not-found')).toBeDefined();
    });
  });

  it('refresh button calls refresh', () => {
    renderWithProviders(<ExplorerPage />);
    fireEvent.click(screen.getByTestId('explorer-refresh'));
    expect(mockRefresh).toHaveBeenCalled();
  });
});
