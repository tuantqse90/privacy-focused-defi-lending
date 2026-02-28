import React from 'react';
import { WalletButton } from './WalletButton.js';
import { Spinner } from './Spinner.js';
import { usePrivacyKey } from '../hooks/usePrivacyKey.js';

export function ConnectForm() {
  const { status, error, deriveKey, isConnected } = usePrivacyKey();

  return (
    <div className="glass-card max-w-lg mx-auto mt-8 p-8 text-center" data-testid="connect-form">
      <h2 className="text-xl font-semibold mb-2">Connect Wallet</h2>
      <p className="text-monad-muted text-sm mb-6">Connect your wallet to access your private positions on ShadowLend.</p>

      {status === 'idle' && !isConnected && (
        <WalletButton />
      )}

      {status === 'signing' && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-monad-purple/10 border border-monad-purple/30 text-sm mt-4" data-testid="derivation-signing">
          <Spinner size="sm" />
          <span>Sign the message in your wallet to derive your privacy key...</span>
        </div>
      )}

      {status === 'error' && (
        <div className="flex flex-col items-start gap-2 p-4 rounded-lg bg-monad-danger/10 border border-monad-danger/30 text-sm mt-4" data-testid="derivation-error">
          <p className="text-monad-danger">{error ?? 'Failed to derive privacy key'}</p>
          <button
            onClick={deriveKey}
            className="px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
            data-testid="retry-derive-btn"
          >
            Retry Signing
          </button>
        </div>
      )}

      {status === 'derived' && (
        <div className="flex items-center gap-3 p-4 rounded-lg bg-monad-success/10 border border-monad-success/30 text-sm mt-4" data-testid="derivation-success">
          <span className="text-monad-success">Privacy key derived successfully</span>
        </div>
      )}

      {isConnected && status === 'idle' && (
        <div className="flex items-center gap-3 p-4 rounded-lg border border-monad-border text-sm mt-4">
          <p>Wallet connected. Deriving privacy key...</p>
          <Spinner size="sm" />
        </div>
      )}
    </div>
  );
}
