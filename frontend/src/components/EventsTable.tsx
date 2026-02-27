import React from 'react';
import { shortenHex } from '../utils/format.js';

interface EventEntry {
  id: string;
  eventType: string;
  commitment: string | null;
  nullifier: string | null;
  blockNumber: number;
  txHash: string;
}

const EVENT_COLORS: Record<string, string> = {
  Deposit: 'var(--success)',
  Borrow: 'var(--accent-cyan)',
  Repay: 'var(--accent-orange)',
  Withdraw: 'var(--accent-pink)',
  Liquidate: 'var(--danger)',
};

export function EventsTable({ events }: { events: EventEntry[] }) {
  if (events.length === 0) {
    return <div className="notes-empty" data-testid="events-empty">No events recorded yet</div>;
  }

  return (
    <div className="events-table-wrapper" data-testid="events-table">
      <table className="events-table">
        <thead>
          <tr>
            <th>Block</th>
            <th>Type</th>
            <th>Commitment / Nullifier</th>
            <th>Tx Hash</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id}>
              <td>{e.blockNumber}</td>
              <td>
                <span
                  className="event-badge"
                  style={{ borderColor: EVENT_COLORS[e.eventType] ?? 'var(--text-muted)', color: EVENT_COLORS[e.eventType] ?? 'var(--text-muted)' }}
                >
                  {e.eventType}
                </span>
              </td>
              <td className="mono">{shortenHex(e.commitment ?? e.nullifier ?? '—')}</td>
              <td className="mono">
                <a
                  href={`https://explorer.monad.xyz/tx/${e.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--primary)' }}
                >
                  {shortenHex(e.txHash)}
                </a>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
