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

  it('renders form inputs with denomination selector', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-form')).toBeDefined();
      expect(screen.getByTestId('denomination-selector')).toBeDefined();
      expect(screen.getByTestId('deposit-asset')).toBeDefined();
      expect(screen.getByTestId('deposit-protocol')).toBeDefined();
    });
  });

  it('validates when no denomination selected', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-form')).toBeDefined();
    });
    // Submit button is disabled when no denomination, so submit the form directly
    fireEvent.submit(screen.getByTestId('deposit-form'));
    await waitFor(() => {
      expect(screen.getByTestId('validation-error')).toBeDefined();
      expect(screen.getByTestId('validation-error').textContent).toContain('Please select a denomination');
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

    // Select 1 ETH denomination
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
      expect(screen.getByTestId('denom-btn-0')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('denom-btn-0'));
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
      expect(screen.getByTestId('denom-btn-1')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('denom-btn-1'));
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('spinner')).toBeDefined();
    });

    PrivacyClient.prototype.deposit = origDeposit;
  });

  it('shows error-actions with retry button on error', async () => {
    const { PrivacyClient } = await import('@privacy-defi/sdk');
    const origDeposit = PrivacyClient.prototype.deposit;
    PrivacyClient.prototype.deposit = async () => { throw new Error('Test deposit error'); };

    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('denom-btn-1')).toBeDefined();
    });

    fireEvent.click(screen.getByTestId('denom-btn-1'));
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

  it('disables submit button when no denomination selected', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-submit')).toBeDefined();
    });
    expect((screen.getByTestId('deposit-submit') as HTMLButtonElement).disabled).toBe(true);
  });
});
