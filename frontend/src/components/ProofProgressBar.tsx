import React from 'react';
import { useTranslation } from 'react-i18next';
import type { ProofProgress } from '@privacy-defi/sdk';

export interface ProofProgressBarProps {
  progress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
}

const STAGE_KEYS: Record<string, string> = {
  preparing: 'proof.preparing',
  proving: 'proof.generating',
  done: 'proof.complete',
};

export function ProofProgressBar({ progress, estimatedTimeRemaining }: ProofProgressBarProps) {
  const { t } = useTranslation('deposit');

  if (!progress) return null;

  const stageKey = STAGE_KEYS[progress.stage];
  const label = stageKey ? t(stageKey) : progress.stage;
  const percent = Math.min(100, Math.max(0, progress.percent));

  const formatTime = (ms: number): string => {
    const seconds = Math.ceil(ms / 1000);
    return t('proof.remaining', { seconds });
  };

  return (
    <div className="my-3 max-w-lg" data-testid="proof-progress">
      <div className="flex justify-between text-xs text-monad-muted mb-1">
        <span data-testid="proof-stage">{label}</span>
        {estimatedTimeRemaining != null && estimatedTimeRemaining > 0 && (
          <span data-testid="proof-time">{formatTime(estimatedTimeRemaining)}</span>
        )}
      </div>
      <div className="h-1.5 bg-monad-surface border border-monad-border rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-monad-purple to-monad-cyan rounded-full transition-all duration-300"
          style={{ width: `${percent}%` }}
          data-testid="proof-fill"
        />
      </div>
    </div>
  );
}
