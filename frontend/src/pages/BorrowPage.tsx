import React from 'react';
import { useTranslation } from 'react-i18next';
import { BorrowForm } from '../components/BorrowForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { Shield, Heart, Wallet, AlertTriangle } from 'lucide-react';

export function BorrowPage() {
  const { t } = useTranslation('borrow');
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="borrow-page">
      <h2 className="text-2xl font-semibold mb-2">{t('title')}</h2>
      <p className="text-monad-muted text-sm mb-6">{t('description')}</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <BorrowForm />
        </div>
        <div className="space-y-4" data-testid="borrow-info">
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5">
            <h3 className="text-sm font-semibold text-monad-text mb-3">{t('howItWorks.title')}</h3>
            <ol className="space-y-3 text-xs text-monad-muted leading-relaxed list-decimal list-inside">
              <li>{t('howItWorks.step1')}</li>
              <li>{t('howItWorks.step2')}</li>
              <li>{t('howItWorks.step3')}</li>
              <li>{t('howItWorks.step4')}</li>
            </ol>
          </div>
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <Shield size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('info.loanTitle')}</strong> — {t('info.loanDesc')}</p>
            </div>
            <div className="flex items-start gap-3">
              <Heart size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('info.healthTitle')}</strong> — {t('info.healthDesc')}</p>
            </div>
            <div className="flex items-start gap-3">
              <Wallet size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('info.recipientTitle')}</strong> — {t('info.recipientDesc')}</p>
            </div>
          </div>
          <div className="rounded-xl bg-yellow-500/5 border border-yellow-500/20 p-4 flex items-start gap-3">
            <AlertTriangle size={16} className="text-yellow-500 mt-0.5 shrink-0" />
            <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('warningLabel')}</strong> {t('warning')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
