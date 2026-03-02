import React from 'react';
import { useTranslation } from 'react-i18next';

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
  const { t } = useTranslation('common');
  const displayValue = healthFactor === Infinity ? t('health.safe') : healthFactor.toFixed(2);

  return (
    <span
      className={`font-mono font-semibold text-sm ${color}`}
      data-testid="health-display"
      data-health={dataHealth}
    >
      {t('health.prefix')} {displayValue}
    </span>
  );
}
