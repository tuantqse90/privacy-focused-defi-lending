import React from 'react';
import { ConnectButton } from '@rainbow-me/rainbowkit';

interface WalletButtonProps {
  compact?: boolean;
}

export function WalletButton({ compact = false }: WalletButtonProps) {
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
                className="wallet-button wallet-button-connect"
                data-testid="wallet-connect-btn"
                type="button"
              >
                Connect Wallet
              </button>
            ) : chain.unsupported ? (
              <button
                onClick={openChainModal}
                className="wallet-button wallet-button-wrong-network"
                data-testid="wallet-wrong-network"
                type="button"
              >
                Wrong Network
              </button>
            ) : compact ? (
              <button
                onClick={openAccountModal}
                className="wallet-button wallet-button-connected"
                data-testid="wallet-account-btn"
                type="button"
              >
                <span className="wallet-dot" />
                {account.displayName}
              </button>
            ) : (
              <div className="wallet-connected-info">
                <button
                  onClick={openChainModal}
                  className="wallet-button wallet-button-chain"
                  data-testid="wallet-chain-btn"
                  type="button"
                >
                  {chain.name}
                </button>
                <button
                  onClick={openAccountModal}
                  className="wallet-button wallet-button-connected"
                  data-testid="wallet-account-btn"
                  type="button"
                >
                  <span className="wallet-dot" />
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
