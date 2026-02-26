import { useState, useCallback, useRef } from 'react';
import type { ProofProgress, ProgressCallback } from '@privacy-defi/sdk';

export interface UseProofProgressResult {
  /** Whether a proof is currently being generated. */
  isProving: boolean;
  /** Current proof generation progress (null if not proving). */
  progress: ProofProgress | null;
  /** Active circuit ID being proved (null if not proving). */
  activeCircuit: number | null;
  /** Estimated remaining time in milliseconds (null if unknown). */
  estimatedTimeRemaining: number | null;
  /** Create a progress callback bound to this hook's state. */
  createProgressCallback: () => ProgressCallback;
  /** Reset progress state (called automatically on completion). */
  resetProgress: () => void;
}

export function useProofProgress(): UseProofProgressResult {
  const [isProving, setIsProving] = useState(false);
  const [progress, setProgress] = useState<ProofProgress | null>(null);
  const [activeCircuit, setActiveCircuit] = useState<number | null>(null);
  const [estimatedTimeRemaining, setEstimatedTimeRemaining] = useState<number | null>(null);
  const isMounted = useRef(true);

  const resetProgress = useCallback(() => {
    setIsProving(false);
    setProgress(null);
    setActiveCircuit(null);
    setEstimatedTimeRemaining(null);
  }, []);

  const createProgressCallback = useCallback((): ProgressCallback => {
    return (p: ProofProgress) => {
      if (!isMounted.current) return;
      setProgress(p);

      if (p.stage === 'preparing' || p.stage === 'proving') {
        setIsProving(true);
      }
      if (p.stage === 'done') {
        setIsProving(false);
      }
      if (p.circuitId !== undefined) {
        setActiveCircuit(p.circuitId);
      }
      if (p.estimatedTimeMs !== undefined) {
        setEstimatedTimeRemaining(p.estimatedTimeMs);
      }
    };
  }, []);

  return {
    isProving,
    progress,
    activeCircuit,
    estimatedTimeRemaining,
    createProgressCallback,
    resetProgress,
  };
}
