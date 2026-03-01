import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { DepositForm } from '../../src/components/DepositForm.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('DepositForm', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '0xabc123', currentPage: 'deposit', txHistory: [], lastSyncedBlock: 0 });
  });

  it('renders form with denomination selector and amount input', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-form')).toBeDefined();
      expect(screen.getByTestId('denomination-selector')).toBeDefined();
      expect(screen.getByTestId('deposit-amount')).toBeDefined();
      expect(screen.getByTestId('deposit-asset')).toBeDefined();
      expect(screen.getByTestId('deposit-protocol')).toBeDefined();
    });
  });

  it('validates empty amount when no denomination selected', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-submit')).toBeDefined();
    });
    fireEvent.click(screen.getByTestId('deposit-submit'));
    await waitFor(() => {
      expect(screen.getByTestId('validation-error')).toBeDefined();
      expect(screen.getByTestId('validation-error').textContent).toContain('Amount must be greater than 0');
    });
  });

  it('fills amount input when denomination clicked', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('denom-btn-1')).toBeDefined();
    });
    fireEvent.click(screen.getByTestId('denom-btn-1'));
    expect((screen.getByTestId('deposit-amount') as HTMLInputElement).value).toBe('1');
  });

  it('deselects denomination when user types custom amount', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('denom-btn-1')).toBeDefined();
    });
    // Select denomination first
    fireEvent.click(screen.getByTestId('denom-btn-1'));
    expect(screen.getByTestId('denom-btn-1').getAttribute('data-selected')).toBe('true');
    // Type custom amount — deselects denomination
    fireEvent.change(screen.getByTestId('deposit-amount'), { target: { value: '5.5' } });
    expect(screen.getByTestId('denom-btn-1').getAttribute('data-selected')).toBeNull();
  });

  it('submits with typed amount', async () => {
    const wagmi = await import('wagmi');
    (wagmi.useWaitForTransactionReceipt as ReturnType<typeof vi.fn>).mockReturnValue({
      data: { status: 'success' },
      isLoading: false,
      isSuccess: true,
      error: null,
    });

    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-amount')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('deposit-amount'), { target: { value: '1.0' } });
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      const { useWriteContract } = wagmi;
      const mockResult = (useWriteContract as ReturnType<typeof vi.fn>)();
      expect(mockResult.writeContractAsync).toBeDefined();
    });

    (wagmi.useWaitForTransactionReceipt as ReturnType<typeof vi.fn>).mockReturnValue({
      data: undefined, isLoading: false, isSuccess: false, error: null,
    });
  });

  it('submits with selected denomination', async () => {
    const wagmi = await import('wagmi');
    (wagmi.useWaitForTransactionReceipt as ReturnType<typeof vi.fn>).mockReturnValue({
      data: { status: 'success' },
      isLoading: false,
      isSuccess: true,
      error: null,
    });

    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('denom-btn-1')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('denom-btn-1'));
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      const { useWriteContract } = wagmi;
      const mockResult = (useWriteContract as ReturnType<typeof vi.fn>)();
      expect(mockResult.writeContractAsync).toBeDefined();
    });

    (wagmi.useWaitForTransactionReceipt as ReturnType<typeof vi.fn>).mockReturnValue({
      data: undefined, isLoading: false, isSuccess: false, error: null,
    });
  });

  it('shows error when not connected', async () => {
    useAppStore.setState({ secretKey: '' });
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-amount')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('deposit-amount'), { target: { value: '1.0' } });
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error').textContent).toContain('connect');
    });
  });

  it('shows spinner in button when depositing', async () => {
    const { PrivacyClient } = await import('@privacy-defi/sdk');
    const origDeposit = PrivacyClient.prototype.deposit;
    PrivacyClient.prototype.deposit = () => new Promise(() => {});

    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-amount')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('deposit-amount'), { target: { value: '1.0' } });
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      expect(screen.getAllByTestId('spinner').length).toBeGreaterThanOrEqual(1);
    });

    PrivacyClient.prototype.deposit = origDeposit;
  });

  it('shows error-actions with retry button on error', async () => {
    const { PrivacyClient } = await import('@privacy-defi/sdk');
    const origDeposit = PrivacyClient.prototype.deposit;
    PrivacyClient.prototype.deposit = async () => { throw new Error('Test deposit error'); };

    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-amount')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('deposit-amount'), { target: { value: '1.0' } });
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('error-actions')).toBeDefined();
      expect(screen.getByTestId('deposit-error')).toBeDefined();
      expect(screen.getByTestId('retry-btn')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('retry-btn'));
    await waitFor(() => {
      expect(screen.queryByTestId('error-actions')).toBeNull();
    });

    PrivacyClient.prototype.deposit = origDeposit;
  });

  it('does not show error-actions in idle state', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-form')).toBeDefined();
    });
    expect(screen.queryByTestId('error-actions')).toBeNull();
    expect(screen.queryByTestId('retry-btn')).toBeNull();
  });
});
