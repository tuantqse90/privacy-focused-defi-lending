import React from 'react';
import type { TxHistoryEntry } from '../store/useAppStore.js';
import { shortenHex } from '../utils/format.js';

export interface TxHistoryListProps {
  entries: TxHistoryEntry[];
}

const TYPE_LABELS: Record<string, string> = {
  deposit: 'Deposit',
  borrow: 'Borrow',
  repay: 'Repay',
  withdraw: 'Withdraw',
  liquidate: 'Liquidate',
};

export function TxHistoryList({ entries }: TxHistoryListProps) {
  if (entries.length === 0) {
    return (
      <div className="tx-history-empty" data-testid="tx-history-list">
        <p>No transactions yet</p>
      </div>
    );
  }

  return (
    <div className="tx-history-list" data-testid="tx-history-list">
      <table className="tx-table">
        <thead>
          <tr>
            <th>Type</th>
            <th>Tx Hash</th>
            <th>Status</th>
            <th>Time</th>
          </tr>
        </thead>
        <tbody>
          {entries.map((entry, i) => (
            <tr key={`${entry.txHash}-${i}`} data-testid="tx-history-row">
              <td>
                <span className={`badge badge-${entry.type}`}>
                  {TYPE_LABELS[entry.type] ?? entry.type}
                </span>
              </td>
              <td className="mono">{shortenHex(entry.txHash)}</td>
              <td>
                <span className={`status status-${entry.status}`}>{entry.status}</span>
              </td>
              <td>{new Date(entry.timestamp).toLocaleTimeString()}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
