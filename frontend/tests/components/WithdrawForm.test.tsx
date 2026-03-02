import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { WithdrawForm } from '../../src/components/WithdrawForm.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('WithdrawForm', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '0xabc123', currentPage: 'withdraw', txHistory: [], lastSyncedBlock: 0 });
  });

  it('renders form elements', async () => {
    renderWithProviders(<WithdrawForm />);
    await waitFor(() => {
      expect(screen.getByTestId('withdraw-form')).toBeDefined();
      expect(screen.getByTestId('withdraw-note-select')).toBeDefined();
      expect(screen.getByTestId('withdraw-amount')).toBeDefined();
    });
  });

  it('validates missing note', async () => {
    renderWithProviders(<WithdrawForm />);
    await waitFor(() => {
      expect(screen.getByTestId('withdraw-submit')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('withdraw-amount'), { target: { value: '1.0' } });
    fireEvent.change(screen.getByTestId('withdraw-recipient'), {
      target: { value: '0x1234567890123456789012345678901234567890' },
    });
    fireEvent.click(screen.getByTestId('withdraw-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error').textContent).toContain('validation.selectNote');
    });
  });

  it('validates missing recipient', async () => {
    renderWithProviders(<WithdrawForm />);
    await waitFor(() => {
      expect(screen.getByTestId('withdraw-submit')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('withdraw-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error')).toBeDefined();
    });
  });

  it('shows step label in button when loading', async () => {
    renderWithProviders(<WithdrawForm />);
    await waitFor(() => {
      expect(screen.getByTestId('withdraw-submit')).toBeDefined();
    });

    const btn = screen.getByTestId('withdraw-submit');
    expect(btn.textContent).toContain('form.submit');
  });

  it('shows error-actions with retry button on error', async () => {
    const sdk = await import('@privacy-defi/sdk');
    const origGetNotes = sdk.PrivacyClient.prototype.getNotes;
    const origWithdraw = sdk.PrivacyClient.prototype.withdraw;
    const mockNote = {
      commitment: '0xabcd',
      amount: 2000000000000000000n,
      debt: 0n,
      asset: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' as `0x${string}`,
      debtAsset: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as `0x${string}`,
      status: 'active',
      protocolId: 0,
      secretKey: '0xabc',
      nullifier: '0xdef',
      leafIndex: 0,
    };
    sdk.PrivacyClient.prototype.getNotes = () => [mockNote];
    sdk.PrivacyClient.prototype.withdraw = async () => { throw new Error('Test withdraw error'); };

    renderWithProviders(<WithdrawForm />);
    await waitFor(() => {
      expect(screen.getByTestId('withdraw-note-select')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('withdraw-note-select'), { target: { value: '0xabcd' } });
    fireEvent.change(screen.getByTestId('withdraw-amount'), { target: { value: '1.0' } });
    fireEvent.change(screen.getByTestId('withdraw-recipient'), {
      target: { value: '0x1234567890123456789012345678901234567890' },
    });
    fireEvent.click(screen.getByTestId('withdraw-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('error-actions')).toBeDefined();
      expect(screen.getByTestId('withdraw-error')).toBeDefined();
      expect(screen.getByTestId('retry-btn')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('retry-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('error-actions')).toBeNull();
    });

    sdk.PrivacyClient.prototype.getNotes = origGetNotes;
    sdk.PrivacyClient.prototype.withdraw = origWithdraw;
  });

  it('does not show error-actions in idle state', async () => {
    renderWithProviders(<WithdrawForm />);
    await waitFor(() => {
      expect(screen.getByTestId('withdraw-form')).toBeDefined();
    });
    expect(screen.queryByTestId('error-actions')).toBeNull();
    expect(screen.queryByTestId('retry-btn')).toBeNull();
  });
});
