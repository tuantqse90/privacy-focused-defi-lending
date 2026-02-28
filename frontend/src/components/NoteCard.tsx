import React from 'react';
import type { Note } from '@privacy-defi/sdk';
import { useHealthFactor } from '@privacy-defi/react';
import { formatAmount, shortenHex } from '../utils/format.js';
import { HealthDisplay } from './HealthDisplay.js';

export interface NoteCardProps {
  note: Note;
}

export function NoteCard({ note }: NoteCardProps) {
  const { healthFactor, isHealthy } = useHealthFactor(note);

  return (
    <div className="glass-card p-4 mb-3" data-testid="note-card">
      <div className="font-mono text-xs text-monad-muted">{shortenHex(note.commitment)}</div>
      <div className="flex gap-4 mt-2 text-sm">
        <span>Collateral: {formatAmount(note.amount)} ETH</span>
        <span>Debt: {formatAmount(note.debt)}</span>
        <span>Status: {note.status}</span>
      </div>
      {note.debt > 0n && <HealthDisplay healthFactor={healthFactor} isHealthy={isHealthy} />}
    </div>
  );
}
