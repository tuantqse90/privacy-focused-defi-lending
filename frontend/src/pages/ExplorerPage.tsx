import React from 'react';
import { useExplorerData } from '../hooks/useExplorerData.js';
import { EventsTable } from '../components/EventsTable.js';
import { CommitmentLookup } from '../components/CommitmentLookup.js';
import { shortenHex } from '../utils/format.js';

const TREE_CAPACITY = 2 ** 20; // depth 20

const BAR_COLORS: Record<string, string> = {
  Deposit: 'var(--success)',
  Borrow: 'var(--accent-cyan)',
  Repay: 'var(--accent-orange)',
  Withdraw: 'var(--accent-pink)',
  Liquidate: 'var(--danger)',
};

function strengthLabel(active: number): { label: string; cls: string } {
  if (active >= 100) return { label: 'Strong', cls: 'strength-strong' };
  if (active >= 10) return { label: 'Moderate', cls: 'strength-moderate' };
  return { label: 'Weak', cls: 'strength-weak' };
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
        <h2>Explorer</h2>
        <div className="explorer-cards" data-testid="explorer-loading">
          {[1, 2, 3].map((i) => (
            <div key={i} className="explorer-card">
              <div className="skeleton skeleton-text" style={{ width: '40%', marginBottom: '0.5rem' }} />
              <div className="skeleton skeleton-text" style={{ width: '80%' }} />
              <div className="skeleton skeleton-text" style={{ width: '60%', marginTop: '0.5rem' }} />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error && !merkleTree) {
    return (
      <div data-testid="explorer-page">
        <h2>Explorer</h2>
        <div className="notes-empty" data-testid="explorer-error">
          <p className="error-text">{error}</p>
          <button className="btn btn-primary" onClick={refresh} data-testid="explorer-retry" style={{ marginTop: '0.75rem' }}>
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
      <div className="section-header">
        <h2>Explorer</h2>
        <button className="btn btn-sm btn-primary" onClick={refresh} data-testid="explorer-refresh">
          Refresh
        </button>
        {lastUpdated && (
          <span style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>
            Updated {lastUpdated.toLocaleTimeString()} via {dataSource}
          </span>
        )}
      </div>

      <div className="explorer-cards">
        {/* A: Merkle Tree */}
        <div className="explorer-card" data-testid="merkle-card">
          <h3 style={{ margin: '0 0 0.75rem' }}>Merkle Tree</h3>
          {merkleTree && (
            <>
              <div className="explorer-stat-row">
                <span className="stat-label">Root</span>
                <span className="mono" style={{ fontSize: '0.8rem' }} data-testid="merkle-root">
                  {shortenHex(merkleTree.root)}
                </span>
              </div>
              <div className="explorer-stat-row">
                <span className="stat-label">Leaves</span>
                <span className="mono" data-testid="merkle-leaves">
                  {merkleTree.leafCount.toLocaleString()} / {TREE_CAPACITY.toLocaleString()}
                </span>
              </div>
              <div className="explorer-stat-row">
                <span className="stat-label">Depth</span>
                <span className="mono" data-testid="merkle-depth">{merkleTree.depth}</span>
              </div>
              <div className="explorer-stat-row">
                <span className="stat-label">Fill</span>
                <span className="mono" data-testid="merkle-fill">{fillPct.toFixed(4)}%</span>
              </div>
              <div className="tree-fill-bar" data-testid="tree-fill-bar">
                <div className="tree-fill-track">
                  <div className="tree-fill-progress" style={{ width: `${Math.max(fillPct, 0.5)}%` }} />
                </div>
              </div>
            </>
          )}
        </div>

        {/* B: Anonymity Set */}
        <div className="explorer-card" data-testid="anonymity-card">
          <h3 style={{ margin: '0 0 0.75rem' }}>Anonymity Set</h3>
          <div className="explorer-stat-row">
            <span className="stat-label">Active Notes</span>
            <span className="mono" data-testid="anon-active">{anonymity.active}</span>
          </div>
          <div className="explorer-stat-row">
            <span className="stat-label">Nullified</span>
            <span className="mono" data-testid="anon-nullified">{anonymity.nullified}</span>
          </div>
          <div className="explorer-stat-row">
            <span className="stat-label">Total</span>
            <span className="mono" data-testid="anon-total">{anonymity.total}</span>
          </div>
          <div style={{ marginTop: '0.75rem' }}>
            <span className={`anonymity-badge ${strength.cls}`} data-testid="anon-strength">
              {strength.label}
            </span>
          </div>
        </div>

        {/* C: Protocol Activity */}
        <div className="explorer-card explorer-card-wide" data-testid="activity-card">
          <h3 style={{ margin: '0 0 0.75rem' }}>Protocol Activity</h3>
          {Object.keys(eventCounts).length === 0 ? (
            <div className="notes-empty" style={{ padding: '1rem' }}>No activity yet</div>
          ) : (
            <div className="activity-chart">
              {Object.entries(eventCounts)
                .sort(([, a], [, b]) => b - a)
                .map(([type, count]) => (
                  <div className="activity-row" key={type} data-testid={`activity-row-${type}`}>
                    <span className="activity-label">{type}</span>
                    <div className="bar-track">
                      <div
                        className="bar-fill"
                        style={{
                          width: `${(count / maxCount) * 100}%`,
                          background: BAR_COLORS[type] ?? 'var(--primary)',
                        }}
                      />
                    </div>
                    <span className="activity-count mono">{count}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* D: Recent Events */}
      <h3>Recent Events</h3>
      <EventsTable events={recentEvents} />

      {/* E: Commitment Lookup */}
      <h3>Commitment Lookup</h3>
      <CommitmentLookup onSearch={lookupCommitment} />
    </div>
  );
}
