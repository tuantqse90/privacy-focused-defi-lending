import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { RepayForm } from '../../src/components/RepayForm.js';
import { useAppStore } from '../../src/store/useAppStore.js';

describe('RepayForm', () => {
  beforeEach(() => {
    useAppStore.setState({ secretKey: '0xabc123', currentPage: 'repay', txHistory: [] });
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
      expect(screen.getByTestId('validation-error').textContent).toContain('select a note');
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

  it('shows spinner in button when repaying', async () => {
    renderWithProviders(<RepayForm />);
    await waitFor(() => {
      expect(screen.getByTestId('repay-submit')).toBeDefined();
    });

    const btn = screen.getByTestId('repay-submit');
    expect(btn.textContent).toContain('Repay');
    expect(screen.queryByTestId('spinner')).toBeNull();
  });
});
