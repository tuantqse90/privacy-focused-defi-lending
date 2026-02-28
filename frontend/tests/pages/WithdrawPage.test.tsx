import '../../tests/setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { WithdrawPage } from '../../src/pages/WithdrawPage.js';
import { useAppStore } from '../../src/store/useAppStore.js';

const CONNECTED_STATE = {
  secretKey: '0xabc',
  walletAddress: '0x' + '11'.repeat(20),
};

describe('WithdrawPage', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', walletAddress: null, currentPage: 'withdraw', txHistory: [], lastSyncedBlock: 0 });
  });

  it('shows connect form when not connected', () => {
    renderWithProviders(<WithdrawPage />);
    expect(screen.getByTestId('connect-form')).toBeDefined();
  });

  it('shows withdraw page when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<WithdrawPage />);

    await waitFor(() => {
      expect(screen.getByTestId('withdraw-page')).toBeDefined();
    });
  });

  it('renders withdraw form when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<WithdrawPage />);

    await waitFor(() => {
      expect(screen.getByText('Withdraw')).toBeDefined();
    });
  });
});
