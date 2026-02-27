import React from 'react';
import type { Note } from '@privacy-defi/sdk';
import { formatAmount, shortenHex } from '../utils/format.js';

export interface NotesListProps {
  notes: Note[];
  onSelect?: (note: Note) => void;
  selectedCommitment?: string;
}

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

export function NotesList({ notes, onSelect, selectedCommitment }: NotesListProps) {
  if (notes.length === 0) {
    return (
      <div className="notes-empty" data-testid="notes-empty">
        No notes yet. Deposit collateral to create your first private position.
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
    <table className="notes-table" data-testid="notes-list">
      <thead>
        <tr>
          <th>Commitment</th>
          <th>Asset</th>
          <th>Amount</th>
          <th>Debt</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {notes.map((note) => (
          <tr
            key={note.commitment}
            data-testid="note-row"
            className={`note-row-clickable ${selectedCommitment === note.commitment ? 'note-row-selected' : ''}`}
            onClick={() => handleRowClick(note)}
            onKeyDown={(e) => handleKeyDown(e, note)}
            role="button"
            tabIndex={0}
          >
            <td>{shortenHex(note.commitment)}</td>
            <td>{shortenHex(note.asset)}</td>
            <td>{formatAmount(note.amount)}</td>
            <td>{formatAmount(note.debt)}</td>
            <td>
              <span className={`status-badge ${getStatusBadgeClass(note.status)}`}>
                {note.status}
              </span>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
