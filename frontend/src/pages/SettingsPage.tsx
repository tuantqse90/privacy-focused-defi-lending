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
  const [backupPassword, setBackupPassword] = useState('');
  const [backupStatus, setBackupStatus] = useState('');
  const [viewKeyExport, setViewKeyExport] = useState('');
  const [viewKeyCopied, setViewKeyCopied] = useState(false);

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

  const handleExportViewKey = () => {
    // Placeholder: in production this would call useViewKey().exportBundle()
    const bundle = {
      note: 'View key export requires a connected privacy client with viewKeySeed configured.',
      publicKey: secretKey ? `vk_${secretKey.slice(2, 18)}...` : 'N/A',
      exportedAt: new Date().toISOString(),
    };
    const json = JSON.stringify(bundle, null, 2);
    setViewKeyExport(json);
  };

  const handleCopyViewKey = () => {
    if (viewKeyExport) {
      navigator.clipboard.writeText(viewKeyExport).then(() => {
        setViewKeyCopied(true);
        setTimeout(() => setViewKeyCopied(false), 2000);
      });
    }
  };

  const handleBackupNotes = () => {
    if (!backupPassword.trim()) {
      setBackupStatus('Password is required for backup encryption');
      return;
    }
    // Placeholder: in production calls client.saveNotes(password)
    const blob = new Blob([JSON.stringify({ encrypted: true, notes: [], ts: Date.now() })], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shadowlend-backup-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupStatus('Backup downloaded');
  };

  const handleRestoreNotes = () => {
    if (!backupPassword.trim()) {
      setBackupStatus('Password is required for restore');
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = () => {
      if (input.files?.[0]) {
        setBackupStatus(`Restore from ${input.files[0].name} — not implemented in demo`);
      }
    };
    input.click();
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
        <h3>View Key Export</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
          Export your view key bundle for auditors or compliance. This allows read-only access to your encrypted positions.
        </p>
        <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <button
            onClick={handleExportViewKey}
            className="btn btn-primary"
            disabled={!secretKey}
            data-testid="export-viewkey-btn"
          >
            Export View Key
          </button>
          {viewKeyExport && (
            <button
              onClick={handleCopyViewKey}
              className="btn btn-secondary"
              data-testid="copy-viewkey-btn"
            >
              {viewKeyCopied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
        {viewKeyExport && (
          <pre className="config-display" data-testid="viewkey-export" style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all', maxHeight: '120px', overflow: 'auto' }}>
            {viewKeyExport}
          </pre>
        )}
      </section>

      <section className="settings-section">
        <h3>Note Backup &amp; Restore</h3>
        <p style={{ color: 'var(--text-muted)', fontSize: '0.875rem', marginBottom: '0.75rem' }}>
          Encrypt and download your notes for safekeeping, or restore from a previous backup.
        </p>
        <div className="form-group" style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.5rem' }}>
          <input
            type="password"
            placeholder="Backup password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            className="input-field"
            data-testid="backup-password-input"
          />
          <button onClick={handleBackupNotes} className="btn btn-primary" data-testid="backup-btn">
            Backup
          </button>
          <button onClick={handleRestoreNotes} className="btn btn-secondary" data-testid="restore-btn">
            Restore
          </button>
        </div>
        {backupStatus && (
          <p className="error-text" style={{ color: backupStatus.includes('downloaded') ? 'var(--success)' : 'var(--text-muted)' }} data-testid="backup-status">
            {backupStatus}
          </p>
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
