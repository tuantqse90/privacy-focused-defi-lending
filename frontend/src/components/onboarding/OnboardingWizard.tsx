import React from 'react';
import { useTranslation } from 'react-i18next';
import type { OnboardingStep } from '../../hooks/useOnboarding.js';
import { WelcomeStep } from './WelcomeStep.js';
import { ConnectStep } from './ConnectStep.js';
import { SignStep } from './SignStep.js';
import { DepositGuideStep } from './DepositGuideStep.js';

interface OnboardingWizardProps {
  currentStep: OnboardingStep;
  stepIndex: number;
  totalSteps: number;
  progress: number;
  onNext: () => void;
  onBack: () => void;
  onSkip: () => void;
  onComplete: () => void;
}

const STEP_ORDER: OnboardingStep[] = ['welcome', 'connect', 'sign', 'deposit-guide'];

const STEP_LABEL_KEYS: Record<OnboardingStep, string> = {
  welcome: 'wizard.welcome',
  connect: 'wizard.connect',
  sign: 'wizard.privacyKey',
  'deposit-guide': 'wizard.getStarted',
};

export function OnboardingWizard({
  currentStep,
  stepIndex,
  totalSteps,
  progress,
  onNext,
  onBack,
  onSkip,
  onComplete,
}: OnboardingWizardProps) {
  const { t } = useTranslation('onboarding');
  const { t: tCommon } = useTranslation('common');
  const isFirstStep = stepIndex === 0;
  const isLastStep = stepIndex === totalSteps - 1;

  return (
    <div
      className="fixed inset-0 z-[9998] flex items-center justify-center bg-monad-bg/80 backdrop-blur-sm p-4"
      data-testid="onboarding-wizard"
    >
      <div className="glass-card w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 sm:p-8 relative">
        {/* Skip button */}
        <button
          type="button"
          className="absolute top-4 right-4 text-monad-muted hover:text-monad-text text-xs transition-colors"
          onClick={onSkip}
          data-testid="onboarding-skip"
        >
          {tCommon('actions.skip')}
        </button>

        {/* Progress bar */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-2">
            {STEP_ORDER.map((key, i) => (
              <span
                key={key}
                className={`text-xs font-medium transition-colors ${
                  i <= stepIndex ? 'text-monad-purple' : 'text-monad-muted'
                }`}
              >
                {t(STEP_LABEL_KEYS[key])}
              </span>
            ))}
          </div>
          <div className="h-1.5 bg-monad-border rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-monad-purple to-[#8B6FFF] rounded-full transition-all duration-500"
              style={{ width: `${progress}%` }}
              data-testid="onboarding-progress"
            />
          </div>
        </div>

        {/* Step content */}
        <div className="py-4">
          {currentStep === 'welcome' && <WelcomeStep />}
          {currentStep === 'connect' && <ConnectStep />}
          {currentStep === 'sign' && <SignStep />}
          {currentStep === 'deposit-guide' && <DepositGuideStep onGoToDeposit={onComplete} />}
        </div>

        {/* Navigation buttons */}
        <div className="flex items-center justify-between mt-6 pt-4 border-t border-monad-border">
          <button
            type="button"
            className={`px-4 py-2 rounded-lg text-sm font-medium transition-all ${
              isFirstStep
                ? 'invisible'
                : 'text-monad-text bg-monad-surface border border-monad-border hover:border-monad-purple'
            }`}
            onClick={onBack}
            disabled={isFirstStep}
            data-testid="onboarding-back"
          >
            {tCommon('actions.back')}
          </button>

          {!isLastStep && (
            <button
              type="button"
              className="px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
              onClick={onNext}
              data-testid="onboarding-next"
            >
              {tCommon('actions.next')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
