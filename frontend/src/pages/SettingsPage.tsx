import React from 'react';
import { useAppStore } from '../store/useAppStore.js';
import { DEFAULT_CONFIG } from '../config.js';

export function SettingsPage() {
  const { secretKey, clearSecretKey, txHistory } = useAppStore();

  return (
    <div className="settings-page" data-testid="settings-page">
      <h2>Settings</h2>

      <section className="settings-section">
        <h3>Connection</h3>
        {secretKey ? (
          <div>
            <p>Status: Connected</p>
            <button className="btn btn-danger" onClick={clearSecretKey} data-testid="disconnect-btn">
              Disconnect
            </button>
          </div>
        ) : (
          <p>Not connected</p>
        )}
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
