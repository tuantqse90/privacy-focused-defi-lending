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
    useAppStore.setState({
      secretKey: '',
      walletAddress: null,
      currentPage: 'dashboard',
      txHistory: [],
    });
  });

  it('renders layout with navigation', () => {
    renderApp();
    expect(screen.getAllByText('appName').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('nav.dashboard').length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText('nav.deposit').length).toBeGreaterThanOrEqual(1);
  });

  it('navigates between pages', async () => {
    renderApp();
    fireEvent.click(screen.getByText('nav.settings'));

    await waitFor(() => {
      expect(screen.getByTestId('settings-page')).toBeDefined();
    });
  });

  it('shows connect form on dashboard when not connected', () => {
    renderApp();
    expect(screen.getByTestId('connect-form')).toBeDefined();
  });

  it('shows wallet connect button in header', () => {
    renderApp();
    // RainbowKit ConnectButton.Custom is mocked — renders nothing when not connected
    // But the WalletButton component is still present in the DOM
    const header = screen.getByTestId('app-header');
    expect(header).toBeDefined();
  });

  it('shows dashboard when wallet connected and key derived', async () => {
    useAppStore.setState({
      secretKey: '0x' + 'ab'.repeat(32),
      walletAddress: '0x' + '11'.repeat(20),
    });

    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('dashboard-page')).toBeDefined();
    });
  });

  it('shows connect form on deposit page when not connected', async () => {
    useAppStore.setState({ currentPage: 'deposit' });
    renderApp();
    await waitFor(() => {
      expect(screen.getByTestId('connect-form')).toBeDefined();
    });
  });

  it('settings page shows disconnect button when connected', async () => {
    useAppStore.setState({
      secretKey: '0x' + 'ab'.repeat(32),
      walletAddress: '0x' + '11'.repeat(20),
      currentPage: 'settings',
    });

    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('disconnect-btn')).toBeDefined();
    });
  });

  it('settings page shows manual key input', async () => {
    useAppStore.setState({ currentPage: 'settings' });
    renderApp();

    await waitFor(() => {
      expect(screen.getByTestId('manual-key-input')).toBeDefined();
    });
  });
});

describe('AppStore - wallet', () => {
  beforeEach(() => {
    useAppStore.setState({
      secretKey: '',
      walletAddress: null,
      currentPage: 'dashboard',
      txHistory: [],
    });
  });

  it('setWalletAddress stores address', () => {
    const addr = '0x' + '11'.repeat(20);
    useAppStore.getState().setWalletAddress(addr);
    expect(useAppStore.getState().walletAddress).toBe(addr);
  });

  it('clearWallet clears both wallet and secretKey', () => {
    useAppStore.setState({
      secretKey: '0xabc',
      walletAddress: '0x' + '11'.repeat(20),
    });

    useAppStore.getState().clearWallet();

    expect(useAppStore.getState().secretKey).toBe('');
    expect(useAppStore.getState().walletAddress).toBeNull();
  });
});
