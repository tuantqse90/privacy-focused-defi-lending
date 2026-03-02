import React from 'react';
import { useTranslation } from 'react-i18next';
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

const BADGE_STYLES: Record<string, string> = {
  active: 'bg-monad-success/15 text-monad-success',
  spent: 'bg-monad-danger/15 text-monad-danger',
  pending: 'bg-monad-warning/15 text-monad-warning',
};

export function NoteDetailPanel({ note, onClose }: NoteDetailPanelProps) {
  const { healthFactor, isHealthy } = useHealthFactor(note);
  const { t } = useTranslation('dashboard');
  const { t: tCommon } = useTranslation('common');

  return (
    <div className="glass-card p-5 mt-4" data-testid="note-detail-panel">
      <div className="flex justify-between items-center mb-3">
        <h4 className="text-sm font-semibold">{t('noteDetail.title')}</h4>
        {onClose && (
          <button
            className="text-monad-muted hover:text-monad-text text-lg leading-none px-1 transition-colors"
            onClick={onClose}
            data-testid="note-detail-close"
            aria-label={tCommon('actions.close')}
          >
            x
          </button>
        )}
      </div>
      <dl>
        {[
          { key: 'detail-commitment', label: t('noteDetail.commitment'), value: <span className="font-mono">{note.commitment}</span> },
          { key: 'detail-asset', label: t('noteDetail.asset'), value: <span className="font-mono">{note.asset}</span> },
          { key: 'detail-amount', label: t('noteDetail.collateral'), value: `${formatAmount(note.amount)} ETH` },
          { key: 'detail-debt', label: t('noteDetail.debt'), value: note.debt > 0n ? formatAmount(note.debt) : tCommon('labels.none') },
        ].map((row) => (
          <div key={row.key} className="flex justify-between py-1.5 border-b border-monad-border text-sm last:border-b-0" data-testid={row.key}>
            <dt className="text-monad-muted font-medium">{row.label}</dt>
            <dd className="font-mono text-xs text-right break-all max-w-[60%]">{row.value}</dd>
          </div>
        ))}
        {note.debt > 0n && (
          <div className="flex justify-between py-1.5 border-b border-monad-border text-sm" data-testid="detail-health">
            <dt className="text-monad-muted font-medium">{t('noteDetail.healthFactor')}</dt>
            <dd><HealthDisplay healthFactor={healthFactor} isHealthy={isHealthy} /></dd>
          </div>
        )}
        <div className="flex justify-between py-1.5 border-b border-monad-border text-sm" data-testid="detail-protocol">
          <dt className="text-monad-muted font-medium">{t('noteDetail.protocol')}</dt>
          <dd>{PROTOCOL_NAMES[note.protocol] ?? `Protocol ${note.protocol}`}</dd>
        </div>
        <div className="flex justify-between py-1.5 border-b border-monad-border text-sm" data-testid="detail-leaf-index">
          <dt className="text-monad-muted font-medium">{t('noteDetail.leafIndex')}</dt>
          <dd>{note.leafIndex !== undefined ? note.leafIndex : tCommon('status.pending')}</dd>
        </div>
        <div className="flex justify-between py-1.5 text-sm" data-testid="detail-status">
          <dt className="text-monad-muted font-medium">{t('noteDetail.status')}</dt>
          <dd>
            <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${BADGE_STYLES[note.status] ?? ''}`}>
              {note.status}
            </span>
          </dd>
        </div>
      </dl>
    </div>
  );
}
