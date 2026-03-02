import React, { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { WalletButton } from './WalletButton.js';
import { Spinner } from './Spinner.js';
import { usePrivacyKey } from '../hooks/usePrivacyKey.js';
import { useAnalytics } from '../hooks/useAnalytics.js';

export function ConnectForm() {
  const { t } = useTranslation('onboarding');
  const { status, error, deriveKey, isConnected } = usePrivacyKey();
  const { track } = useAnalytics();
  const trackedRef = useRef(false);

  useEffect(() => {
    if (status === 'derived' && !trackedRef.current) {
      track('wallet_connected');
      trackedRef.current = true;
    }
  }, [status, track]);

  return (
    <div className="glass-card max-w-lg mx-auto mt-8 p-8 text-center" data-testid="connect-form">
      <h2 className="text-xl font-semibold mb-2">{t('connectForm.title')}</h2>
      <p className="text-monad-muted text-sm mb-6">{t('connectForm.description')}</p>

      {status === 'idle' && !isConnected && (
        <WalletButton />
      )}

      {status === 'signing' && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-monad-purple/10 border border-monad-purple/30 text-sm mt-4" data-testid="derivation-signing">
          <Spinner size="sm" />
          <span>{t('connectForm.deriving')}</span>
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-start gap-2 p-4 rounded-lg bg-monad-danger/10 border border-monad-danger/30 text-sm mt-4" data-testid="derivation-error">
          <p className="text-monad-danger">{error ?? t('connectForm.deriveFailed')}</p>
          <button
            onClick={deriveKey}
            className="px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
            data-testid="retry-derive-btn"
          >
            {t('connectForm.retrySigning')}
          </button>
        </div>
      )}

      {status === 'derived' && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-monad-success/10 border border-monad-success/30 text-sm mt-4" data-testid="derivation-success">
          <span className="text-monad-success">{t('connectForm.derivedSuccess')}</span>
        </div>
      )}

      {isConnected && status === 'idle' && (
        <div className="flex items-center gap-3 p-4 rounded-lg border border-monad-border text-sm mt-4">
          <p>{t('connectForm.walletConnected')}</p>
          <Spinner size="sm" />
        </div>
      )}
    </div>
  );
}
