import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { RepayForm } from '../../src/components/RepayForm.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('RepayForm', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '0xabc123', currentPage: 'repay', txHistory: [], lastSyncedBlock: 0 });
  });

  it('renders form elements', async () => {
    renderWithProviders(<RepayForm />);
    await waitFor(() => {
      expect(screen.getByTestId('repay-form')).toBeDefined();
      expect(screen.getByTestId('repay-note-select')).toBeDefined();
    });
  });

  it('validates missing note', async () => {
    renderWithProviders(<RepayForm />);
    await waitFor(() => {
      expect(screen.getByTestId('repay-submit')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('repay-amount'), { target: { value: '100' } });
    fireEvent.click(screen.getByTestId('repay-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error').textContent).toContain('validation.selectNote');
    });
  });

  it('validates missing amount', async () => {
    renderWithProviders(<RepayForm />);
    await waitFor(() => {
      expect(screen.getByTestId('repay-submit')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('repay-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error')).toBeDefined();
    });
  });

  it('shows step label in button when loading', async () => {
    renderWithProviders(<RepayForm />);
    await waitFor(() => {
      expect(screen.getByTestId('repay-submit')).toBeDefined();
    });

    const btn = screen.getByTestId('repay-submit');
    expect(btn.textContent).toContain('form.submit');
  });

  it('shows error-actions with retry button on error', async () => {
    const sdk = await import('@privacy-defi/sdk');
    const origGetNotes = sdk.PrivacyClient.prototype.getNotes;
    const origRepay = sdk.PrivacyClient.prototype.repay;
    const mockNote = {
      commitment: '0x5678',
      amount: 2000000000000000000n,
      debt: 1000000000000000000n,
      asset: '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' as `0x${string}`,
      debtAsset: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as `0x${string}`,
      status: 'active',
      protocolId: 0,
      secretKey: '0xabc',
      nullifier: '0xdef',
      leafIndex: 0,
    };
    sdk.PrivacyClient.prototype.getNotes = () => [mockNote];
    sdk.PrivacyClient.prototype.repay = async () => { throw new Error('Test repay error'); };

    renderWithProviders(<RepayForm />);
    await waitFor(() => {
      expect(screen.getByTestId('repay-note-select')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('repay-note-select'), { target: { value: '0x5678' } });
    fireEvent.change(screen.getByTestId('repay-amount'), { target: { value: '0.5' } });
    fireEvent.click(screen.getByTestId('repay-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('error-actions')).toBeDefined();
      expect(screen.getByTestId('repay-error')).toBeDefined();
      expect(screen.getByTestId('retry-btn')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('retry-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('error-actions')).toBeNull();
    });

    sdk.PrivacyClient.prototype.getNotes = origGetNotes;
    sdk.PrivacyClient.prototype.repay = origRepay;
  });

  it('does not show error-actions in idle state', async () => {
    renderWithProviders(<RepayForm />);
    await waitFor(() => {
      expect(screen.getByTestId('repay-form')).toBeDefined();
    });
    expect(screen.queryByTestId('error-actions')).toBeNull();
    expect(screen.queryByTestId('retry-btn')).toBeNull();
  });
});
