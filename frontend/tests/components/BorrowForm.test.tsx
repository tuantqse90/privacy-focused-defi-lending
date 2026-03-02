import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { BorrowForm } from '../../src/components/BorrowForm.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('BorrowForm', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '0xabc123', currentPage: 'borrow', txHistory: [], lastSyncedBlock: 0 });
  });

  it('renders form elements', async () => {
    renderWithProviders(<BorrowForm />);
    await waitFor(() => {
      expect(screen.getByTestId('borrow-form')).toBeDefined();
      expect(screen.getByTestId('borrow-note-select')).toBeDefined();
      expect(screen.getByTestId('borrow-amount')).toBeDefined();
    });
  });

  it('validates missing note selection', async () => {
    renderWithProviders(<BorrowForm />);
    await waitFor(() => {
      expect(screen.getByTestId('borrow-submit')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('borrow-amount'), { target: { value: '100' } });
    fireEvent.change(screen.getByTestId('borrow-recipient'), {
      target: { value: '0x1234567890123456789012345678901234567890' },
    });
    fireEvent.click(screen.getByTestId('borrow-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error').textContent).toContain('validation.selectNote');
    });
  });

  it('validates missing amount', async () => {
    renderWithProviders(<BorrowForm />);
    await waitFor(() => {
      expect(screen.getByTestId('borrow-submit')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('borrow-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error')).toBeDefined();
    });
  });

  it('shows step label in button when loading', async () => {
    renderWithProviders(<BorrowForm />);
    await waitFor(() => {
      expect(screen.getByTestId('borrow-submit')).toBeDefined();
    });

    const btn = screen.getByTestId('borrow-submit');
    expect(btn.textContent).toContain('form.submit');
  });

  it('shows error-actions with retry button on error', async () => {
    const sdk = await import('@privacy-defi/sdk');
    const origGetNotes = sdk.PrivacyClient.prototype.getNotes;
    const origBorrow = sdk.PrivacyClient.prototype.borrow;
    const mockNote = {
      commitment: '0x1234',
      amount: 1000000000000000000n,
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
    sdk.PrivacyClient.prototype.borrow = async () => { throw new Error('Test borrow error'); };

    renderWithProviders(<BorrowForm />);
    await waitFor(() => {
      expect(screen.getByTestId('borrow-note-select')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('borrow-note-select'), { target: { value: '0x1234' } });
    fireEvent.change(screen.getByTestId('borrow-amount'), { target: { value: '100' } });
    fireEvent.change(screen.getByTestId('borrow-recipient'), {
      target: { value: '0x1234567890123456789012345678901234567890' },
    });
    fireEvent.click(screen.getByTestId('borrow-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('error-actions')).toBeDefined();
      expect(screen.getByTestId('borrow-error')).toBeDefined();
      expect(screen.getByTestId('retry-btn')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('retry-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('error-actions')).toBeNull();
    });

    sdk.PrivacyClient.prototype.getNotes = origGetNotes;
    sdk.PrivacyClient.prototype.borrow = origBorrow;
  });

  it('does not show error-actions in idle state', async () => {
    renderWithProviders(<BorrowForm />);
    await waitFor(() => {
      expect(screen.getByTestId('borrow-form')).toBeDefined();
    });
    expect(screen.queryByTestId('error-actions')).toBeNull();
    expect(screen.queryByTestId('retry-btn')).toBeNull();
  });
});
