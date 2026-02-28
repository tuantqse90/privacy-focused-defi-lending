import React from 'react';
import type { ProofProgress } from '@privacy-defi/sdk';

export interface ProofProgressBarProps {
  progress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
}

const STAGE_LABELS: Record<string, string> = {
  preparing: 'Preparing inputs...',
  proving: 'Generating ZK proof...',
  done: 'Proof complete',
};

function formatTime(ms: number): string {
  const seconds = Math.ceil(ms / 1000);
  return `~${seconds}s remaining`;
}

export function ProofProgressBar({ progress, estimatedTimeRemaining }: ProofProgressBarProps) {
  if (!progress) return null;

  const label = STAGE_LABELS[progress.stage] ?? progress.stage;
  const percent = Math.min(100, Math.max(0, progress.percent));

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
