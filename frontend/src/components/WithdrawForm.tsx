import React, { useState } from 'react';
import type { Note } from '@privacy-defi/sdk';
import { useNotes } from '@privacy-defi/react';
import { useAppStore } from '../store/useAppStore.js';
import { parseAmount, formatAmount, shortenHex } from '../utils/format.js';
import { useToast } from '../context/ToastContext.js';
import { TxStatus } from './TxStatus.js';
import { ProofProgressBar } from './ProofProgressBar.js';
import { Spinner } from './Spinner.js';
import { useOnChainWithdraw } from '../hooks/useOnChainWithdraw.js';

export function WithdrawForm() {
  const { secretKey, addTx } = useAppStore();
  const { activeNotes } = useNotes();
  const {
    executeWithdraw,
    step,
    stepLabel,
    txHash,
    error,
    proofProgress,
    estimatedTimeRemaining,
    isLoading,
    reset,
  } = useOnChainWithdraw();
  const { showToast } = useToast();
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [amount, setAmount] = useState('');
  const [recipient, setRecipient] = useState('');
  const [validationError, setValidationError] = useState('');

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

    const withdrawAmount = parseAmount(amount);
    if (withdrawAmount > selectedNote.amount) {
      setValidationError('Withdraw amount exceeds balance');
      return;
    }

    try {
      await executeWithdraw({
        note: selectedNote,
        withdrawAmount,
        recipient: recipient.trim() as `0x${string}`,
        secretKey: secretKey as `0x${string}`,
        maxRelayerFee: parseAmount('0.001'),
      });

      addTx({
        type: 'withdraw',
        txHash: txHash ?? ('0x' as `0x${string}`),
        timestamp: Date.now(),
        status: 'confirmed',
      });
      showToast('Withdrawal confirmed', 'success');
    } catch {
      showToast('Withdrawal failed', 'error');
    }
  };

  return (
    <form className="withdraw-form" onSubmit={handleSubmit} data-testid="withdraw-form">
      <div className="form-group">
        <label htmlFor="withdraw-note">Select Note</label>
        <select
          id="withdraw-note"
          value={selectedNote?.commitment ?? ''}
          onChange={(e) => {
            const note = activeNotes.find((n) => n.commitment === e.target.value);
            setSelectedNote(note ?? null);
          }}
          className="input-field"
          data-testid="withdraw-note-select"
        >
          <option value="">-- Select a note --</option>
          {activeNotes.map((note) => (
            <option key={note.commitment} value={note.commitment}>
              {shortenHex(note.commitment)} — {formatAmount(note.amount)} available
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="withdraw-amount">Withdraw Amount</label>
        <input
          id="withdraw-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="input-field"
          data-testid="withdraw-amount"
        />
      </div>

      <div className="form-group">
        <label htmlFor="withdraw-recipient">Recipient Address</label>
        <input
          id="withdraw-recipient"
          type="text"
          placeholder="0x..."
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          className="input-field"
          data-testid="withdraw-recipient"
        />
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      <button
        type="submit"
        className="btn btn-primary"
        disabled={isLoading}
        data-testid="withdraw-submit"
      >
        {isLoading ? <><Spinner size="sm" /> {stepLabel}</> : 'Withdraw'}
      </button>

      {validationError && <p className="error-text" data-testid="validation-error">{validationError}</p>}
      {error && <p className="error-text" data-testid="withdraw-error">{error.message}</p>}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
