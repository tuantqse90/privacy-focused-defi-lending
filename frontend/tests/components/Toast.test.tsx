import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import React from 'react';
import { ToastProvider, useToast } from '../../src/context/ToastContext.js';

function ToastTrigger({ message, variant, txHash }: { message: string; variant?: 'success' | 'error' | 'info'; txHash?: string }) {
  const { showToast } = useToast();
  return <button data-testid="trigger" onClick={() => showToast(message, variant, txHash ? { txHash } : undefined)}>Show</button>;
}

function renderWithToast(ui: React.ReactElement) {
  return render(<ToastProvider>{ui}</ToastProvider>);
}

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders a toast on trigger', () => {
    renderWithToast(<ToastTrigger message="Hello" />);
    fireEvent.click(screen.getByTestId('trigger'));
    expect(screen.getByTestId('toast')).toBeDefined();
    expect(screen.getByText('Hello')).toBeDefined();
  });

  it('applies variant class', () => {
    renderWithToast(<ToastTrigger message="Error!" variant="error" />);
    fireEvent.click(screen.getByTestId('trigger'));
    const toast = screen.getByTestId('toast');
    expect(toast.getAttribute('data-variant')).toBe('error');
  });

  it('dismisses on button click', () => {
    renderWithToast(<ToastTrigger message="Dismiss me" />);
    fireEvent.click(screen.getByTestId('trigger'));
    expect(screen.getByTestId('toast')).toBeDefined();
    fireEvent.click(screen.getByTestId('toast-dismiss'));
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('auto-dismisses after 4 seconds', () => {
    renderWithToast(<ToastTrigger message="Auto dismiss" />);
    fireEvent.click(screen.getByTestId('trigger'));
    expect(screen.getByTestId('toast')).toBeDefined();
    act(() => {
      vi.advanceTimersByTime(4100);
    });
    expect(screen.queryByTestId('toast')).toBeNull();
  });

  it('renders multiple toasts', () => {
    renderWithToast(<ToastTrigger message="Toast" />);
    fireEvent.click(screen.getByTestId('trigger'));
    fireEvent.click(screen.getByTestId('trigger'));
    const toasts = screen.getAllByTestId('toast');
    expect(toasts.length).toBe(2);
  });

  it('renders tx hash link when txHash provided', () => {
    renderWithToast(<ToastTrigger message="Confirmed" variant="success" txHash="0xabc123" />);
    fireEvent.click(screen.getByTestId('trigger'));
    const link = screen.getByTestId('toast-tx-link');
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('https://explorer.monad.xyz/tx/0xabc123');
    expect(link.getAttribute('target')).toBe('_blank');
  });

  it('does not render tx link when no txHash', () => {
    renderWithToast(<ToastTrigger message="No hash" variant="success" />);
    fireEvent.click(screen.getByTestId('trigger'));
    expect(screen.queryByTestId('toast-tx-link')).toBeNull();
  });

  it('tx link text contains "View tx"', () => {
    renderWithToast(<ToastTrigger message="Done" variant="success" txHash="0xdef456" />);
    fireEvent.click(screen.getByTestId('trigger'));
    const link = screen.getByTestId('toast-tx-link');
    expect(link.textContent).toContain('View tx');
  });
});
