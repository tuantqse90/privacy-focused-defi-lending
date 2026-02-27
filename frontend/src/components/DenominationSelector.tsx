import React from 'react';
import { AssetClass, DENOMINATION_SETS } from '@privacy-defi/sdk';
import { formatAmount } from '../utils/format.js';

export interface DenominationSelectorProps {
  assetClass: AssetClass;
  selectedAmount: bigint | null;
  onSelect: (amount: bigint) => void;
}

const LABELS: Record<AssetClass, string[]> = {
  [AssetClass.ETH]: ['0.1 ETH', '1 ETH', '10 ETH', '100 ETH'],
  [AssetClass.STABLECOIN]: ['100', '1K', '10K', '100K'],
  [AssetClass.ERC20]: ['0.1', '1', '10', '100'],
};

export function DenominationSelector({ assetClass, selectedAmount, onSelect }: DenominationSelectorProps) {
  const denominations = DENOMINATION_SETS[assetClass];
  const labels = LABELS[assetClass];

  return (
    <div className="denomination-selector" data-testid="denomination-selector">
      <label>Amount</label>
      <div className="denomination-buttons">
        {denominations.map((denom, i) => (
          <button
            key={denom.toString()}
            type="button"
            className={`denomination-btn ${selectedAmount === denom ? 'denomination-btn-selected' : ''}`}
            onClick={() => onSelect(denom)}
            data-testid={`denom-btn-${i}`}
          >
            {labels[i] ?? formatAmount(denom)}
          </button>
        ))}
      </div>
    </div>
  );
}
