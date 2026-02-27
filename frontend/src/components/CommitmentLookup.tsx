import React, { useState } from 'react';
import { shortenHex } from '../utils/format.js';

interface CommitmentResult {
  commitment: string;
  status: string;
  blockNumber: number;
  txHash: string;
  hasEncryptedData: boolean;
  storageMode: string;
  keyVersion: number;
}

interface Props {
  onSearch: (hash: string) => Promise<CommitmentResult | null>;
}

export function CommitmentLookup({ onSearch }: Props) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<CommitmentResult | null | undefined>(undefined);
  const [searching, setSearching] = useState(false);

  const handleSearch = async () => {
    const trimmed = query.trim();
    if (!trimmed) return;
    setSearching(true);
    try {
      const res = await onSearch(trimmed);
      setResult(res);
    } finally {
      setSearching(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter') handleSearch();
  };

  return (
    <div data-testid="commitment-lookup">
      <div className="commitment-lookup">
        <input
          className="input-field"
          type="text"
          placeholder="Enter commitment hash (0x...)"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setResult(undefined); }}
          onKeyDown={handleKeyDown}
          data-testid="commitment-input"
        />
        <button
          className="btn btn-primary"
          onClick={handleSearch}
          disabled={searching || !query.trim()}
          data-testid="commitment-search-btn"
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
      </div>

      {result === null && (
        <div className="notes-empty" style={{ marginTop: '1rem' }} data-testid="commitment-not-found">
          No commitment found for this hash
        </div>
      )}

      {result != null && (
        <div className="commitment-result" data-testid="commitment-result">
          <dl>
            <div className="note-detail-row">
              <dt>Status</dt>
              <dd>
                <span className={`status-badge ${result.status === 'active' ? 'badge-active' : 'badge-spent'}`}>
                  {result.status}
                </span>
              </dd>
            </div>
            <div className="note-detail-row">
              <dt>Block</dt>
              <dd>{result.blockNumber}</dd>
            </div>
            <div className="note-detail-row">
              <dt>Tx Hash</dt>
              <dd>
                <a
                  href={`https://explorer.monad.xyz/tx/${result.txHash}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: 'var(--primary)' }}
                >
                  {shortenHex(result.txHash)}
                </a>
              </dd>
            </div>
            <div className="note-detail-row">
              <dt>Encrypted Data</dt>
              <dd>{result.hasEncryptedData ? 'Available' : 'Not available'}</dd>
            </div>
            <div className="note-detail-row">
              <dt>Storage Mode</dt>
              <dd>{result.storageMode}</dd>
            </div>
            <div className="note-detail-row">
              <dt>Key Version</dt>
              <dd>{result.keyVersion}</dd>
            </div>
          </dl>
        </div>
      )}
    </div>
  );
}
