import React from 'react';
import { shortenHex } from '../utils/format.js';

export interface TxStatusProps {
  txHash: string;
  status: 'pending' | 'confirmed' | 'failed';
}

function getStatusClass(status: TxStatusProps['status']): string {
  switch (status) {
    case 'confirmed':
      return 'tx-confirmed';
    case 'failed':
      return 'tx-failed';
    default:
      return 'tx-pending';
  }
}

export function TxStatus({ txHash, status }: TxStatusProps) {
  return (
    <div className={`tx-status ${getStatusClass(status)}`} data-testid="tx-status">
      <span className="tx-hash">{shortenHex(txHash)}</span>
      <span className="tx-state">{status}</span>
    </div>
  );
}
