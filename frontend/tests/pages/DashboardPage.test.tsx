import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { useAppStore } from '../../src/store/useAppStore.js';

const CONNECTED_STATE = {
  secretKey: '0xabc',
  walletAddress: '0x' + '11'.repeat(20),
};

describe('DashboardPage', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', walletAddress: null, currentPage: 'dashboard', txHistory: [], lastSyncedBlock: 0 });
  });

  it('shows connect form when not connected', () => {
    renderWithProviders(<DashboardPage />);
    expect(screen.getByTestId('connect-form')).toBeDefined();
  });

  it('shows dashboard when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-page')).toBeDefined();
    });
  });

  it('shows notes summary', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('total-notes')).toBeDefined();
      expect(screen.getByTestId('total-collateral')).toBeDefined();
      expect(screen.getByTestId('total-debt')).toBeDefined();
    });
  });

  it('shows empty state for no notes', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('notes-empty')).toBeDefined();
    });
  });

  it('shows anonymity indicator', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('anonymity-stats')).toBeDefined();
      expect(screen.getByTestId('anonymity-indicator')).toBeDefined();
    });
  });

  it('shows refresh button', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('refresh-notes')).toBeDefined();
    });
  });

  it('shows wallet balance cards', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('wallet-balances')).toBeDefined();
    });
  });

  it('shows transaction history section', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('tx-history-list')).toBeDefined();
    });
  });

  it('shows tx history entries when present', async () => {
    useAppStore.setState({
      ...CONNECTED_STATE,
      txHistory: [
        { type: 'deposit', txHash: '0xabc123', timestamp: Date.now(), status: 'confirmed' },
      ],
    });
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('tx-history-list')).toBeDefined();
      expect(screen.getByTestId('tx-history-row')).toBeDefined();
    });
  });
});
