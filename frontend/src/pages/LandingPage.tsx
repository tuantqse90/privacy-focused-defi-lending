import React from 'react';
import { useTranslation } from 'react-i18next';
import { WalletButton } from '../components/WalletButton.js';

const FEATURES = [
  { icon: '🛡', titleKey: 'landing.features.privacy', descKey: 'landing.features.privacyDesc' },
  { icon: '🔒', titleKey: 'landing.features.nonCustodial', descKey: 'landing.features.nonCustodialDesc' },
  { icon: '📚', titleKey: 'landing.features.multiProtocol', descKey: 'landing.features.multiProtocolDesc' },
  { icon: '⚡', titleKey: 'landing.features.zkProofs', descKey: 'landing.features.zkProofsDesc' },
] as const;

export function LandingPage() {
  const { t } = useTranslation('common');

  return (
    <div className="flex flex-col items-center justify-center min-h-[70vh] px-4" data-testid="landing-page">
      <div className="text-center mb-10">
        <h1 className="text-4xl sm:text-5xl font-bold mb-4">
          <span className="text-gradient">ShadowLend</span>
        </h1>
        <p className="text-monad-muted text-lg max-w-md mx-auto mb-8">
          {t('landing.tagline', { defaultValue: 'Privacy-preserving DeFi lending powered by Zero-Knowledge proofs on Monad.' })}
        </p>
        <WalletButton />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 max-w-2xl w-full">
        {FEATURES.map((f) => (
          <div
            key={f.titleKey}
            className="glass-card p-5 hover:border-monad-purple hover:shadow-lg hover:shadow-monad-purple/10 hover:-translate-y-0.5 transition-all"
            data-testid="feature-card"
          >
            <span className="text-2xl mb-2 block" aria-hidden="true">{f.icon}</span>
            <h2 className="font-semibold text-sm mb-1">{t(f.titleKey, { defaultValue: f.titleKey.split('.').pop() })}</h2>
            <p className="text-monad-muted text-xs">{t(f.descKey, { defaultValue: f.descKey.split('.').pop() })}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
