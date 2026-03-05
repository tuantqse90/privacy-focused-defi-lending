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
    useAppStore.setState({
      secretKey: '', walletAddress: null, currentPage: 'dashboard',
      txHistory: [], lastSyncedBlock: 0,
      onboardingCompleted: {}, seenFeatures: {},
    });
  });

  it('shows landing page when not connected', () => {
    renderWithProviders(<DashboardPage />);
    expect(screen.getByTestId('landing-page')).toBeDefined();
  });

  it('shows dashboard when connected', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-page')).toBeDefined();
    });
  });

  it('shows empty dashboard when no active notes', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('empty-dashboard')).toBeDefined();
      expect(screen.getByTestId('first-deposit-btn')).toBeDefined();
    });
  });

  it('navigates to deposit page from empty dashboard CTA', async () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<DashboardPage />);

    await waitFor(() => {
      expect(screen.getByTestId('first-deposit-btn')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('first-deposit-btn'));
    expect(useAppStore.getState().currentPage).toBe('deposit');
  });
});
