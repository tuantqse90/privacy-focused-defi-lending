import { useState, useCallback } from 'react';
import { type BorrowParams, type OperationResult, type ProofProgress } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseBorrowResult {
  borrow: (params: BorrowParams) => Promise<OperationResult>;
  isBorrowing: boolean;
  result: OperationResult | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  reset: () => void;
}

export function useBorrow(): UseBorrowResult {
  const { client } = usePrivacyContext();
  const [isBorrowing, setIsBorrowing] = useState(false);
  const [result, setResult] = useState<OperationResult | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [proofProgress, setProofProgress] = useState<ProofProgress | null>(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState<number | null>(null);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setIsBorrowing(false);
    setProofProgress(null);
    setEstimatedTimeRemaining(null);
  }, []);

  const borrow = useCallback(
    async (params: BorrowParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsBorrowing(true);
      setError(null);
      setResult(null);
      setProofProgress(null);
      setEstimatedTimeRemaining(null);

      try {
        const res = await client.borrow({
          ...params,
          onProofProgress: (p) => {
            setProofProgress(p);
            if (p.estimatedTimeMs !== undefined) {
              setEstimatedTimeRemaining(p.estimatedTimeMs);
            }
            params.onProofProgress?.(p);
          },
        });
        setResult(res);
        setProofProgress(null);
        setEstimatedTimeRemaining(null);
        return res;
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        throw error;
      } finally {
        setIsBorrowing(false);
        setProofProgress(null);
      }
    },
    [client],
  );

  return { borrow, isBorrowing, result, error, proofProgress, estimatedTimeRemaining, reset };
}
