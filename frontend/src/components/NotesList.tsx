import React from 'react';
import type { Note } from '@privacy-defi/sdk';
import { formatAmount, shortenHex } from '../utils/format.js';

export interface NotesListProps {
  notes: Note[];
  onSelect?: (note: Note) => void;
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

export function NotesList({ notes, onSelect }: NotesListProps) {
  if (notes.length === 0) {
    return (
      <div className="notes-empty" data-testid="notes-empty">
        No notes yet. Deposit collateral to create your first private position.
      </div>
    );
  }

  return (
    <table className="notes-table" data-testid="notes-list">
      <thead>
        <tr>
          <th>Commitment</th>
          <th>Asset</th>
          <th>Amount</th>
          <th>Debt</th>
          <th>Status</th>
          <th>Actions</th>
        </tr>
      </thead>
      <tbody>
        {notes.map((note) => (
          <tr key={note.commitment} data-testid="note-row">
            <td>{shortenHex(note.commitment)}</td>
            <td>{shortenHex(note.asset)}</td>
            <td>{formatAmount(note.amount)}</td>
            <td>{formatAmount(note.debt)}</td>
            <td>
              <span className={`status-badge ${getStatusBadgeClass(note.status)}`}>
                {note.status}
              </span>
            </td>
            <td>
              {note.status === 'active' && onSelect && (
                <button
                  className="btn btn-sm"
                  onClick={() => onSelect(note)}
                  data-testid="select-note-btn"
                >
                  Select
                </button>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
