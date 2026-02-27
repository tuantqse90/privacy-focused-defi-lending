import React from 'react';
import { WalletButton } from './WalletButton.js';
import { usePrivacyKey } from '../hooks/usePrivacyKey.js';

export function ConnectForm() {
  const { status, error, deriveKey, isConnected } = usePrivacyKey();

  return (
    <div className="connect-form" data-testid="connect-form">
      <h2>Connect Wallet</h2>
      <p>Connect your wallet to access your private positions on ShadowLend.</p>

      {status === 'idle' && !isConnected && (
        <WalletButton />
      )}

      {status === 'signing' && (
        <div className="derivation-status derivation-signing" data-testid="derivation-signing">
          <div className="spinner spinner-sm" />
          <span>Sign the message in your wallet to derive your privacy key...</span>
        </div>
      )}

      {status === 'error' && (
        <div className="derivation-status derivation-error" data-testid="derivation-error">
          <p className="error-text">{error ?? 'Failed to derive privacy key'}</p>
          <button onClick={deriveKey} className="btn btn-primary" data-testid="retry-derive-btn">
            Retry Signing
          </button>
        </div>
      )}

      {status === 'derived' && (
        <div className="derivation-status derivation-success" data-testid="derivation-success">
          <span className="status-connected">Privacy key derived successfully</span>
        </div>
      )}

      {isConnected && status === 'idle' && (
        <div className="derivation-status">
          <p>Wallet connected. Deriving privacy key...</p>
          <div className="spinner spinner-sm" />
        </div>
      )}
    </div>
  );
}
