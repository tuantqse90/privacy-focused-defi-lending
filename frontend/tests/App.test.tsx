import '../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { PrivacyProvider } from '@privacy-defi/react';
import { App } from '../src/App.js';
import { useAppStore } from '../src/store/useAppStore.js';

const TEST_CONFIG = {
  rpcUrl: 'http://localhost:8545',
  vaultAddress: '0x5FbDB2315678afecb367f032d93F642f64180aa3' as `0x${string}`,
  positionManagerAddress: '0xe7f1725E7734CE288F8367e1Bb143E90bb3F0512' as `0x${string}`,
};

function renderApp() {
  return render(
    <PrivacyProvider config={TEST_CONFIG}>
      <App />
    </PrivacyProvider>,
  );
}

describe('App', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', currentPage: 'dashboard', txHistory: [] });
  });

  it('renders layout with navigation', () => {
    renderApp();
    expect(screen.getAllByText('ShadowLend').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('Dashboard')).toBeDefined();
    expect(screen.getByText('Deposit')).toBeDefined();
  });

  it('navigates between pages', async () => {
    renderApp();
    fireEvent.click(screen.getByText('Settings'));

    await waitFor(() => {
      expect(screen.getByTestId('settings-page')).toBeDefined();
    });
  });

  it('shows connect form on dashboard when not connected', () => {
    renderApp();
    expect(screen.getByTestId('secret-key-input')).toBeDefined();
  });
});
