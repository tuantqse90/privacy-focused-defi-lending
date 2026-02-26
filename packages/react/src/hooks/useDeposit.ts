import { useState, useCallback } from 'react';
import { type DepositParams, type OperationResult, type ProofProgress } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseDepositResult {
  deposit: (params: DepositParams) => Promise<OperationResult>;
  isDepositing: boolean;
  txHash: `0x${string}` | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  reset: () => void;
}

export function useDeposit(): UseDepositResult {
  const { client } = usePrivacyContext();
  const [isDepositing, setIsDepositing] = useState(false);
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [proofProgress, setProofProgress] = useState<ProofProgress | null>(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState<number | null>(null);

  const reset = useCallback(() => {
    setTxHash(null);
    setError(null);
    setIsDepositing(false);
    setProofProgress(null);
    setEstimatedTimeRemaining(null);
  }, []);

  const deposit = useCallback(
    async (params: DepositParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsDepositing(true);
      setError(null);
      setTxHash(null);
      setProofProgress(null);
      setEstimatedTimeRemaining(null);

      try {
        const result = await client.deposit({
          ...params,
          onProofProgress: (p) => {
            setProofProgress(p);
            if (p.estimatedTimeMs !== undefined) {
              setEstimatedTimeRemaining(p.estimatedTimeMs);
            }
            params.onProofProgress?.(p);
          },
        });
        setTxHash(result.txHash);
        setProofProgress(null);
        setEstimatedTimeRemaining(null);
        return result;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        throw error;
      } finally {
        setIsDepositing(false);
        setProofProgress(null);
      }
    },
    [client],
  );

  return { deposit, isDepositing, txHash, error, proofProgress, estimatedTimeRemaining, reset };
}
