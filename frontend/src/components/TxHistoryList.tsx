import React from 'react';
import { useTranslation } from 'react-i18next';
import type { TxHistoryEntry } from '../store/useAppStore.js';
import { shortenHex } from '../utils/format.js';

export interface TxHistoryListProps {
  entries: TxHistoryEntry[];
}

const TYPE_KEYS: Record<string, string> = {
  deposit: 'txHistory.deposit',
  borrow: 'txHistory.borrow',
  repay: 'txHistory.repay',
  withdraw: 'txHistory.withdraw',
  liquidate: 'txHistory.liquidate',
};

const STATUS_STYLES: Record<string, string> = {
  confirmed: 'text-monad-success',
  failed: 'text-monad-danger',
  pending: 'text-monad-warning',
};

interface TxHistoryRowProps {
  entry: TxHistoryEntry;
  t: (key: string) => string;
}

const TxHistoryRow = React.memo(function TxHistoryRow({ entry, t }: TxHistoryRowProps) {
  return (
    <tr data-testid="tx-history-row" className="hover:bg-monad-purple/5 transition-colors">
      <td className="px-3 py-2 border-b border-monad-border text-xs">
        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-monad-surface border border-monad-border">
          {TYPE_KEYS[entry.type] ? t(TYPE_KEYS[entry.type]) : entry.type}
        </span>
      </td>
      <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">{shortenHex(entry.txHash)}</td>
      <td className="px-3 py-2 border-b border-monad-border text-xs">
        <span className={`font-medium ${STATUS_STYLES[entry.status] ?? ''}`}>{entry.status}</span>
      </td>
      <td className="px-3 py-2 border-b border-monad-border text-xs">{new Date(entry.timestamp).toLocaleTimeString()}</td>
    </tr>
  );
});

export function TxHistoryList({ entries }: TxHistoryListProps) {
  const { t } = useTranslation('dashboard');
  const { t: tCommon } = useTranslation('common');

  if (entries.length === 0) {
    return (
      <div className="text-monad-muted text-sm" data-testid="tx-history-list">
        <p>{t('txHistory.noTransactions')}</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto" data-testid="tx-history-list">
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
          {entries.map((entry) => (
            <TxHistoryRow key={entry.txHash} entry={entry} t={t} />
          ))}
        </tbody>
      </table>
    </div>
  );
}
