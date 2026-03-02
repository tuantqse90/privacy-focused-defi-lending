import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../../store/useAppStore.js';

const STEP_COLORS = [
  'from-monad-purple to-[#8B6FFF]',
  'from-monad-cyan to-[#00B4D8]',
  'from-monad-success to-[#2DD4BF]',
  'from-monad-orange to-[#FB923C]',
];

const STEP_TITLES = ['deposit', 'borrow', 'repay', 'withdraw'] as const;

interface DepositGuideStepProps {
  onGoToDeposit?: () => void;
}

export function DepositGuideStep({ onGoToDeposit }: DepositGuideStepProps) {
  const { setPage } = useAppStore();
  const { t } = useTranslation('onboarding');

  const handleGoToDeposit = () => {
    setPage('deposit');
    onGoToDeposit?.();
  };

  return (
    <div className="text-center max-w-lg mx-auto" data-testid="deposit-guide-step">
      <h2 className="text-2xl font-bold mb-2">{t('depositGuide.title')}</h2>
      <p className="text-monad-muted mb-6 text-sm">
        {t('depositGuide.description')}
      </p>

      <div className="space-y-3 mb-6">
        {STEP_TITLES.map((key, i) => (
          <div key={key} className="glass-card p-4 flex items-center gap-4 text-left">
            <div
              className={`w-10 h-10 rounded-xl bg-gradient-to-br ${STEP_COLORS[i]} flex items-center justify-center shrink-0`}
            >
              <span className="text-white font-bold text-sm">{i + 1}</span>
            </div>
            <div>
              <h4 className="font-semibold text-sm">{t(`depositGuide.step${i + 1}Title`)}</h4>
              <p className="text-xs text-monad-muted leading-relaxed">{t(`depositGuide.step${i + 1}`)}</p>
            </div>
            {i < STEP_TITLES.length - 1 && (
              <div className="absolute left-[2.25rem] mt-10 w-px h-3 bg-monad-border hidden sm:block" />
            )}
          </div>
        ))}
      </div>

      <div className="glass-card p-4 mb-6 text-left">
        <h4 className="font-semibold text-sm mb-1">{t('depositGuide.denomTitle')}</h4>
        <p className="text-xs text-monad-muted leading-relaxed">
          {t('depositGuide.denomDesc')}
        </p>
      </div>

      <button
        type="button"
        className="px-6 py-2.5 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
        onClick={handleGoToDeposit}
        data-testid="go-to-deposit-btn"
      >
        {t('depositGuide.goToDeposit')}
      </button>
    </div>
  );
}
