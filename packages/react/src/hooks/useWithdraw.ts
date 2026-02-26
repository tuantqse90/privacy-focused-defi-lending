import { useState, useCallback } from 'react';
import { type WithdrawParams, type OperationResult, type ProofProgress } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseWithdrawResult {
  withdraw: (params: WithdrawParams) => Promise<OperationResult>;
  isWithdrawing: boolean;
  result: OperationResult | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  reset: () => void;
}

export function useWithdraw(): UseWithdrawResult {
  const { client } = usePrivacyContext();
  const [isWithdrawing, setIsWithdrawing] = useState(false);
  const [result, setResult] = useState<OperationResult | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [proofProgress, setProofProgress] = useState<ProofProgress | null>(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState<number | null>(null);

  const reset = useCallback(() => {
    setResult(null);
    setError(null);
    setIsWithdrawing(false);
    setProofProgress(null);
    setEstimatedTimeRemaining(null);
  }, []);

  const withdraw = useCallback(
    async (params: WithdrawParams): Promise<OperationResult> => {
      if (!client) throw new Error('Client not connected');
      setIsWithdrawing(true);
      setError(null);
      setResult(null);
      setProofProgress(null);
      setEstimatedTimeRemaining(null);

      try {
        const res = await client.withdraw({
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
        setIsWithdrawing(false);
        setProofProgress(null);
      }
    },
    [client],
  );

  return { withdraw, isWithdrawing, result, error, proofProgress, estimatedTimeRemaining, reset };
}
