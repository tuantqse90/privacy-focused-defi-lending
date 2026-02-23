import { useState, useCallback } from 'react';
import { type RepayParams, type OperationResult } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseRepayResult {
  repay: (params: RepayParams) => Promise<OperationResult>;
  isRepaying: boolean;
  result: OperationResult | null;
  error: Error | null;
  reset: () => void;
}

export function useRepay(): UseRepayResult {
  const { client } = usePrivacyContext();
  const [isRepaying, setIsRepaying] = useState(false);
  const [result, setResult] = useState<OperationResult | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setIsRepaying(false);
  }, []);

  const repay = useCallback(
    async (params: RepayParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsRepaying(true);
      setError(null);
      setResult(null);

      try {
        const res = await client.repay(params);
        setResult(res);
        return res;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        throw error;
      } finally {
        setIsRepaying(false);
      }
    },
    [client],
  );

  return { repay, isRepaying, result, error, reset };
}
