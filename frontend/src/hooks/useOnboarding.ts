import { useState, useCallback, useMemo, useEffect } from 'react';
import { useAccount } from 'wagmi';
import { useAppStore } from '../store/useAppStore.js';

export type OnboardingStep = 'welcome' | 'connect' | 'sign' | 'deposit-guide';

const STEPS: OnboardingStep[] = ['welcome', 'connect', 'sign', 'deposit-guide'];

export interface UseOnboardingResult {
  /** Whether the onboarding wizard should be shown. */
  isOpen: boolean;
  /** Whether onboarding is currently in progress (suppresses auto-derive). */
  onboardingInProgress: boolean;
  /** Current step. */
  currentStep: OnboardingStep;
  /** Current step index (0-based). */
  stepIndex: number;
  /** Total number of steps. */
  totalSteps: number;
  /** Progress percentage (0-100). */
  progress: number;
  /** Go to the next step. */
  next: () => void;
  /** Go to the previous step. */
  back: () => void;
  /** Skip and close the wizard. */
  skip: () => void;
  /** Complete the wizard (called after final step). */
  complete: () => void;
}

export function useOnboarding(): UseOnboardingResult {
  const { address, isConnected } = useAccount();
  const { secretKey, onboardingCompleted, markOnboardingComplete } = useAppStore();
  const [stepIndex, setStepIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);

  const walletKey = address?.toLowerCase() ?? '';
  const hasCompleted = walletKey ? onboardingCompleted[walletKey] === true : false;

  // Show wizard for new users who haven't completed or dismissed
  const isOpen = !dismissed && !hasCompleted && !secretKey;

  const onboardingInProgress = isOpen;

  // Auto-advance: when wallet connects during step 1 (connect), go to step 2
  useEffect(() => {
    if (isConnected && stepIndex === 1) {
      setStepIndex(2);
    }
  }, [isConnected, stepIndex]);

  // Auto-advance: when key is derived during step 2 (sign), go to step 3
  useEffect(() => {
    if (secretKey && stepIndex === 2) {
      setStepIndex(3);
    }
  }, [secretKey, stepIndex]);

  const next = useCallback(() => {
    setStepIndex((prev) => Math.min(prev + 1, STEPS.length - 1));
  }, []);

  const back = useCallback(() => {
    setStepIndex((prev) => Math.max(prev - 1, 0));
  }, []);

  const skip = useCallback(() => {
    setDismissed(true);
    if (walletKey) {
      markOnboardingComplete(walletKey);
    }
  }, [walletKey, markOnboardingComplete]);

  const complete = useCallback(() => {
    setDismissed(true);
    if (walletKey) {
      markOnboardingComplete(walletKey);
    }
  }, [walletKey, markOnboardingComplete]);

  const currentStep = STEPS[stepIndex];
  const progress = useMemo(
    () => Math.round(((stepIndex + 1) / STEPS.length) * 100),
    [stepIndex],
  );

  return {
    isOpen,
    onboardingInProgress,
    currentStep,
    stepIndex,
    totalSteps: STEPS.length,
    progress,
    next,
    back,
    skip,
    complete,
  };
}
