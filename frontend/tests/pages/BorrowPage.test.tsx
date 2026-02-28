import '../../tests/setup.js';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { BorrowPage } from '../../src/pages/BorrowPage.js';
import { useAppStore } from '../../src/store/useAppStore.js';

const CONNECTED_STATE = {
  secretKey: '0xabc',
  walletAddress: '0x' + '11'.repeat(20),
};

describe('BorrowPage', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', walletAddress: null, currentPage: 'borrow', txHistory: [], lastSyncedBlock: 0 });
  });

  it('shows connect form when not connected', () => {
    renderWithProviders(<BorrowPage />);
    expect(screen.getByTestId('connect-form')).toBeDefined();
  });

  it('shows borrow page when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<BorrowPage />);

    await waitFor(() => {
      expect(screen.getByTestId('borrow-page')).toBeDefined();
    });
  });

  it('renders borrow heading when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<BorrowPage />);

    await waitFor(() => {
      expect(screen.getByTestId('borrow-page').querySelector('h2')?.textContent).toBe('Borrow');
    });
  });
});
