import '../../tests/setup.js';
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { TxStatus } from '../../src/components/TxStatus.js';

describe('TxStatus', () => {
  it('renders with tx hash and status', () => {
    render(<TxStatus txHash="0xabcdef1234567890abcdef1234567890abcdef1234567890abcdef1234567890" status="confirmed" />);
    expect(screen.getByTestId('tx-status')).toBeDefined();
    expect(screen.getByText('confirmed')).toBeDefined();
  });

  it('applies success style for confirmed', () => {
    render(<TxStatus txHash="0xabc" status="confirmed" />);
    expect(screen.getByTestId('tx-status').className).toContain('monad-success');
  });

  it('applies danger style for failed', () => {
    render(<TxStatus txHash="0xabc" status="failed" />);
    expect(screen.getByTestId('tx-status').className).toContain('monad-danger');
  });

  it('applies warning style for pending', () => {
    render(<TxStatus txHash="0xabc" status="pending" />);
    expect(screen.getByTestId('tx-status').className).toContain('monad-warning');
  });

  it('renders clickable explorer link', () => {
    render(<TxStatus txHash="0xabc123" status="confirmed" />);
    const link = screen.getByTestId('tx-status-link');
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toBe('https://explorer.monad.xyz/tx/0xabc123');
  });
});
