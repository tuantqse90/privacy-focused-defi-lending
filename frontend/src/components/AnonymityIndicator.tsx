import React from 'react';
import type { AnonymityStrength } from '@privacy-defi/react';

export interface AnonymityIndicatorProps {
  strength: AnonymityStrength;
  size: number;
}

const STRENGTH_STYLES: Record<string, string> = {
  Strong: 'bg-monad-success/15 text-monad-success',
  Moderate: 'bg-monad-warning/15 text-monad-warning',
  Weak: 'bg-monad-danger/15 text-monad-danger',
};

export function AnonymityIndicator({ strength, size }: AnonymityIndicatorProps) {
  return (
    <span className={`px-3 py-1 rounded-full text-xs font-medium ${STRENGTH_STYLES[strength] ?? ''}`} data-testid="anonymity-indicator">
      Anonymity: {strength} ({size} deposits)
    </span>
  );
}
