import { useState, useCallback } from 'react';
import { type BorrowParams, type OperationResult } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseBorrowResult {
  borrow: (params: BorrowParams) => Promise<OperationResult>;
  isBorrowing: boolean;
  result: OperationResult | null;
  error: Error | null;
  reset: () => void;
}

export function useBorrow(): UseBorrowResult {
  const { client } = usePrivacyContext();
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [result, setResult] = useState<OperationResult | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setIsBorrowing(false);
  }, []);

  const borrow = useCallback(
    async (params: BorrowParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsBorrowing(true);
      setError(null);
      setResult(null);

      try {
        const res = await client.borrow(params);
        setResult(res);
        return res;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        throw error;
      } finally {
        setIsBorrowing(false);
      }
    },
    [client],
  );

  return { borrow, isBorrowing, result, error, reset };
}
