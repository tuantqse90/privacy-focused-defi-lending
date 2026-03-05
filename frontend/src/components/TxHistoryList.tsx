import React, { useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { TxHistoryEntry } from '../store/useAppStore.js';
import { shortenHex, getExplorerTxUrl, timeAgo } from '../utils/format.js';

export interface TxHistoryListProps {
  entries: TxHistoryEntry[];
}

const PAGE_SIZE = 10;

const TYPE_KEYS: Record<string, string> = {
  deposit: 'txHistory.deposit',
  borrow: 'txHistory.borrow',
  repay: 'txHistory.repay',
  withdraw: 'txHistory.withdraw',
  liquidate: 'txHistory.liquidate',
};

const STATUS_ICON: Record<string, { symbol: string; color: string }> = {
  confirmed: { symbol: '\u2713', color: 'text-monad-success' },
  failed: { symbol: '\u2717', color: 'text-monad-danger' },
  pending: { symbol: '\u25CB', color: 'text-monad-warning' },
};

const FILTER_TYPES = ['all', 'deposit', 'borrow', 'repay', 'withdraw'] as const;
type FilterType = (typeof FILTER_TYPES)[number];

interface TxHistoryRowProps {
  entry: TxHistoryEntry;
  t: (key: string) => string;
}

const TxHistoryRow = React.memo(function TxHistoryRow({ entry, t }: TxHistoryRowProps) {
  const status = STATUS_ICON[entry.status] ?? STATUS_ICON.pending;
  return (
    <tr data-testid="tx-history-row" className="hover:bg-monad-purple/5 transition-colors">
      <td className="px-3 py-2 border-b border-monad-border text-xs">
        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-monad-surface border border-monad-border">
          {TYPE_KEYS[entry.type] ? t(TYPE_KEYS[entry.type]) : entry.type}
        </span>
      </td>
      <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">
        <a
          href={getExplorerTxUrl(entry.txHash)}
          target="_blank"
          rel="noopener noreferrer"
          className="text-monad-purple hover:text-monad-cyan transition-colors"
          data-testid="tx-hash-link"
        >
          {shortenHex(entry.txHash)}
        </a>
      </td>
      <td className="px-3 py-2 border-b border-monad-border text-xs">
        <span className={`inline-flex items-center gap-1 font-medium ${status.color}`} data-testid="tx-status-badge">
          <span aria-hidden="true">{status.symbol}</span>
          {entry.status}
        </span>
      </td>
      <td className="px-3 py-2 border-b border-monad-border text-xs text-monad-muted" data-testid="tx-time">
        {timeAgo(entry.timestamp)}
      </td>
    </tr>
  );
});

export function TxHistoryList({ entries }: TxHistoryListProps) {
  const { t } = useTranslation('dashboard');
  const { t: tCommon } = useTranslation('common');
  const [filter, setFilter] = useState<FilterType>('all');
  const [page, setPage] = useState(0);

  const filtered = useMemo(
    () => (filter === 'all' ? entries : entries.filter((e) => e.type === filter)),
    [entries, filter],
  );

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const paginated = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const handleFilterChange = (f: FilterType) => {
    setFilter(f);
    setPage(0);
  };

  if (entries.length === 0) {
    return (
      <div className="text-monad-muted text-sm py-8 text-center bg-monad-surface rounded-xl" data-testid="tx-history-list">
        <p className="text-2xl mb-2" aria-hidden="true">{'\u23F3'}</p>
        <p>{t('txHistory.noTransactions')}</p>
      </div>
    );
  }

  return (
    <div data-testid="tx-history-list">
      <div className="flex flex-wrap gap-2 mb-3" data-testid="tx-filter-group">
        {FILTER_TYPES.map((f) => (
          <button
            key={f}
            onClick={() => handleFilterChange(f)}
            className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
              filter === f
                ? 'bg-monad-purple text-white border-monad-purple'
                : 'bg-monad-surface border-monad-border text-monad-text hover:border-monad-purple'
            }`}
            data-testid={`filter-${f}`}
          >
            {f === 'all' ? tCommon('labels.all', { defaultValue: 'All' }) : t(TYPE_KEYS[f] ?? f)}
          </button>
        ))}
      </div>

      {paginated.length === 0 ? (
        <div className="text-monad-muted text-sm py-4 text-center">
          {t('txHistory.noTransactions')}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse">
            <thead>
              <tr>
                <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{tCommon('labels.type')}</th>
                <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{tCommon('labels.txHash')}</th>
                <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{tCommon('labels.status')}</th>
                <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{tCommon('labels.time')}</th>
              </tr>
            </thead>
            <tbody>
              {paginated.map((entry) => (
                <TxHistoryRow key={entry.txHash} entry={entry} t={t} />
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between mt-3" data-testid="tx-pagination">
          <button
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={page === 0}
            className="px-3 py-1 rounded-lg text-xs font-medium bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            data-testid="tx-prev"
          >
            {tCommon('actions.prev', { defaultValue: 'Prev' })}
          </button>
          <span className="text-xs text-monad-muted" data-testid="tx-page-info">
            {page + 1} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
            disabled={page >= totalPages - 1}
            className="px-3 py-1 rounded-lg text-xs font-medium bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            data-testid="tx-next"
          >
            {tCommon('actions.next', { defaultValue: 'Next' })}
          </button>
        </div>
      )}
    </div>
  );
}
