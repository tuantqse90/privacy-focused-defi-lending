import { useState, useCallback } from 'react';
import { useRepay } from '@privacy-defi/react';
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { PRIVACY_VAULT_ABI, ERC20_ABI } from '@privacy-defi/sdk';
import type { RepayParams, OperationResult, ProofProgress } from '@privacy-defi/sdk';
import { DEFAULT_CONFIG } from '../config.js';

export type RepayStep =
  | 'idle'
  | 'generating-proof'
  | 'approving'
  | 'submitting'
  | 'confirming'
  | 'confirmed'
  | 'error';

const STEP_LABELS: Record<RepayStep, string> = {
  idle: '',
  'generating-proof': 'Generating ZK proof...',
  approving: 'Approve token spend in wallet...',
  submitting: 'Confirm repay in wallet...',
  confirming: 'Waiting for confirmation...',
  confirmed: 'Repay confirmed',
  error: 'Repay failed',
};

export interface UseOnChainRepayResult {
  executeRepay: (params: RepayParams) => Promise<void>;
  step: RepayStep;
  stepLabel: string;
  txHash: `0x${string}` | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  isLoading: boolean;
  reset: () => void;
}

export function useOnChainRepay(): UseOnChainRepayResult {
  const { repay, proofProgress, estimatedTimeRemaining } = useRepay();
  const { writeContractAsync } = useWriteContract();

  const [step, setStep] = useState<RepayStep>('idle');
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [repayTxHash, setRepayTxHash] = useState<`0x${string}` | undefined>(undefined);

  const { isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: repayTxHash,
  });

  if (isConfirmed && step === 'confirming' && repayTxHash) {
    setStep('confirmed');
    setTxHash(repayTxHash);
  }

  const reset = useCallback(() => {
    setStep('idle');
    setTxHash(null);
    setError(null);
    setRepayTxHash(undefined);
  }, []);

  const executeRepay = useCallback(
    async (params: RepayParams) => {
      const vaultAddress = DEFAULT_CONFIG.privacyClient.vaultAddress;

      try {
        setStep('generating-proof');
        setError(null);
        setTxHash(null);
        setRepayTxHash(undefined);

        let proofResult: OperationResult;
        try {
          proofResult = await repay(params);
        } catch (err) {
          throw new Error(`Proof generation failed: ${err instanceof Error ? err.message : String(err)}`);
        }

        if (!proofResult.proof || !proofResult.publicInputs) {
          throw new Error('Proof generation did not return required data');
        }

        // Approve debt token spend
        setStep('approving');
        try {
          const approveHash = await writeContractAsync({
            address: params.note.debtAsset,
            abi: ERC20_ABI,
            functionName: 'approve',
            args: [vaultAddress, params.repayAmount],
          });
          void approveHash;
        } catch (err) {
          throw new Error(`Token approval rejected: ${err instanceof Error ? err.message : String(err)}`);
        }

        // Submit repay tx
        setStep('submitting');
        let hash: `0x${string}`;
        try {
          hash = await writeContractAsync({
            address: vaultAddress,
            abi: PRIVACY_VAULT_ABI,
            functionName: 'repay',
            args: [
              proofResult.proof,
              proofResult.publicInputs,
              params.repayAmount,
              params.note.debtAsset,
            ],
          });
        } catch (err) {
          throw new Error(`Repay transaction rejected: ${err instanceof Error ? err.message : String(err)}`);
        }

        setStep('confirming');
        setRepayTxHash(hash);
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        setStep('error');
      }
    },
    [repay, writeContractAsync],
  );

  const isLoading = step !== 'idle' && step !== 'confirmed' && step !== 'error';

  return {
    executeRepay,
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
