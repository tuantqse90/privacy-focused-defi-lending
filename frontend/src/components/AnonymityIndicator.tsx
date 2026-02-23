import React from 'react';
import type { AnonymityStrength } from '@privacy-defi/react';

export interface AnonymityIndicatorProps {
  strength: AnonymityStrength;
  size: number;
}

function getStrengthClass(strength: AnonymityStrength): string {
  switch (strength) {
    case 'Strong':
      return 'strength-strong';
    case 'Moderate':
      return 'strength-moderate';
    case 'Weak':
      return 'strength-weak';
  }
}

export function AnonymityIndicator({ strength, size }: AnonymityIndicatorProps) {
  return (
    <span className={`anonymity-badge ${getStrengthClass(strength)}`} data-testid="anonymity-indicator">
      Anonymity: {strength} ({size} deposits)
    </span>
  );
}
