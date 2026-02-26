import { useState, useCallback } from 'react';
import { type RepayParams, type OperationResult, type ProofProgress } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseRepayResult {
  repay: (params: RepayParams) => Promise<OperationResult>;
  isRepaying: boolean;
  result: OperationResult | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  reset: () => void;
}

export function useRepay(): UseRepayResult {
  const { client } = usePrivacyContext();
  const [isRepaying, setIsRepaying] = useState(false);
  const [result, setResult] = useState<OperationResult | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [proofProgress, setProofProgress] = useState<ProofProgress | null>(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState<number | null>(null);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setIsRepaying(false);
    setProofProgress(null);
    setEstimatedTimeRemaining(null);
  }, []);

  const repay = useCallback(
    async (params: RepayParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsRepaying(true);
      setError(null);
      setResult(null);
      setProofProgress(null);
      setEstimatedTimeRemaining(null);

      try {
        const res = await client.repay({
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
        setIsRepaying(false);
        setProofProgress(null);
      }
    },
    [client],
  );

  return { repay, isRepaying, result, error, proofProgress, estimatedTimeRemaining, reset };
}
