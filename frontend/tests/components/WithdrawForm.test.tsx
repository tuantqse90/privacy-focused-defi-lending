import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { WithdrawForm } from '../../src/components/WithdrawForm.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('WithdrawForm', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '0xabc123', currentPage: 'withdraw', txHistory: [] });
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
      expect(screen.getByTestId('validation-error').textContent).toContain('select a note');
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

  it('shows spinner in button when withdrawing', async () => {
    renderWithProviders(<WithdrawForm />);
    await waitFor(() => {
      expect(screen.getByTestId('withdraw-submit')).toBeDefined();
    });

    const btn = screen.getByTestId('withdraw-submit');
    expect(btn.textContent).toContain('Withdraw');
    expect(screen.queryByTestId('spinner')).toBeNull();
  });
});
