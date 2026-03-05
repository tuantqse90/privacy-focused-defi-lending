import '../../tests/setup.js';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import { renderWithProviders } from '../helpers.js';
import { TxHistoryList } from '../../src/components/TxHistoryList.js';
import type { TxHistoryEntry } from '../../src/store/useAppStore.js';

function makeEntries(count: number, type = 'deposit'): TxHistoryEntry[] {
  return Array.from({ length: count }, (_, i) => ({
    type,
    txHash: `0x${'0'.repeat(63)}${(i + 1).toString(16)}`,
    timestamp: Date.now() - i * 60_000,
    status: 'confirmed' as const,
  }));
}

describe('TxHistoryList', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-03-04T12:00:00Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders empty state when no entries', () => {
    renderWithProviders(<TxHistoryList entries={[]} />);
    expect(screen.getByText('txHistory.noTransactions')).toBeDefined();
  });

  it('renders rows for entries', () => {
    renderWithProviders(<TxHistoryList entries={makeEntries(3)} />);
    expect(screen.getAllByTestId('tx-history-row').length).toBe(3);
  });

  it('renders clickable tx hash links', () => {
    renderWithProviders(<TxHistoryList entries={makeEntries(1)} />);
    const link = screen.getByTestId('tx-hash-link');
    expect(link.tagName).toBe('A');
    expect(link.getAttribute('href')).toContain('explorer.monad.xyz/tx/');
  });

  it('renders status badges', () => {
    renderWithProviders(<TxHistoryList entries={makeEntries(1)} />);
    expect(screen.getByTestId('tx-status-badge')).toBeDefined();
    expect(screen.getByTestId('tx-status-badge').textContent).toContain('confirmed');
  });

  it('renders relative timestamps', () => {
    renderWithProviders(<TxHistoryList entries={makeEntries(1)} />);
    expect(screen.getByTestId('tx-time').textContent).toBe('just now');
  });

  it('paginates when more than 10 entries', () => {
    renderWithProviders(<TxHistoryList entries={makeEntries(15)} />);
    expect(screen.getAllByTestId('tx-history-row').length).toBe(10);
    expect(screen.getByTestId('tx-pagination')).toBeDefined();
    expect(screen.getByTestId('tx-page-info').textContent).toBe('1 / 2');

    fireEvent.click(screen.getByTestId('tx-next'));
    expect(screen.getAllByTestId('tx-history-row').length).toBe(5);
    expect(screen.getByTestId('tx-page-info').textContent).toBe('2 / 2');
  });

  it('filters by type', () => {
    const entries = [
      ...makeEntries(3, 'deposit'),
      ...makeEntries(2, 'borrow'),
    ];
    renderWithProviders(<TxHistoryList entries={entries} />);
    expect(screen.getAllByTestId('tx-history-row').length).toBe(5);

    fireEvent.click(screen.getByTestId('filter-borrow'));
    expect(screen.getAllByTestId('tx-history-row').length).toBe(2);

    fireEvent.click(screen.getByTestId('filter-all'));
    expect(screen.getAllByTestId('tx-history-row').length).toBe(5);
  });

  it('resets page when filter changes', () => {
    const entries = makeEntries(15, 'deposit');
    renderWithProviders(<TxHistoryList entries={entries} />);
    fireEvent.click(screen.getByTestId('tx-next'));
    expect(screen.getByTestId('tx-page-info').textContent).toBe('2 / 2');

    fireEvent.click(screen.getByTestId('filter-deposit'));
    expect(screen.getByTestId('tx-page-info').textContent).toBe('1 / 2');
  });
});
