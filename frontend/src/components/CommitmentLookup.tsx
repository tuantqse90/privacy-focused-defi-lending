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

const INPUT = 'w-full px-3 py-2 bg-monad-surface border border-monad-border rounded-lg text-monad-text font-mono text-sm focus:outline-none focus:border-monad-purple focus:ring-2 focus:ring-monad-purple/15';
const BTN_PRIMARY = 'px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all shrink-0';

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
      <div className="flex gap-2 my-2 flex-col sm:flex-row">
        <input
          className={INPUT}
          type="text"
          placeholder="Enter commitment hash (0x...)"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setResult(undefined); }}
          onKeyDown={handleKeyDown}
          data-testid="commitment-input"
        />
        <button
          className={BTN_PRIMARY}
          onClick={handleSearch}
          disabled={searching || !query.trim()}
          data-testid="commitment-search-btn"
        >
          {searching ? 'Searching...' : 'Search'}
        </button>
      </div>

      {result === null && (
        <div className="text-monad-muted py-8 text-center bg-monad-surface rounded-xl mt-4" data-testid="commitment-not-found">
          No commitment found for this hash
        </div>
      )}

      {result != null && (
        <div className="glass-card p-4 mt-4" data-testid="commitment-result">
          <dl>
            {[
              {
                label: 'Status',
                value: (
                  <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${result.status === 'active' ? 'bg-monad-success/15 text-monad-success' : 'bg-monad-danger/15 text-monad-danger'}`}>
                    {result.status}
                  </span>
                ),
              },
              { label: 'Block', value: result.blockNumber },
              {
                label: 'Tx Hash',
                value: (
                  <a
                    href={`https://explorer.monad.xyz/tx/${result.txHash}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-monad-purple hover:text-monad-cyan transition-colors"
                  >
                    {shortenHex(result.txHash)}
                  </a>
                ),
              },
              { label: 'Encrypted Data', value: result.hasEncryptedData ? 'Available' : 'Not available' },
              { label: 'Storage Mode', value: result.storageMode },
              { label: 'Key Version', value: result.keyVersion },
            ].map((row) => (
              <div key={row.label} className="flex justify-between py-1.5 border-b border-monad-border text-sm last:border-b-0">
                <dt className="text-monad-muted font-medium">{row.label}</dt>
                <dd className="font-mono text-xs text-right break-all max-w-[60%]">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      )}
    </div>
  );
}
