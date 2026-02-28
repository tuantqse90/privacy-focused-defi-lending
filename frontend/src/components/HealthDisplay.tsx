import React from 'react';

export interface HealthDisplayProps {
  healthFactor: number;
  isHealthy: boolean;
}

function getHealthInfo(hf: number): { color: string; dataHealth: string } {
  if (hf === Infinity || hf >= 1.5) return { color: 'text-monad-success', dataHealth: 'green' };
  if (hf >= 1.0) return { color: 'text-monad-warning', dataHealth: 'yellow' };
  return { color: 'text-monad-danger', dataHealth: 'red' };
}

export function HealthDisplay({ healthFactor, isHealthy }: HealthDisplayProps) {
  const { color, dataHealth } = getHealthInfo(healthFactor);
  const displayValue = healthFactor === Infinity ? 'Safe' : healthFactor.toFixed(2);

  return (
    <span
      className={`font-mono font-semibold text-sm ${color}`}
      data-testid="health-display"
      data-health={dataHealth}
    >
      HF: {displayValue}
    </span>
  );
}
