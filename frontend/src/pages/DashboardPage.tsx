import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Note } from '@privacy-defi/sdk';
import { useNotes, useAnonymitySet, usePrivacyClient } from '@privacy-defi/react';
import { NotesList } from '../components/NotesList.js';
import { NoteDetailPanel } from '../components/NoteDetailPanel.js';
import { AnonymityIndicator } from '../components/AnonymityIndicator.js';
import { LandingPage } from './LandingPage.js';
import { TokenBalance } from '../components/TokenBalance.js';
import { TxHistoryList } from '../components/TxHistoryList.js';
import { useAppStore } from '../store/useAppStore.js';
import { useTxHistory } from '../hooks/useTxHistory.js';
import { formatAmount } from '../utils/format.js';
import { EmptyDashboard } from '../components/EmptyDashboard.js';
import { InfoTooltip } from '../components/InfoTooltip.js';
import { SkeletonKPICard, SkeletonTable } from '../components/Skeleton.js';
import { TOOLTIPS } from '../content/tooltips.js';

const WETH_ADDRESS = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' as `0x${string}`;
const USDC_ADDRESS = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' as `0x${string}`;

export function DashboardPage() {
  const { t } = useTranslation(['dashboard', 'common']);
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

  const totalCollateral = useMemo(() => activeNotes.reduce((sum, n) => sum + n.amount, 0n), [activeNotes]);
  const totalDebt = useMemo(() => activeNotes.reduce((sum, n) => sum + n.debt, 0n), [activeNotes]);

  const handleSelectNote = useCallback((note: Note) => {
    setSelectedNote((prev) => prev?.commitment === note.commitment ? null : note);
  }, []);

  useEffect(() => {
    if (!secretKey) return;
    syncAndRefresh();
    const interval = setInterval(syncAndRefresh, 30000);
    return () => clearInterval(interval);
  }, [secretKey, syncAndRefresh]);

  if (!walletAddress || !secretKey) {
    return <LandingPage />;
  }

  if (isLoading) {
    return (
      <div data-testid="dashboard-loading">
        <h2 className="text-2xl font-semibold mb-4">{t('dashboard:title')}</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <SkeletonKPICard />
          <SkeletonKPICard />
          <SkeletonKPICard />
          <SkeletonKPICard />
        </div>
        <SkeletonTable rows={3} cols={5} />
        <div className="mt-6">
          <SkeletonTable rows={3} cols={4} />
        </div>
      </div>
    );
  }

  if (activeNotes.length === 0 && !isLoading) {
    return (
      <div data-testid="dashboard-page">
        <h2 className="text-2xl font-semibold mb-4">{t('dashboard:title')}</h2>
        <EmptyDashboard />
      </div>
    );
  }

  return (
    <div data-testid="dashboard-page">
      <h2 className="text-2xl font-semibold mb-4">{t('dashboard:title')}</h2>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <div className="glass-card p-5 hover:border-monad-purple hover:shadow-lg hover:shadow-monad-purple/10 hover:-translate-y-0.5 transition-all" data-testid="total-notes">
          <span className="block text-xs text-monad-muted">{t('dashboard:stats.activeNotes')}</span>
          <span className="block text-2xl font-semibold font-mono mt-1">{activeNotes.length}</span>
        </div>
        <div className="glass-card p-5 hover:border-monad-purple hover:shadow-lg hover:shadow-monad-purple/10 hover:-translate-y-0.5 transition-all" data-testid="total-collateral">
          <span className="block text-xs text-monad-muted">{t('dashboard:stats.totalCollateral')}</span>
          <span className="block text-2xl font-semibold font-mono mt-1">{formatAmount(totalCollateral)}</span>
        </div>
        <div className="glass-card p-5 hover:border-monad-purple hover:shadow-lg hover:shadow-monad-purple/10 hover:-translate-y-0.5 transition-all" data-testid="total-debt">
          <span className="block text-xs text-monad-muted">{t('dashboard:stats.totalDebt')}</span>
          <span className="block text-2xl font-semibold font-mono mt-1">{formatAmount(totalDebt)}</span>
        </div>
        <div className="glass-card p-5 hover:border-monad-purple hover:shadow-lg hover:shadow-monad-purple/10 hover:-translate-y-0.5 transition-all" data-testid="anonymity-stats">
          <span className="text-xs text-monad-muted mb-2 flex items-center gap-1">{t('dashboard:stats.anonymitySet')} <InfoTooltip content={TOOLTIPS.anonymitySet} /></span>
          <AnonymityIndicator strength={strength} size={size} />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-6" data-testid="wallet-balances">
        <div className="glass-card p-5">
          <span className="block text-xs text-monad-muted">{t('dashboard:stats.wethBalance')}</span>
          <span className="block text-2xl font-semibold font-mono mt-1">
            <TokenBalance tokenAddress={WETH_ADDRESS} symbol="WETH" />
          </span>
        </div>
        <div className="glass-card p-5">
          <span className="block text-xs text-monad-muted">{t('dashboard:stats.usdcBalance')}</span>
          <span className="block text-2xl font-semibold font-mono mt-1">
            <TokenBalance tokenAddress={USDC_ADDRESS} symbol="USDC" decimals={2} />
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3 mb-3">
        <h3 className="text-lg font-semibold">{t('dashboard:sections.yourNotes')}</h3>
        <button
          className="px-3 py-1 rounded-lg text-xs font-medium bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors"
          onClick={syncAndRefresh}
          data-testid="refresh-notes"
        >
          {t('common:actions.refresh')}
        </button>
      </div>
      <NotesList
        notes={notes}
        onSelect={handleSelectNote}
        selectedCommitment={selectedNote?.commitment}
      />
      {selectedNote && (
        <NoteDetailPanel note={selectedNote} onClose={() => setSelectedNote(null)} />
      )}

      <h3 className="text-lg font-semibold mt-6 mb-3">{t('dashboard:sections.txHistory')}</h3>
      <TxHistoryList entries={txHistory} />
    </div>
  );
}
