import React, { useState, useEffect, useRef } from 'react';
import type { Note } from '@privacy-defi/sdk';
import { useNotes } from '@privacy-defi/react';
import { useAppStore } from '../store/useAppStore.js';
import { parseAmount, formatAmount, shortenHex } from '../utils/format.js';
import { useToast } from '../context/ToastContext.js';
import { TxStatus } from './TxStatus.js';
import { ProofProgressBar } from './ProofProgressBar.js';
import { Spinner } from './Spinner.js';
import { useOnChainBorrow } from '../hooks/useOnChainBorrow.js';

export function BorrowForm() {
  const { secretKey, addTx } = useAppStore();
  const { activeNotes } = useNotes();
  const {
    executeBorrow,
    step,
    stepLabel,
    txHash,
    error,
    proofProgress,
    estimatedTimeRemaining,
    isLoading,
    reset,
  } = useOnChainBorrow();
  const { showToast } = useToast();
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState('');
  const [validationError, setValidationError] = useState('');
  const toastedTxRef = useRef<string | null>(null);

  // Fire toast reactively when tx actually confirms on-chain
  useEffect(() => {
    if (step === 'confirmed' && txHash && toastedTxRef.current !== txHash) {
      toastedTxRef.current = txHash;
      addTx({ type: 'borrow', txHash, timestamp: Date.now(), status: 'confirmed' });
      showToast('Borrow confirmed on-chain', 'success');
    }
  }, [step, txHash, addTx, showToast]);

  // Info toast when tx submitted to mempool
  useEffect(() => {
    if (step === 'confirming') {
      showToast('Transaction submitted — waiting for confirmation...', 'info');
    }
  }, [step, showToast]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!secretKey) {
      setValidationError('Please connect first');
      return;
    }
    if (!selectedNote) {
      setValidationError('Please select a note');
      return;
    }
    if (!amount.trim()) {
      setValidationError('Amount is required');
      return;
    }
    if (!recipient.trim() || !/^0x[0-9a-fA-F]{40}$/.test(recipient.trim())) {
      setValidationError('Valid recipient address required');
      return;
    }

    try {
      await executeBorrow({
        note: selectedNote,
        borrowAmount: parseAmount(amount),
        recipient: recipient.trim() as `0x${string}`,
        secretKey: secretKey as `0x${string}`,
        maxRelayerFee: parseAmount('0.001'),
      });
    } catch {
      showToast('Borrow failed', 'error');
    }
  };

  return (
    <form className="borrow-form" onSubmit={handleSubmit} data-testid="borrow-form">
      <div className="form-group">
        <label htmlFor="borrow-note">Select Note</label>
        <select
          id="borrow-note"
          value={selectedNote?.commitment ?? ''}
          onChange={(e) => {
            const note = activeNotes.find((n) => n.commitment === e.target.value);
            setSelectedNote(note ?? null);
          }}
          className="input-field"
          data-testid="borrow-note-select"
        >
          <option value="">-- Select a note --</option>
          {activeNotes.map((note) => (
            <option key={note.commitment} value={note.commitment}>
              {shortenHex(note.commitment)} — {formatAmount(note.amount)} collateral
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="borrow-amount">Borrow Amount</label>
        <input
          id="borrow-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="input-field"
          data-testid="borrow-amount"
        />
      </div>

      <div className="form-group">
        <label htmlFor="borrow-recipient">Recipient Address</label>
        <input
          id="borrow-recipient"
          type="text"
          placeholder="0x..."
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          className="input-field"
          data-testid="borrow-recipient"
        />
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      <button
        type="submit"
        className="btn btn-primary"
        disabled={isLoading}
        data-testid="borrow-submit"
      >
        {isLoading ? <><Spinner size="sm" /> {stepLabel}</> : 'Borrow'}
      </button>

      {validationError && <p className="error-text" data-testid="validation-error">{validationError}</p>}
      {step === 'error' && error && (
        <div className="error-actions" data-testid="error-actions">
          <p className="error-text" data-testid="borrow-error">{error.message}</p>
          <button type="button" className="btn btn-sm" onClick={reset} data-testid="retry-btn">
            Retry
          </button>
        </div>
      )}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
