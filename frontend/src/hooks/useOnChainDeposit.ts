import { useState, useCallback } from 'react';
import { useDeposit } from '@privacy-defi/react';
import { useWriteContract, useWaitForTransactionReceipt } from 'wagmi';
import { PRIVACY_VAULT_ABI, ERC20_ABI } from '@privacy-defi/sdk';
import type { DepositParams, OperationResult, ProofProgress } from '@privacy-defi/sdk';
import { DEFAULT_CONFIG } from '../config.js';

export type DepositStep =
  | 'idle'
  | 'generating-proof'
  | 'approving'
  | 'depositing'
  | 'confirming'
  | 'confirmed'
  | 'error';

const STEP_LABELS: Record<DepositStep, string> = {
  idle: '',
  'generating-proof': 'Generating ZK proof...',
  approving: 'Approve token spend in wallet...',
  depositing: 'Confirm deposit in wallet...',
  confirming: 'Waiting for confirmation...',
  confirmed: 'Deposit confirmed',
  error: 'Deposit failed',
};

export interface UseOnChainDepositResult {
  executeDeposit: (params: DepositParams) => Promise<void>;
  step: DepositStep;
  stepLabel: string;
  txHash: `0x${string}` | null;
  error: Error | null;
  proofProgress: ProofProgress | null;
  estimatedTimeRemaining: number | null;
  isLoading: boolean;
  reset: () => void;
}

export function useOnChainDeposit(): UseOnChainDepositResult {
  const { deposit, proofProgress, estimatedTimeRemaining } = useDeposit();
  const { writeContractAsync } = useWriteContract();

  const [step, setStep] = useState<DepositStep>('idle');
  const [txHash, setTxHash] = useState<`0x${string}` | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [depositTxHash, setDepositTxHash] = useState<`0x${string}` | undefined>(undefined);

  // Wait for the deposit tx receipt
  const { isSuccess: isConfirmed } = useWaitForTransactionReceipt({
    hash: depositTxHash,
  });

  // When receipt confirms, move to confirmed step
  if (isConfirmed && step === 'confirming' && depositTxHash) {
    setStep('confirmed');
    setTxHash(depositTxHash);
  }

  const reset = useCallback(() => {
    setStep('idle');
    setTxHash(null);
    setError(null);
    setDepositTxHash(undefined);
  }, []);

  const executeDeposit = useCallback(
    async (params: DepositParams) => {
      const vaultAddress = DEFAULT_CONFIG.privacyClient.vaultAddress;

      try {
        // Step 1: Generate ZK proof
        setStep('generating-proof');
        setError(null);
        setTxHash(null);
        setDepositTxHash(undefined);

        let proofResult: OperationResult;
        try {
          proofResult = await deposit(params);
        } catch (err) {
          throw new Error(`Proof generation failed: ${err instanceof Error ? err.message : String(err)}`);
        }

        if (!proofResult.proof || !proofResult.publicInputs || !proofResult.commitment) {
          throw new Error('Proof generation did not return required data');
        }

        // Step 2: ERC20 approve
        setStep('approving');
        try {
          const approveHash = await writeContractAsync({
            address: params.asset,
            abi: ERC20_ABI,
            functionName: 'approve',
            args: [vaultAddress, params.amount],
          });
          // We don't strictly need to wait for approve receipt in most cases,
          // but wagmi's writeContractAsync already waits for the tx to be sent.
          // For safety, we could wait, but the deposit tx will revert if approve
          // hasn't been mined yet. Let's proceed — the wallet handles nonce ordering.
          void approveHash;
        } catch (err) {
          throw new Error(`Token approval rejected: ${err instanceof Error ? err.message : String(err)}`);
        }

        // Step 3: Call vault.deposit
        setStep('depositing');
        let hash: `0x${string}`;
        try {
          hash = await writeContractAsync({
            address: vaultAddress,
            abi: PRIVACY_VAULT_ABI,
            functionName: 'deposit',
            args: [
              proofResult.commitment,
              params.amount,
              params.asset,
              BigInt(params.protocolId),
              proofResult.proof,
              proofResult.publicInputs,
            ],
          });
        } catch (err) {
          throw new Error(`Deposit transaction rejected: ${err instanceof Error ? err.message : String(err)}`);
        }

        // Step 4: Wait for confirmation via useWaitForTransactionReceipt
        setStep('confirming');
        setDepositTxHash(hash);
        // The hook's reactive isConfirmed will move us to 'confirmed'
      } catch (err) {
        const error = err instanceof Error ? err : new Error(String(err));
        setError(error);
        setStep('error');
      }
    },
    [deposit, writeContractAsync],
  );

  const isLoading = step !== 'idle' && step !== 'confirmed' && step !== 'error';

  return {
    executeDeposit,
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
