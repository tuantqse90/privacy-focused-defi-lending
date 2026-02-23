import { useState, useEffect, useRef } from 'react';
import { type Note, type HealthFactorResult, computeHealthFactor } from '@privacy-defi/sdk';

/** Mock oracle prices for local computation (Phase 6 will use real oracles). */
const SCALE = BigInt('1000000000000000000'); // 1e18
const DEFAULT_PRICE_COLLATERAL = 2000n * SCALE; // $2000 (18 decimals)
const DEFAULT_PRICE_DEBT = 1n * SCALE; // $1 (18 decimals)
const DEFAULT_LT = (SCALE * 80n) / 100n; // 80% LT as fraction * SCALE_FACTOR (8e17)

export interface UseHealthFactorOptions {
  priceCollateral?: bigint;
  priceDebt?: bigint;
  liquidationThreshold?: bigint;
  refreshIntervalMs?: number;
}

export interface UseHealthFactorResult {
  healthFactor: number;
  isHealthy: boolean;
  isLoading: boolean;
}

export function useHealthFactor(
  note: Note | null,
  opts?: UseHealthFactorOptions,
): UseHealthFactorResult {
  const [result, setResult] = useState<HealthFactorResult | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const priceCollateral = opts?.priceCollateral ?? DEFAULT_PRICE_COLLATERAL;
  const priceDebt = opts?.priceDebt ?? DEFAULT_PRICE_DEBT;
  const lt = opts?.liquidationThreshold ?? DEFAULT_LT;
  const refreshMs = opts?.refreshIntervalMs;

  useEffect(() => {
    const compute = () => {
      if (!note) {
        setResult(null);
        setIsLoading(false);
        return;
      }

      const hf = computeHealthFactor(note.amount, priceCollateral, note.debt, priceDebt, lt);
      setResult(hf);
      setIsLoading(false);
    };

    compute();

    if (refreshMs && refreshMs > 0) {
      intervalRef.current = setInterval(compute, refreshMs);
    }

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [note, priceCollateral, priceDebt, lt, refreshMs]);

  return {
    healthFactor: result?.healthFactor ?? Infinity,
    isHealthy: result?.isHealthy ?? true,
    isLoading,
  };
}
