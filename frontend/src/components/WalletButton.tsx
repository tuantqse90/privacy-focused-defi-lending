import React from 'react';
import { useTranslation } from 'react-i18next';
import { ConnectButton } from '@rainbow-me/rainbowkit';

interface WalletButtonProps {
  compact?: boolean;
}

export function WalletButton({ compact = false }: WalletButtonProps) {
  const { t } = useTranslation('common');

  return (
    <ConnectButton.Custom>
      {({ account, chain, openAccountModal, openChainModal, openConnectModal, mounted }) => {
        const connected = mounted && account && chain;

        return (
          <div
            {...(!mounted && {
              'aria-hidden': true,
              style: { opacity: 0, pointerEvents: 'none' as const, userSelect: 'none' as const },
            })}
          >
            {!connected ? (
              <button
                onClick={openConnectModal}
                className="px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
                data-testid="wallet-connect-btn"
                type="button"
              >
                {t('wallet.connect')}
              </button>
            ) : chain.unsupported ? (
              <button
                onClick={openChainModal}
                className="px-4 py-2 rounded-lg font-medium text-sm text-white bg-monad-danger hover:bg-red-600 transition-colors"
                data-testid="wallet-wrong-network"
                type="button"
              >
                {t('wallet.wrongNetwork')}
              </button>
            ) : compact ? (
              <button
                onClick={openAccountModal}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors"
                data-testid="wallet-account-btn"
                type="button"
              >
                <span className="w-2 h-2 rounded-full bg-monad-success" />
                {account.displayName}
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={openChainModal}
                  className="px-3 py-2 rounded-lg text-xs font-medium bg-monad-surface border border-monad-border text-monad-muted hover:border-monad-purple hover:text-monad-text transition-colors"
                  data-testid="wallet-chain-btn"
                  type="button"
                >
                  {chain.name}
                </button>
                <button
                  onClick={openAccountModal}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-medium bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors"
                  data-testid="wallet-account-btn"
                  type="button"
                >
                  <span className="w-2 h-2 rounded-full bg-monad-success" />
                  {account.displayName}
                </button>
              </div>
            )}
          </div>
        );
      }}
    </ConnectButton.Custom>
  );
}
