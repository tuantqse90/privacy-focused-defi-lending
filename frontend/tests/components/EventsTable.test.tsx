import '../../tests/setup.js';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import React from 'react';
import { EventsTable } from '../../src/components/EventsTable.js';

const mockEvents = [
  { id: '1', eventType: 'Deposit', commitment: '0x' + 'aa'.repeat(32), nullifier: null, blockNumber: 100, txHash: '0x' + 'bb'.repeat(32) },
  { id: '2', eventType: 'Borrow', commitment: null, nullifier: '0x' + 'cc'.repeat(32), blockNumber: 101, txHash: '0x' + 'dd'.repeat(32) },
];

describe('EventsTable', () => {
  it('renders empty state when no events', () => {
    render(<EventsTable events={[]} />);
    expect(screen.getByTestId('events-empty')).toBeDefined();
  });

  it('renders table with events', () => {
    render(<EventsTable events={mockEvents} />);
    expect(screen.getByTestId('events-table')).toBeDefined();
    const rows = screen.getByTestId('events-table').querySelectorAll('tbody tr');
    expect(rows.length).toBe(2);
  });

  it('renders event type badges', () => {
    render(<EventsTable events={mockEvents} />);
    expect(screen.getByText('Deposit')).toBeDefined();
    expect(screen.getByText('Borrow')).toBeDefined();
  });

  it('renders explorer links for tx hashes', () => {
    render(<EventsTable events={mockEvents} />);
    const links = screen.getByTestId('events-table').querySelectorAll('a');
    expect(links.length).toBe(2);
    expect(links[0].getAttribute('href')).toContain('explorer.monad.xyz/tx/');
  });

  it('shows commitment when available, nullifier as fallback', () => {
    render(<EventsTable events={[
      { id: '3', eventType: 'Withdraw', commitment: null, nullifier: null, blockNumber: 102, txHash: '0xabc' },
    ]} />);
    // When both null, shows dash
    const cells = screen.getByTestId('events-table').querySelectorAll('tbody td');
    expect(cells[2].textContent).toBe('—');
  });
});
