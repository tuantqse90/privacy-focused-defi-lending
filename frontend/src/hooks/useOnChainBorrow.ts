import { useState, useCallback } from 'react';
import { useBorrow } from '@privacy-defi/react';
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { PRIVACY_VAULT_ABI } from '@privacy-defi/sdk';
import type { BorrowParams, OperationResult, ProofProgress } from '@privacy-defi/sdk';
import { DEFAULT_CONFIG } from '../config.js';

export type BorrowStep =
  | 'idle'
  | 'generating-proof'
  | 'submitting'
  | 'confirming'
  | 'confirmed'
  | 'error';

const STEP_LABELS: Record<BorrowStep, string> = {
  idle: '',
  'generating-proof': 'Generating ZK proof...',
  submitting: 'Confirm borrow in wallet...',
  confirming: 'Waiting for confirmation...',
  confirmed: 'Borrow confirmed',
  error: 'Borrow failed',
};

export interface UseOnChainBorrowResult {
  executeBorrow: (params: BorrowParams) => Promise<void>;
  step: BorrowStep;
  stepLabel: string;
  txHash: `0x${string}` | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  isLoading: boolean;
  reset: () => void;
}

export function useOnChainBorrow(): UseOnChainBorrowResult {
  const { borrow, proofProgress, estimatedTimeRemaining } = useBorrow();
  const { writeContractAsync } = useWriteContract();

  const [step, setStep] = useState<BorrowStep>('idle');
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [borrowTxHash, setBorrowTxHash] = useState<`0x${string}` | undefined>(undefined);

  const { isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: borrowTxHash,
  });

  if (isConfirmed && step === 'confirming' && borrowTxHash) {
    setStep('confirmed');
    setTxHash(borrowTxHash);
  }

  const reset = useCallback(() => {
    setStep('idle');
    setTxHash(null);
    setError(null);
    setBorrowTxHash(undefined);
  }, []);

  const executeBorrow = useCallback(
    async (params: BorrowParams) => {
      const vaultAddress = DEFAULT_CONFIG.privacyClient.vaultAddress;

      try {
        setStep('generating-proof');
        setError(null);
        setTxHash(null);
        setBorrowTxHash(undefined);

        let proofResult: OperationResult;
        try {
          proofResult = await borrow(params);
        } catch (err) {
          throw new Error(`Proof generation failed: ${err instanceof Error ? err.message : String(err)}`);
        }

        if (!proofResult.proof || !proofResult.publicInputs) {
          throw new Error('Proof generation did not return required data');
        }

        setStep('submitting');
        let hash: `0x${string}`;
        try {
          hash = await writeContractAsync({
            address: vaultAddress,
            abi: PRIVACY_VAULT_ABI,
            functionName: 'borrow',
            args: [proofResult.proof, proofResult.publicInputs],
          });
        } catch (err) {
          throw new Error(`Borrow transaction rejected: ${err instanceof Error ? err.message : String(err)}`);
        }

        setStep('confirming');
        setBorrowTxHash(hash);
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        setStep('error');
      }
    },
    [borrow, writeContractAsync],
  );

  const isLoading = step !== 'idle' && step !== 'confirmed' && step !== 'error';

  return {
    executeBorrow,
    step,
    stepLabel: STEP_LABELS[step],
    txHash,
    error,
    proofProgress,
    estimatedTimeRemaining,
    isLoading,
    reset,
  };
}
