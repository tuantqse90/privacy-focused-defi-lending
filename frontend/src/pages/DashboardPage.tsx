import React from 'react';
import { useNotes } from '@privacy-defi/react';
import { NotesList } from '../components/NotesList.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { formatAmount } from '../utils/format.js';

export function DashboardPage() {
  const { secretKey } = useAppStore();
  const { notes, activeNotes, isLoading } = useNotes();

  if (!secretKey) {
    return <ConnectForm />;
  }

  if (isLoading) {
    return <div data-testid="dashboard-loading">Loading positions...</div>;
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
      </div>
      <h3>Your Notes</h3>
      <NotesList notes={notes} />
    </div>
  );
}
