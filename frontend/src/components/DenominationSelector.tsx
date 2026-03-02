import React from 'react';
import { useTranslation } from 'react-i18next';
import { AssetClass, DENOMINATION_SETS } from '@privacy-defi/sdk';
import { formatAmount } from '../utils/format.js';
import { InfoTooltip } from './InfoTooltip.js';
import { useTooltip } from '../content/tooltips.js';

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
  const { t } = useTranslation('common');
  const tooltipContent = useTooltip('denominations');

  return (
    <div className="mb-4" data-testid="denomination-selector">
      <div className="flex items-center gap-1 mb-2">
        <label className="block text-sm text-monad-muted">{t('labels.amount')}</label>
        <InfoTooltip content={tooltipContent} />
      </div>
      <div className="grid grid-cols-2 sm:flex sm:gap-2 gap-2">
        {denominations.map((denom, i) => {
          const isSelected = selectedAmount === denom;
          return (
            <button
              key={denom.toString()}
              type="button"
              className={`px-4 py-2 min-h-[48px] sm:min-h-0 rounded-lg font-mono text-sm border transition-all ${
                isSelected
                  ? 'border-monad-purple bg-monad-purple/10 shadow-[0_0_0_2px_rgba(110,84,255,0.2)] text-monad-text'
                  : 'border-monad-border bg-monad-surface text-monad-text hover:border-monad-purple'
              }`}
              onClick={() => onSelect(denom)}
              data-testid={`denom-btn-${i}`}
              data-selected={isSelected ? 'true' : undefined}
            >
              {labels[i] ?? formatAmount(denom)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
