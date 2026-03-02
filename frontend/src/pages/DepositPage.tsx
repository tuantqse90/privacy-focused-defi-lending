import React from 'react';
import { useTranslation } from 'react-i18next';
import { DepositForm } from '../components/DepositForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { Shield, Eye, Layers, Lightbulb } from 'lucide-react';

export function DepositPage() {
  const { t } = useTranslation('deposit');
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="deposit-page">
      <h2 className="text-2xl font-semibold mb-2">{t('title')}</h2>
      <p className="text-monad-muted text-sm mb-6">{t('description')}</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <DepositForm />
        </div>
        <div className="space-y-4" data-testid="deposit-info">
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
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('info.privacyTitle')}</strong> — {t('info.privacyDesc')}</p>
            </div>
            <div className="flex items-start gap-3">
              <Eye size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('info.custodyTitle')}</strong> — {t('info.custodyDesc')}</p>
            </div>
            <div className="flex items-start gap-3">
              <Layers size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('info.anonymityTitle')}</strong> — {t('info.anonymityDesc')}</p>
            </div>
          </div>
          <div className="rounded-xl bg-monad-purple/5 border border-monad-purple/20 p-4 flex items-start gap-3">
            <Lightbulb size={16} className="text-monad-purple mt-0.5 shrink-0" />
            <p className="text-xs text-monad-muted"><strong className="text-monad-text">{t('tipLabel')}</strong> {t('tip')}</p>
          </div>
        </div>
      </div>
    </div>
  );
}
