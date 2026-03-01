import React from 'react';
import { useOnboarding } from '../../hooks/useOnboarding.js';
import { OnboardingWizard } from './OnboardingWizard.js';

export function OnboardingOverlay() {
  const {
    isOpen,
    currentStep,
    stepIndex,
    totalSteps,
    progress,
    next,
    back,
    skip,
    complete,
  } = useOnboarding();

  if (!isOpen) return null;

  return (
    <OnboardingWizard
      currentStep={currentStep}
      stepIndex={stepIndex}
      totalSteps={totalSteps}
      progress={progress}
      onNext={next}
      onBack={back}
      onSkip={skip}
      onComplete={complete}
    />
  );
}
