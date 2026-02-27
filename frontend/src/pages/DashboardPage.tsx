import React, { useState, useEffect } from 'react';
import type { Note } from '@privacy-defi/sdk';
import { useNotes, useAnonymitySet } from '@privacy-defi/react';
import { NotesList } from '../components/NotesList.js';
import { NoteCard } from '../components/NoteCard.js';
import { AnonymityIndicator } from '../components/AnonymityIndicator.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { formatAmount } from '../utils/format.js';

export function DashboardPage() {
  const { secretKey, walletAddress } = useAppStore();
  const { notes, activeNotes, isLoading, refetch } = useNotes();
  const { size, strength } = useAnonymitySet();
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);

  useEffect(() => {
    if (!secretKey) return;
    refetch();
    const interval = setInterval(refetch, 30000);
    return () => clearInterval(interval);
  }, [secretKey, refetch]);

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  if (isLoading) {
    return (
      <div className="dashboard-page" data-testid="dashboard-loading">
        <h2>Dashboard</h2>
        <div className="dashboard-stats">
          <div className="stat-card"><div className="skeleton skeleton-text" /></div>
          <div className="stat-card"><div className="skeleton skeleton-text" /></div>
          <div className="stat-card"><div className="skeleton skeleton-text" /></div>
        </div>
      </div>
    );
  }

  const totalCollateral = activeNotes.reduce((sum, n) => sum + n.amount, 0n);
  const totalDebt = activeNotes.reduce((sum, n) => sum + n.debt, 0n);

  return (
    <div className="dashboard-page" data-testid="dashboard-page">
      <h2>Dashboard</h2>
      <div className="dashboard-stats">
        <div className="stat-card" data-testid="total-notes">
          <span className="stat-label">Active Notes</span>
          <span className="stat-value">{activeNotes.length}</span>
        </div>
        <div className="stat-card" data-testid="total-collateral">
          <span className="stat-label">Total Collateral</span>
          <span className="stat-value">{formatAmount(totalCollateral)}</span>
        </div>
        <div className="stat-card" data-testid="total-debt">
          <span className="stat-label">Total Debt</span>
          <span className="stat-value">{formatAmount(totalDebt)}</span>
        </div>
        <div className="stat-card" data-testid="anonymity-stats">
          <span className="stat-label">Anonymity Set</span>
          <AnonymityIndicator strength={strength} size={size} />
        </div>
      </div>
      <div className="section-header">
        <h3>Your Notes</h3>
        <button className="btn btn-sm" onClick={refetch} data-testid="refresh-notes">Refresh</button>
      </div>
      <NotesList notes={notes} onSelect={setSelectedNote} />
      {selectedNote && (
        <div className="note-detail-panel" data-testid="note-detail-panel">
          <NoteCard note={selectedNote} />
        </div>
      )}
    </div>
  );
}
