import '../../tests/setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { DepositPage } from '../../src/pages/DepositPage.js';
import { useAppStore } from '../../src/store/useAppStore.js';

const CONNECTED_STATE = {
  secretKey: '0xabc',
  walletAddress: '0x' + '11'.repeat(20),
};

describe('DepositPage', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', walletAddress: null, currentPage: 'deposit', txHistory: [], lastSyncedBlock: 0 });
  });

  it('shows connect form when not connected', () => {
    renderWithProviders(<DepositPage />);
    expect(screen.getByTestId('connect-form')).toBeDefined();
  });

  it('shows deposit page when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DepositPage />);

    await waitFor(() => {
      expect(screen.getByTestId('deposit-page')).toBeDefined();
    });
  });

  it('renders deposit form when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DepositPage />);

    await waitFor(() => {
      expect(screen.getByText('Deposit')).toBeDefined();
    });
  });
});
