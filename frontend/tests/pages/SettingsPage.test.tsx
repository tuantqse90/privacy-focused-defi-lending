import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { useDisconnect } from 'wagmi';
import { renderWithProviders } from '../helpers.js';
import { SettingsPage } from '../../src/pages/SettingsPage.js';
import { useAppStore } from '../../src/store/useAppStore.js';

const CONNECTED_STATE = {
  secretKey: '0xabc',
  walletAddress: '0x' + '11'.repeat(20),
};

describe('SettingsPage', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '', walletAddress: null, currentPage: 'settings', txHistory: [], lastSyncedBlock: 0 });
  });

  it('shows settings page', () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByTestId('settings-page')).toBeDefined();
  });

  it('shows not connected when disconnected', () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText('wallet.notConnected')).toBeDefined();
  });

  it('shows wallet address when connected', () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<SettingsPage />);
    expect(screen.getByText(CONNECTED_STATE.walletAddress)).toBeDefined();
  });

  it('shows disconnect button when connected', () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<SettingsPage />);
    expect(screen.getByTestId('disconnect-btn')).toBeDefined();
  });

  it('calls disconnect on button click', () => {
    const mockDisconnect = vi.fn();
    vi.mocked(useDisconnect).mockReturnValue({ disconnect: mockDisconnect } as any);
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<SettingsPage />);

    fireEvent.click(screen.getByTestId('disconnect-btn'));
    expect(mockDisconnect).toHaveBeenCalled();
  });

  it('shows config display', () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByTestId('config-display')).toBeDefined();
  });

  it('shows no tx history message', () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByTestId('no-tx-history')).toBeDefined();
  });

  it('shows tx history when present', () => {
    useAppStore.setState({
      ...CONNECTED_STATE,
      txHistory: [
        { type: 'deposit', txHash: '0xabc', timestamp: Date.now(), status: 'confirmed' },
      ],
    });
    renderWithProviders(<SettingsPage />);
    expect(screen.getByTestId('tx-history')).toBeDefined();
  });

  it('validates empty manual key', () => {
    renderWithProviders(<SettingsPage />);
    fireEvent.click(screen.getByTestId('manual-key-btn'));
    expect(screen.getByTestId('manual-key-error').textContent).toContain('required');
  });

  it('validates invalid hex key', () => {
    renderWithProviders(<SettingsPage />);
    fireEvent.change(screen.getByTestId('manual-key-input'), { target: { value: 'not-hex' } });
    fireEvent.click(screen.getByTestId('manual-key-btn'));
    expect(screen.getByTestId('manual-key-error').textContent).toContain('manualKey.invalidHex');
  });

  it('accepts valid hex key', () => {
    renderWithProviders(<SettingsPage />);
    fireEvent.change(screen.getByTestId('manual-key-input'), { target: { value: '0xdeadbeef' } });
    fireEvent.click(screen.getByTestId('manual-key-btn'));
    expect(useAppStore.getState().secretKey).toBe('0xdeadbeef');
  });

  it('shows view key export button', () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<SettingsPage />);
    expect(screen.getByTestId('export-viewkey-btn')).toBeDefined();
  });

  it('exports view key and shows result', () => {
    useAppStore.setState(CONNECTED_STATE);
    renderWithProviders(<SettingsPage />);
    fireEvent.click(screen.getByTestId('export-viewkey-btn'));
    expect(screen.getByTestId('viewkey-export')).toBeDefined();
    expect(screen.getByTestId('copy-viewkey-btn')).toBeDefined();
  });

  it('shows backup and restore buttons', () => {
    renderWithProviders(<SettingsPage />);
    expect(screen.getByTestId('backup-btn')).toBeDefined();
    expect(screen.getByTestId('restore-btn')).toBeDefined();
  });

  it('validates empty backup password', () => {
    renderWithProviders(<SettingsPage />);
    fireEvent.click(screen.getByTestId('backup-btn'));
    expect(screen.getByTestId('backup-status').textContent).toContain('backup.passwordRequired');
  });
});
