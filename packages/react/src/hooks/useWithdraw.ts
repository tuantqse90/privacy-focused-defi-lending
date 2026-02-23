import { useState, useCallback } from 'react';
import { type WithdrawParams, type OperationResult } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseWithdrawResult {
  withdraw: (params: WithdrawParams) => Promise<OperationResult>;
  isWithdrawing: boolean;
  result: OperationResult | null;
  error: Error | null;
  reset: () => void;
}

export function useWithdraw(): UseWithdrawResult {
  const { client } = usePrivacyContext();
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [result, setResult] = useState<OperationResult | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setIsWithdrawing(false);
  }, []);

  const withdraw = useCallback(
    async (params: WithdrawParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsWithdrawing(true);
      setError(null);
      setResult(null);

      try {
        const res = await client.withdraw(params);
        setResult(res);
        return res;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        throw error;
      } finally {
        setIsWithdrawing(false);
      }
    },
    [client],
  );

  return { withdraw, isWithdrawing, result, error, reset };
}
