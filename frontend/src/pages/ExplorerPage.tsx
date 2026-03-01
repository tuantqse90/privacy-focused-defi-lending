import React from 'react';
import { useExplorerData } from '../hooks/useExplorerData.js';
import { EventsTable } from '../components/EventsTable.js';
import { CommitmentLookup } from '../components/CommitmentLookup.js';
import { shortenHex } from '../utils/format.js';
import { InfoTooltip } from '../components/InfoTooltip.js';
import { TOOLTIPS } from '../content/tooltips.js';

const TREE_CAPACITY = 2 ** 20;

const BAR_COLORS: Record<string, string> = {
  Deposit: 'var(--color-monad-success)',
  Borrow: 'var(--color-monad-cyan)',
  Repay: 'var(--color-monad-orange)',
  Withdraw: 'var(--color-monad-pink)',
  Liquidate: 'var(--color-monad-danger)',
};

const STRENGTH_STYLES: Record<string, string> = {
  Strong: 'bg-monad-success/15 text-monad-success',
  Moderate: 'bg-monad-warning/15 text-monad-warning',
  Weak: 'bg-monad-danger/15 text-monad-danger',
};

function strengthLabel(active: number): { label: string; cls: string } {
  if (active >= 100) return { label: 'Strong', cls: 'Strong' };
  if (active >= 10) return { label: 'Moderate', cls: 'Moderate' };
  return { label: 'Weak', cls: 'Weak' };
}

export function ExplorerPage() {
  const {
    merkleTree,
    anonymity,
    eventCounts,
    recentEvents,
    isLoading,
    error,
    lastUpdated,
    dataSource,
    refresh,
    lookupCommitment,
  } = useExplorerData();

  if (isLoading && !merkleTree) {
    return (
      <div data-testid="explorer-page">
        <h2 className="text-2xl font-semibold mb-4">Explorer</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="explorer-loading">
          {[1, 2, 3].map((i) => (
            <div key={i} className="glass-card p-5">
              <div className="skeleton skeleton-text mb-2" style={{ width: '40%' }} />
              <div className="skeleton skeleton-text" style={{ width: '80%' }} />
              <div className="skeleton skeleton-text mt-2" style={{ width: '60%' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error && !merkleTree) {
    return (
      <div data-testid="explorer-page">
        <h2 className="text-2xl font-semibold mb-4">Explorer</h2>
        <div className="text-monad-muted py-8 text-center bg-monad-surface rounded-xl" data-testid="explorer-error">
          <p className="text-monad-danger mb-3">{error}</p>
          <button
            className="px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
            onClick={refresh}
            data-testid="explorer-retry"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const fillPct = merkleTree ? Math.min((merkleTree.leafCount / TREE_CAPACITY) * 100, 100) : 0;
  const strength = strengthLabel(anonymity.active);
  const maxCount = Math.max(...Object.values(eventCounts), 1);

  return (
    <div data-testid="explorer-page">
      <div className="flex items-center gap-3 mb-4">
        <h2 className="text-2xl font-semibold">Explorer</h2>
        <button
          className="px-3 py-1.5 rounded-lg text-xs font-medium text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
          onClick={refresh}
          data-testid="explorer-refresh"
        >
          Refresh
        </button>
        {lastUpdated && (
          <span className="text-xs text-monad-muted">
            Updated {lastUpdated.toLocaleTimeString()} via {dataSource}
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
        {/* Merkle Tree */}
        <div className="glass-card p-5 hover:border-monad-purple transition-colors" data-testid="merkle-card">
          <h3 className="text-base font-semibold mb-3 flex items-center gap-1">Merkle Tree <InfoTooltip content={TOOLTIPS.merkleTree} /></h3>
          {merkleTree && (
            <>
              {[
                { label: 'Root', value: shortenHex(merkleTree.root), testId: 'merkle-root' },
                { label: 'Leaves', value: `${merkleTree.leafCount.toLocaleString()} / ${TREE_CAPACITY.toLocaleString()}`, testId: 'merkle-leaves' },
                { label: 'Depth', value: merkleTree.depth, testId: 'merkle-depth' },
                { label: 'Fill', value: `${fillPct.toFixed(4)}%`, testId: 'merkle-fill' },
              ].map((row) => (
                <div key={row.label} className="flex justify-between items-center py-1 text-sm">
                  <span className="text-monad-muted">{row.label}</span>
                  <span className="font-mono text-xs" data-testid={row.testId}>{row.value}</span>
                </div>
              ))}
              <div className="mt-3" data-testid="tree-fill-bar">
                <div className="h-2 bg-monad-border rounded-full overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-monad-purple to-monad-cyan rounded-full transition-all duration-500"
                    style={{ width: `${Math.max(fillPct, 0.5)}%` }}
                  />
                </div>
              </div>
            </>
          )}
        </div>

        {/* Anonymity Set */}
        <div className="glass-card p-5 hover:border-monad-purple transition-colors" data-testid="anonymity-card">
          <h3 className="text-base font-semibold mb-3 flex items-center gap-1">Anonymity Set <InfoTooltip content={TOOLTIPS.anonymitySet} /></h3>
          {[
            { label: 'Active Notes', value: anonymity.active, testId: 'anon-active' },
            { label: 'Nullified', value: anonymity.nullified, testId: 'anon-nullified' },
            { label: 'Total', value: anonymity.total, testId: 'anon-total' },
          ].map((row) => (
            <div key={row.label} className="flex justify-between items-center py-1 text-sm">
              <span className="text-monad-muted">{row.label}</span>
              <span className="font-mono" data-testid={row.testId}>{row.value}</span>
            </div>
          ))}
          <div className="mt-3">
            <span className={`px-3 py-1 rounded-full text-xs font-medium ${STRENGTH_STYLES[strength.cls] ?? ''}`} data-testid="anon-strength">
              {strength.label}
            </span>
          </div>
        </div>

        {/* Protocol Activity */}
        <div className="glass-card p-5 md:col-span-2 hover:border-monad-purple transition-colors" data-testid="activity-card">
          <h3 className="text-base font-semibold mb-3">Protocol Activity</h3>
          {Object.keys(eventCounts).length === 0 ? (
            <div className="text-monad-muted py-4 text-center text-sm">No activity yet</div>
          ) : (
            <div className="space-y-2">
              {Object.entries(eventCounts)
                .sort(([, a], [, b]) => b - a)
                .map(([type, count]) => (
                  <div className="flex items-center gap-3 text-sm" key={type} data-testid={`activity-row-${type}`}>
                    <span className="w-20 shrink-0 text-monad-muted">{type}</span>
                    <div className="flex-1 h-5 bg-monad-border rounded overflow-hidden">
                      <div
                        className="h-full rounded transition-all duration-500 min-w-1"
                        style={{
                          width: `${(count / maxCount) * 100}%`,
                          background: BAR_COLORS[type] ?? 'var(--color-monad-purple)',
                        }}
                      />
                    </div>
                    <span className="w-10 text-right text-xs font-mono">{count}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      <h3 className="text-lg font-semibold mb-3">Recent Events</h3>
      <EventsTable events={recentEvents} />

      <h3 className="text-lg font-semibold mt-6 mb-3">Commitment Lookup</h3>
      <CommitmentLookup onSearch={lookupCommitment} />
    </div>
  );
}
