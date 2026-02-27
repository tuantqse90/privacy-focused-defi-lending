import React, { useState } from 'react';
import { useDisconnect } from 'wagmi';
import { useAppStore } from '../store/useAppStore.js';
import { DEFAULT_CONFIG } from '../config.js';
import { WalletButton } from '../components/WalletButton.js';

export function SettingsPage() {
  const { secretKey, walletAddress, clearWallet, setSecretKey, txHistory } = useAppStore();
  const { disconnect } = useDisconnect();
  const [manualKey, setManualKey] = useState('');
  const [manualError, setManualError] = useState('');

  const handleDisconnect = () => {
    disconnect();
    clearWallet();
  };

  const handleManualKey = () => {
    const trimmed = manualKey.trim();
    if (!trimmed) {
      setManualError('Secret key is required');
      return;
    }
    if (!/^0x[0-9a-fA-F]+$/.test(trimmed)) {
      setManualError('Invalid hex format. Must start with 0x');
      return;
    }
    setManualError('');
    setSecretKey(trimmed);
    setManualKey('');
  };

  return (
    <div className="settings-page" data-testid="settings-page">
      <h2>Settings</h2>

      <section className="settings-section">
        <h3>Wallet Connection</h3>
        {walletAddress ? (
          <div>
            <p>
              Status: <span className="status-connected">Connected</span>
            </p>
            <p className="config-display" style={{ marginTop: '0.5rem', marginBottom: '0.75rem' }}>
              {walletAddress}
            </p>
            <button
              className="btn btn-danger"
              onClick={handleDisconnect}
              data-testid="disconnect-btn"
            >
              Disconnect Wallet
            </button>
          </div>
        ) : (
          <div>
            <p style={{ marginBottom: '0.75rem' }}>Not connected</p>
            <WalletButton />
          </div>
        )}
      </section>

      <section className="settings-section">
        <h3>Manual Key Override</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
          For development and testing. Overrides the wallet-derived privacy key.
        </p>
        <div className="form-group" style={{ display: 'flex', gap: '0.5rem' }}>
          <input
            type="password"
            placeholder="0x..."
            value={manualKey}
            onChange={(e) => setManualKey(e.target.value)}
            className="input-field"
            data-testid="manual-key-input"
          />
          <button onClick={handleManualKey} className="btn btn-primary" data-testid="manual-key-btn">
            Set Key
          </button>
        </div>
        {manualError && <p className="error-text" data-testid="manual-key-error">{manualError}</p>}
      </section>

      <section className="settings-section">
        <h3>Configuration</h3>
        <div className="config-display" data-testid="config-display">
          <p>RPC: {DEFAULT_CONFIG.privacyClient.rpcUrl}</p>
          <p>Vault: {DEFAULT_CONFIG.privacyClient.vaultAddress}</p>
          <p>Relayer: {DEFAULT_CONFIG.privacyClient.relayerUrl ?? 'Not configured'}</p>
          <p>Indexer: {DEFAULT_CONFIG.indexerUrl}</p>
        </div>
      </section>

      <section className="settings-section">
        <h3>Transaction History</h3>
        {txHistory.length === 0 ? (
          <p data-testid="no-tx-history">No transactions yet</p>
        ) : (
          <ul className="tx-history" data-testid="tx-history">
            {txHistory.map((tx, i) => (
              <li key={`${tx.txHash}-${i}`}>
                {tx.type} — {tx.status} — {new Date(tx.timestamp).toLocaleString()}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
