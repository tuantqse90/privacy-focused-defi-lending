import { useState, useCallback } from 'react';
import { useWithdraw } from '@privacy-defi/react';
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { PRIVACY_VAULT_ABI } from '@privacy-defi/sdk';
import type { WithdrawParams, OperationResult, ProofProgress } from '@privacy-defi/sdk';
import { DEFAULT_CONFIG } from '../config.js';

export type WithdrawStep =
  | 'idle'
  | 'generating-proof'
  | 'submitting'
  | 'confirming'
  | 'confirmed'
  | 'error';

const STEP_LABELS: Record<WithdrawStep, string> = {
  idle: '',
  'generating-proof': 'Generating ZK proof...',
  submitting: 'Confirm withdrawal in wallet...',
  confirming: 'Waiting for confirmation...',
  confirmed: 'Withdrawal confirmed',
  error: 'Withdrawal failed',
};

export interface UseOnChainWithdrawResult {
  executeWithdraw: (params: WithdrawParams) => Promise<void>;
  step: WithdrawStep;
  stepLabel: string;
  txHash: `0x${string}` | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  isLoading: boolean;
  reset: () => void;
}

export function useOnChainWithdraw(): UseOnChainWithdrawResult {
  const { withdraw, proofProgress, estimatedTimeRemaining } = useWithdraw();
  const { writeContractAsync } = useWriteContract();

  const [step, setStep] = useState<WithdrawStep>('idle');
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [withdrawTxHash, setWithdrawTxHash] = useState<`0x${string}` | undefined>(undefined);

  const { isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: withdrawTxHash,
  });

  if (isConfirmed && step === 'confirming' && withdrawTxHash) {
    setStep('confirmed');
    setTxHash(withdrawTxHash);
  }

  const reset = useCallback(() => {
    setStep('idle');
    setTxHash(null);
    setError(null);
    setWithdrawTxHash(undefined);
  }, []);

  const executeWithdraw = useCallback(
    async (params: WithdrawParams) => {
      const vaultAddress = DEFAULT_CONFIG.privacyClient.vaultAddress;

      try {
        setStep('generating-proof');
        setError(null);
        setTxHash(null);
        setWithdrawTxHash(undefined);

        let proofResult: OperationResult;
        try {
          proofResult = await withdraw(params);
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
            functionName: 'withdraw',
            args: [proofResult.proof, proofResult.publicInputs],
          });
        } catch (err) {
          throw new Error(`Withdraw transaction rejected: ${err instanceof Error ? err.message : String(err)}`);
        }

        setStep('confirming');
        setWithdrawTxHash(hash);
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        setStep('error');
      }
    },
    [withdraw, writeContractAsync],
  );

  const isLoading = step !== 'idle' && step !== 'confirmed' && step !== 'error';

  return {
    executeWithdraw,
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
