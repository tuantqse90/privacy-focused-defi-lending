import { useState, useCallback } from 'react';
import { type DepositParams, type OperationResult } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseDepositResult {
  deposit: (params: DepositParams) => Promise<OperationResult>;
  isDepositing: boolean;
  txHash: `0x${string}` | null;
  error: Error | null;
  reset: () => void;
}

export function useDeposit(): UseDepositResult {
  const { client } = usePrivacyContext();
  const [isDepositing, setIsDepositing] = useState(false);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<Error | null>(null);

  const reset = useCallback(() => {
    setTxHash(null);
    setError(null);
    setIsDepositing(false);
  }, []);

  const deposit = useCallback(
    async (params: DepositParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsDepositing(true);
      setError(null);
      setTxHash(null);

      try {
        const result = await client.deposit(params);
        setTxHash(result.txHash);
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        throw error;
      } finally {
        setIsDepositing(false);
      }
    },
    [client],
  );

  return { deposit, isDepositing, txHash, error, reset };
}
