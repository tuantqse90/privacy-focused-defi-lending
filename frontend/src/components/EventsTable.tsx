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

const EVENT_BADGE_STYLES: Record<string, string> = {
  Deposit: 'border-monad-success text-monad-success',
  Borrow: 'border-monad-cyan text-monad-cyan',
  Repay: 'border-monad-orange text-monad-orange',
  Withdraw: 'border-monad-pink text-monad-pink',
  Liquidate: 'border-monad-danger text-monad-danger',
};

export function EventsTable({ events }: { events: EventEntry[] }) {
  if (events.length === 0) {
    return <div className="text-monad-muted py-8 text-center bg-monad-surface rounded-xl" data-testid="events-empty">No events recorded yet</div>;
  }

  return (
    <div className="overflow-x-auto my-2" data-testid="events-table">
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">Block</th>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">Type</th>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">Commitment / Nullifier</th>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">Tx Hash</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id} className="hover:bg-monad-purple/5 transition-colors">
              <td className="px-3 py-2 border-b border-monad-border text-xs">{e.blockNumber}</td>
              <td className="px-3 py-2 border-b border-monad-border text-xs">
                <span className={`px-2 py-0.5 border rounded-full text-xs font-medium ${EVENT_BADGE_STYLES[e.eventType] ?? 'border-monad-muted text-monad-muted'}`}>
                  {e.eventType}
                </span>
              </td>
              <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">{shortenHex(e.commitment ?? e.nullifier ?? '—')}</td>
              <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">
                <a
                  href={`https://explorer.monad.xyz/tx/${e.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-monad-purple hover:text-monad-cyan transition-colors"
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
