import React from 'react';
import { useTranslation } from 'react-i18next';
import { useAccount } from 'wagmi';
import { WalletButton } from '../WalletButton.js';

export function ConnectStep() {
  const { isConnected, address } = useAccount();
  const { t } = useTranslation('onboarding');

  return (
    <div className="text-center max-w-md mx-auto" data-testid="connect-step">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-monad-purple/10 flex items-center justify-center">
        <svg className="w-8 h-8 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a2.25 2.25 0 0 0-2.25-2.25H15a3 3 0 1 1-6 0H5.25A2.25 2.25 0 0 0 3 12m18 0v6a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 9m18 0V6a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 6v3" />
        </svg>
      </div>

      <h2 className="text-2xl font-bold mb-2">{t('connect.title')}</h2>
      <p className="text-monad-muted mb-6 text-sm leading-relaxed">
        {t('connect.description')}
      </p>

      {isConnected ? (
        <div className="glass-card p-4 inline-flex items-center gap-3" data-testid="wallet-connected">
          <div className="w-8 h-8 rounded-full bg-monad-success/20 flex items-center justify-center">
            <svg className="w-5 h-5 text-monad-success" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
            </svg>
          </div>
          <div className="text-left">
            <span className="block text-xs text-monad-muted">{t('connect.connected')}</span>
            <span className="block text-sm font-mono">
              {address ? `${address.slice(0, 6)}...${address.slice(-4)}` : ''}
            </span>
          </div>
        </div>
      ) : (
        <div data-testid="wallet-connect-prompt">
          <WalletButton />
        </div>
      )}
    </div>
  );
}
