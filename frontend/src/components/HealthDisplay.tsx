import React from 'react';

export interface HealthDisplayProps {
  healthFactor: number;
  isHealthy: boolean;
}

function getHealthColor(hf: number): string {
  if (hf === Infinity) return 'health-green';
  if (hf >= 1.5) return 'health-green';
  if (hf >= 1.0) return 'health-yellow';
  return 'health-red';
}

export function HealthDisplay({ healthFactor, isHealthy }: HealthDisplayProps) {
  const colorClass = getHealthColor(healthFactor);
  const displayValue = healthFactor === Infinity ? 'Safe' : healthFactor.toFixed(2);

  return (
    <span className={`health-display ${colorClass}`} data-testid="health-display">
      HF: {displayValue}
    </span>
  );
}
