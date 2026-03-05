import React from 'react';
import { useTranslation } from 'react-i18next';
import { shortenHex, getExplorerTxUrl } from '../utils/format.js';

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

const EventRow = React.memo(function EventRow({ event }: { event: EventEntry }) {
  return (
    <tr className="hover:bg-monad-purple/5 transition-colors">
      <td className="px-3 py-2 border-b border-monad-border text-xs">{event.blockNumber}</td>
      <td className="px-3 py-2 border-b border-monad-border text-xs">
        <span className={`px-2 py-0.5 border rounded-full text-xs font-medium ${EVENT_BADGE_STYLES[event.eventType] ?? 'border-monad-muted text-monad-muted'}`}>
          {event.eventType}
        </span>
      </td>
      <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">{shortenHex(event.commitment ?? event.nullifier ?? '—')}</td>
      <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">
        <a
          href={getExplorerTxUrl(event.txHash)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-monad-purple hover:text-monad-cyan transition-colors"
        >
          {shortenHex(event.txHash)}
        </a>
      </td>
    </tr>
  );
});

export function EventsTable({ events }: { events: EventEntry[] }) {
  const { t } = useTranslation('explorer');

  if (events.length === 0) {
    return <div className="text-monad-muted py-8 text-center bg-monad-surface rounded-xl" data-testid="events-empty">{t('events.noEvents')}</div>;
  }

  return (
    <div className="overflow-x-auto my-2" data-testid="events-table">
      <table className="w-full border-collapse min-w-[600px]">
        <thead>
          <tr>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">{t('events.block')}</th>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">{t('events.type')}</th>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">{t('events.commitmentNullifier')}</th>
            <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border whitespace-nowrap">{t('events.txHash')}</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <EventRow key={e.id} event={e} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
