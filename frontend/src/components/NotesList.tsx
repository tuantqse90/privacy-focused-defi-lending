import React from 'react';
import { useTranslation } from 'react-i18next';
import type { Note } from '@privacy-defi/sdk';
import { formatAmount, shortenHex } from '../utils/format.js';

export interface NotesListProps {
  notes: Note[];
  onSelect?: (note: Note) => void;
  selectedCommitment?: string;
}

const BADGE_STYLES: Record<string, string> = {
  active: 'bg-monad-success/15 text-monad-success',
  spent: 'bg-monad-danger/15 text-monad-danger',
  pending: 'bg-monad-warning/15 text-monad-warning',
};

export function NotesList({ notes, onSelect, selectedCommitment }: NotesListProps) {
  const { t } = useTranslation('dashboard');

  if (notes.length === 0) {
    return (
      <div className="text-monad-muted py-8 text-center bg-monad-surface rounded-xl" data-testid="notes-empty">
        {t('notes.emptyMessage')}
      </div>
    );
  }

  const handleRowClick = (note: Note) => {
    if (onSelect) onSelect(note);
  };

  const handleKeyDown = (e: React.KeyboardEvent, note: Note) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (onSelect) onSelect(note);
    }
  };

  return (
    <table className="w-full border-collapse" data-testid="notes-list">
      <thead>
        <tr>
          <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{t('notes.commitment')}</th>
          <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{t('notes.asset')}</th>
          <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{t('notes.amount')}</th>
          <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{t('notes.debt')}</th>
          <th className="text-left px-3 py-2 text-sm text-monad-muted font-medium border-b border-monad-border">{t('notes.status')}</th>
        </tr>
      </thead>
      <tbody>
        {notes.map((note) => {
          const isSelected = selectedCommitment === note.commitment;
          return (
            <tr
              key={note.commitment}
              data-testid="note-row"
              className={`cursor-pointer transition-colors hover:bg-monad-purple/5 ${
                isSelected ? 'bg-monad-purple/10' : ''
              }`}
              onClick={() => handleRowClick(note)}
              onKeyDown={(e) => handleKeyDown(e, note)}
              role="button"
              tabIndex={0}
              data-selected={isSelected ? 'true' : undefined}
            >
              <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">{shortenHex(note.commitment)}</td>
              <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">{shortenHex(note.asset)}</td>
              <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">{formatAmount(note.amount)}</td>
              <td className="px-3 py-2 border-b border-monad-border font-mono text-xs">{formatAmount(note.debt)}</td>
              <td className="px-3 py-2 border-b border-monad-border">
                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${BADGE_STYLES[note.status] ?? ''}`} data-testid="status-badge">
                  {note.status}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
