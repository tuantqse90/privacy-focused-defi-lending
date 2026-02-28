import '../../tests/setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { RepayPage } from '../../src/pages/RepayPage.js';
import { useAppStore } from '../../src/store/useAppStore.js';

const CONNECTED_STATE = {
  secretKey: '0xabc',
  walletAddress: '0x' + '11'.repeat(20),
};

describe('RepayPage', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', walletAddress: null, currentPage: 'repay', txHistory: [], lastSyncedBlock: 0 });
  });

  it('shows connect form when not connected', () => {
    renderWithProviders(<RepayPage />);
    expect(screen.getByTestId('connect-form')).toBeDefined();
  });

  it('shows repay page when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<RepayPage />);

    await waitFor(() => {
      expect(screen.getByTestId('repay-page')).toBeDefined();
    });
  });

  it('renders repay form when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<RepayPage />);

    await waitFor(() => {
      expect(screen.getByText('Repay')).toBeDefined();
    });
  });
});
