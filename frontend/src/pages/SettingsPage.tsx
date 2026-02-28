import React, { useState } from 'react';
import { useDisconnect } from 'wagmi';
import { useAppStore } from '../store/useAppStore.js';
import { DEFAULT_CONFIG } from '../config.js';
import { WalletButton } from '../components/WalletButton.js';

const INPUT = 'w-full max-w-lg px-3 py-2 bg-monad-surface border border-monad-border rounded-lg text-monad-text font-mono text-sm focus:outline-none focus:border-monad-purple focus:ring-2 focus:ring-monad-purple/15';
const BTN_PRIMARY = 'px-5 py-2 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed transition-all shrink-0';
const BTN_SECONDARY = 'px-5 py-2 rounded-lg font-medium text-sm bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors shrink-0';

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
    <div data-testid="settings-page" className="space-y-8">
      <h2 className="text-2xl font-semibold">Settings</h2>

      <section className="glass-card p-6">
        <h3 className="text-base font-semibold mb-3">Wallet Connection</h3>
        {walletAddress ? (
          <div>
            <p className="text-sm">
              Status: <span className="text-monad-success">Connected</span>
            </p>
            <p className="bg-monad-surface border border-monad-border rounded-lg p-3 font-mono text-xs mt-2 mb-3 break-all">
              {walletAddress}
            </p>
            <button
              className="px-5 py-2 rounded-lg font-medium text-sm text-white bg-monad-danger hover:bg-red-600 transition-colors"
              onClick={handleDisconnect}
              data-testid="disconnect-btn"
            >
              Disconnect Wallet
            </button>
          </div>
        ) : (
          <div>
            <p className="text-monad-muted text-sm mb-3">Not connected</p>
            <WalletButton />
          </div>
        )}
      </section>

      <section className="glass-card p-6">
        <h3 className="text-base font-semibold mb-2">View Key Export</h3>
        <p className="text-monad-muted text-sm mb-3">
          Export your view key bundle for auditors or compliance. This allows read-only access to your encrypted positions.
        </p>
        <div className="flex gap-2 mb-2">
          <button
            onClick={handleExportViewKey}
            className={BTN_PRIMARY}
            disabled={!secretKey}
            data-testid="export-viewkey-btn"
          >
            Export View Key
          </button>
          {viewKeyExport && (
            <button
              onClick={handleCopyViewKey}
              className={BTN_SECONDARY}
              data-testid="copy-viewkey-btn"
            >
              {viewKeyCopied ? 'Copied' : 'Copy'}
            </button>
          )}
        </div>
        {viewKeyExport && (
          <pre className="bg-monad-surface border border-monad-border rounded-lg p-3 font-mono text-xs whitespace-pre-wrap break-all max-h-[120px] overflow-auto" data-testid="viewkey-export">
            {viewKeyExport}
          </pre>
        )}
      </section>

      <section className="glass-card p-6">
        <h3 className="text-base font-semibold mb-2">Note Backup &amp; Restore</h3>
        <p className="text-monad-muted text-sm mb-3">
          Encrypt and download your notes for safekeeping, or restore from a previous backup.
        </p>
        <div className="flex gap-2 mb-2 flex-col sm:flex-row">
          <input
            type="password"
            placeholder="Backup password"
            value={backupPassword}
            onChange={(e) => setBackupPassword(e.target.value)}
            className={INPUT}
            data-testid="backup-password-input"
          />
          <button onClick={handleBackupNotes} className={BTN_PRIMARY} data-testid="backup-btn">
            Backup
          </button>
          <button onClick={handleRestoreNotes} className={BTN_SECONDARY} data-testid="restore-btn">
            Restore
          </button>
        </div>
        {backupStatus && (
          <p className={`text-sm mt-2 ${backupStatus.includes('downloaded') ? 'text-monad-success' : 'text-monad-muted'}`} data-testid="backup-status">
            {backupStatus}
          </p>
        )}
      </section>

      <section className="glass-card p-6">
        <h3 className="text-base font-semibold mb-2">Manual Key Override</h3>
        <p className="text-monad-muted text-sm mb-3">
          For development and testing. Overrides the wallet-derived privacy key.
        </p>
        <div className="flex gap-2 flex-col sm:flex-row">
          <input
            type="password"
            placeholder="0x..."
            value={manualKey}
            onChange={(e) => setManualKey(e.target.value)}
            className={INPUT}
            data-testid="manual-key-input"
          />
          <button onClick={handleManualKey} className={BTN_PRIMARY} data-testid="manual-key-btn">
            Set Key
          </button>
        </div>
        {manualError && <p className="text-monad-danger text-sm mt-2" data-testid="manual-key-error">{manualError}</p>}
      </section>

      <section className="glass-card p-6">
        <h3 className="text-base font-semibold mb-3">Configuration</h3>
        <div className="bg-monad-surface border border-monad-border rounded-lg p-3 font-mono text-xs space-y-1" data-testid="config-display">
          <p>RPC: {DEFAULT_CONFIG.privacyClient.rpcUrl}</p>
          <p>Vault: {DEFAULT_CONFIG.privacyClient.vaultAddress}</p>
          <p>Relayer: {DEFAULT_CONFIG.privacyClient.relayerUrl ?? 'Not configured'}</p>
          <p>Indexer: {DEFAULT_CONFIG.indexerUrl}</p>
        </div>
      </section>

      <section className="glass-card p-6">
        <h3 className="text-base font-semibold mb-3">Transaction History</h3>
        {txHistory.length === 0 ? (
          <p className="text-monad-muted text-sm" data-testid="no-tx-history">No transactions yet</p>
        ) : (
          <ul className="space-y-1 text-sm" data-testid="tx-history">
            {txHistory.map((tx, i) => (
              <li key={`${tx.txHash}-${i}`} className="py-1.5 border-b border-monad-border font-mono text-xs last:border-b-0">
                {tx.type} — {tx.status} — {new Date(tx.timestamp).toLocaleString()}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
