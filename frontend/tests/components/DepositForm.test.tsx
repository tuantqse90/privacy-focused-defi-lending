import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { DepositForm } from '../../src/components/DepositForm.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('DepositForm', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '0xabc123', currentPage: 'deposit', txHistory: [] });
  });

  it('renders form inputs', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-form')).toBeDefined();
      expect(screen.getByTestId('deposit-amount')).toBeDefined();
      expect(screen.getByTestId('deposit-asset')).toBeDefined();
      expect(screen.getByTestId('deposit-protocol')).toBeDefined();
    });
  });

  it('validates empty amount', async () => {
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

  it('submits successfully', async () => {
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-amount')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('deposit-amount'), { target: { value: '1.0' } });
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('tx-status')).toBeDefined();
    });
  });

  it('shows error when not connected', async () => {
    useAppStore.setState({ secretKey: '' });
    renderWithProviders(<DepositForm />);
    await waitFor(() => {
      expect(screen.getByTestId('deposit-submit')).toBeDefined();
    });

    fireEvent.change(screen.getByTestId('deposit-amount'), { target: { value: '1.0' } });
    fireEvent.click(screen.getByTestId('deposit-submit'));

    await waitFor(() => {
      expect(screen.getByTestId('validation-error').textContent).toContain('connect');
    });
  });

  it('shows spinner in button when depositing', async () => {
    // Make deposit hang so we can observe loading state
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
      expect(screen.getByTestId('spinner')).toBeDefined();
    });

    PrivacyClient.prototype.deposit = origDeposit;
  });
});
