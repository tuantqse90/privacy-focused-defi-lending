import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../store/useAppStore.js';

const STEP_GRADIENTS = [
  'from-monad-purple to-[#8B6FFF]',
  'from-monad-cyan to-[#00B4D8]',
  'from-monad-success to-[#2DD4BF]',
];

const STEP_KEYS = [
  { titleKey: 'empty.depositTitle', descKey: 'empty.depositDesc' },
  { titleKey: 'empty.borrowTitle', descKey: 'empty.borrowDesc' },
  { titleKey: 'empty.withdrawTitle', descKey: 'empty.withdrawDesc' },
];

export function EmptyDashboard() {
  const { setPage } = useAppStore();
  const { t } = useTranslation('dashboard');

  return (
    <div className="text-center py-8" data-testid="empty-dashboard">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-monad-purple/10 flex items-center justify-center">
        <svg className="w-8 h-8 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        </svg>
      </div>

      <h3 className="text-xl font-semibold mb-2">{t('empty.title')}</h3>
      <p className="text-monad-muted text-sm mb-8 max-w-md mx-auto">
        {t('empty.description')}
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto mb-8">
        {STEP_KEYS.map((step, i) => (
          <div key={step.titleKey} className="glass-card p-5 text-left">
            <div
              className={`w-8 h-8 rounded-lg bg-gradient-to-br ${STEP_GRADIENTS[i]} flex items-center justify-center mb-3`}
            >
              <span className="text-white font-bold text-xs">{i + 1}</span>
            </div>
            <h4 className="font-semibold text-sm mb-1">{t(step.titleKey)}</h4>
            <p className="text-xs text-monad-muted leading-relaxed">{t(step.descKey)}</p>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="px-6 py-2.5 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
        onClick={() => setPage('deposit')}
        data-testid="first-deposit-btn"
      >
        {t('empty.cta')}
      </button>
    </div>
  );
}
