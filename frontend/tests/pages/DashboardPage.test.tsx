import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { DashboardPage } from '../../src/pages/DashboardPage.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('DashboardPage', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', currentPage: 'dashboard', txHistory: [] });
  });

  it('shows connect form when not connected', () => {
    renderWithProviders(<DashboardPage />);
    expect(screen.getByTestId('secret-key-input')).toBeDefined();
  });

  it('shows dashboard when connected', async () => {
    useAppStore.setState({ secretKey: '0xabc' });
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-page')).toBeDefined();
    });
  });

  it('shows notes summary', async () => {
    useAppStore.setState({ secretKey: '0xabc' });
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('total-notes')).toBeDefined();
      expect(screen.getByTestId('total-collateral')).toBeDefined();
      expect(screen.getByTestId('total-debt')).toBeDefined();
    });
  });

  it('shows empty state for no notes', async () => {
    useAppStore.setState({ secretKey: '0xabc' });
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('notes-empty')).toBeDefined();
    });
  });
});
