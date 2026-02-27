import React from 'react';
import type { Note } from '@privacy-defi/sdk';
import { useHealthFactor } from '@privacy-defi/react';
import { formatAmount } from '../utils/format.js';
import { HealthDisplay } from './HealthDisplay.js';

export interface NoteDetailPanelProps {
  note: Note;
  onClose?: () => void;
}

const PROTOCOL_NAMES: Record<number, string> = {
  0: 'Morpho V2',
  1: 'Curvance',
  2: 'TownSquare',
};

function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'active':
      return 'badge-active';
    case 'spent':
      return 'badge-spent';
    case 'pending':
      return 'badge-pending';
    default:
      return '';
  }
}

export function NoteDetailPanel({ note, onClose }: NoteDetailPanelProps) {
  const { healthFactor, isHealthy } = useHealthFactor(note);

  return (
    <div className="note-detail-panel" data-testid="note-detail-panel">
      <div className="note-detail-header">
        <h4>Note Details</h4>
        {onClose && (
          <button className="note-detail-close" onClick={onClose} data-testid="note-detail-close" aria-label="Close">
            x
          </button>
        )}
      </div>
      <dl>
        <div className="note-detail-row" data-testid="detail-commitment">
          <dt>Commitment</dt>
          <dd className="mono">{note.commitment}</dd>
        </div>
        <div className="note-detail-row" data-testid="detail-asset">
          <dt>Asset</dt>
          <dd className="mono">{note.asset}</dd>
        </div>
        <div className="note-detail-row" data-testid="detail-amount">
          <dt>Collateral</dt>
          <dd>{formatAmount(note.amount)} ETH</dd>
        </div>
        <div className="note-detail-row" data-testid="detail-debt">
          <dt>Debt</dt>
          <dd>{note.debt > 0n ? formatAmount(note.debt) : 'None'}</dd>
        </div>
        {note.debt > 0n && (
          <div className="note-detail-row" data-testid="detail-health">
            <dt>Health Factor</dt>
            <dd><HealthDisplay healthFactor={healthFactor} isHealthy={isHealthy} /></dd>
          </div>
        )}
        <div className="note-detail-row" data-testid="detail-protocol">
          <dt>Protocol</dt>
          <dd>{PROTOCOL_NAMES[note.protocol] ?? `Protocol ${note.protocol}`}</dd>
        </div>
        <div className="note-detail-row" data-testid="detail-leaf-index">
          <dt>Leaf Index</dt>
          <dd>{note.leafIndex !== undefined ? note.leafIndex : 'Pending'}</dd>
        </div>
        <div className="note-detail-row" data-testid="detail-status">
          <dt>Status</dt>
          <dd>
            <span className={`status-badge ${getStatusBadgeClass(note.status)}`}>
              {note.status}
            </span>
          </dd>
        </div>
      </dl>
    </div>
  );
}
