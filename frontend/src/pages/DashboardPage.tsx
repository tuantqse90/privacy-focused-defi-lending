import React, { useState, useEffect, useCallback } from 'react';
import type { Note } from '@privacy-defi/sdk';
import { useNotes, useAnonymitySet, usePrivacyClient } from '@privacy-defi/react';
import { NotesList } from '../components/NotesList.js';
import { NoteDetailPanel } from '../components/NoteDetailPanel.js';
import { AnonymityIndicator } from '../components/AnonymityIndicator.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { TokenBalance } from '../components/TokenBalance.js';
import { TxHistoryList } from '../components/TxHistoryList.js';
import { useAppStore } from '../store/useAppStore.js';
import { useTxHistory } from '../hooks/useTxHistory.js';
import { formatAmount } from '../utils/format.js';

const WETH_ADDRESS = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' as `0x${string}`;
const USDC_ADDRESS = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as `0x${string}`;

export function DashboardPage() {
  const { secretKey, walletAddress } = useAppStore();
  const { notes, activeNotes, isLoading, refetch } = useNotes();
  const { size, strength } = useAnonymitySet();
  const client = usePrivacyClient();
  const { txHistory, fetchEvents } = useTxHistory();
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);

  const syncAndRefresh = useCallback(async () => {
    if (client) {
      try {
        await client.syncNotes();
      } catch {
        // Indexer may be unavailable
      }
    }
    refetch();
    fetchEvents();
  }, [client, refetch, fetchEvents]);

  useEffect(() => {
    if (!secretKey) return;
    syncAndRefresh();
    const interval = setInterval(syncAndRefresh, 30000);
    return () => clearInterval(interval);
  }, [secretKey, syncAndRefresh]);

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

  const handleSelectNote = (note: Note) => {
    setSelectedNote(selectedNote?.commitment === note.commitment ? null : note);
  };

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
      <div className="dashboard-stats" data-testid="wallet-balances">
        <div className="stat-card">
          <span className="stat-label">WETH Balance</span>
          <span className="stat-value">
            <TokenBalance tokenAddress={WETH_ADDRESS} symbol="WETH" />
          </span>
        </div>
        <div className="stat-card">
          <span className="stat-label">USDC Balance</span>
          <span className="stat-value">
            <TokenBalance tokenAddress={USDC_ADDRESS} symbol="USDC" decimals={2} />
          </span>
        </div>
      </div>
      <div className="section-header">
        <h3>Your Notes</h3>
        <button className="btn btn-sm" onClick={syncAndRefresh} data-testid="refresh-notes">Refresh</button>
      </div>
      <NotesList
        notes={notes}
        onSelect={handleSelectNote}
        selectedCommitment={selectedNote?.commitment}
      />
      {selectedNote && (
        <NoteDetailPanel note={selectedNote} onClose={() => setSelectedNote(null)} />
      )}
      <div className="section-header">
        <h3>Transaction History</h3>
      </div>
      <TxHistoryList entries={txHistory} />
    </div>
  );
}
