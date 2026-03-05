import React from 'react';
import { shortenHex, getExplorerTxUrl } from '../utils/format.js';

export interface TxStatusProps {
  txHash: string;
  status: 'pending' | 'confirmed' | 'failed';
}

const STATUS_STYLES: Record<string, string> = {
  confirmed: 'bg-monad-success/10 text-monad-success',
  failed: 'bg-monad-danger/10 text-monad-danger',
  pending: 'bg-monad-warning/10 text-monad-warning',
};

export function TxStatus({ txHash, status }: TxStatusProps) {
  return (
    <div
      className={`inline-flex gap-2 px-3 py-1.5 rounded-lg text-xs font-mono mt-2 ${STATUS_STYLES[status] ?? STATUS_STYLES.pending}`}
      data-testid="tx-status"
    >
      <a
        href={getExplorerTxUrl(txHash)}
        target="_blank"
        rel="noopener noreferrer"
        className="hover:underline"
        data-testid="tx-status-link"
      >
        {shortenHex(txHash)}
      </a>
      <span>{status}</span>
    </div>
  );
}
