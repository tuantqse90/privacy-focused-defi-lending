import React, { useState } from 'react';
import type { Note } from '@privacy-defi/sdk';
import { useRepay, useNotes } from '@privacy-defi/react';
import { useAppStore } from '../store/useAppStore.js';
import { parseAmount, formatAmount, shortenHex } from '../utils/format.js';
import { useToast } from '../context/ToastContext.js';
import { TxStatus } from './TxStatus.js';
import { ProofProgressBar } from './ProofProgressBar.js';
import { Spinner } from './Spinner.js';

export function RepayForm() {
  const { secretKey, addTx } = useAppStore();
  const { activeNotes } = useNotes();
  const { repay, isRepaying, result, error, proofProgress, estimatedTimeRemaining, reset } = useRepay();
  const { showToast } = useToast();
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [amount, setAmount] = useState('');
  const [validationError, setValidationError] = useState('');

  const notesWithDebt = activeNotes.filter((n) => n.debt > 0n);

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

    const repayAmount = parseAmount(amount);
    if (repayAmount > selectedNote.debt) {
      setValidationError('Repay amount exceeds debt');
      return;
    }

    try {
      const res = await repay({
        note: selectedNote,
        repayAmount,
        secretKey: secretKey as `0x${string}`,
        maxRelayerFee: parseAmount('0.001'),
      });

      addTx({
        type: 'repay',
        txHash: res.txHash,
        timestamp: Date.now(),
        status: 'confirmed',
      });
      showToast('Repayment confirmed', 'success');
    } catch {
      showToast('Repayment failed', 'error');
    }
  };

  return (
    <form className="repay-form" onSubmit={handleSubmit} data-testid="repay-form">
      <div className="form-group">
        <label htmlFor="repay-note">Select Note (with debt)</label>
        <select
          id="repay-note"
          value={selectedNote?.commitment ?? ''}
          onChange={(e) => {
            const note = notesWithDebt.find((n) => n.commitment === e.target.value);
            setSelectedNote(note ?? null);
          }}
          className="input-field"
          data-testid="repay-note-select"
        >
          <option value="">-- Select a note --</option>
          {notesWithDebt.map((note) => (
            <option key={note.commitment} value={note.commitment}>
              {shortenHex(note.commitment)} — Debt: {formatAmount(note.debt)}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group">
        <label htmlFor="repay-amount">Repay Amount</label>
        <input
          id="repay-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className="input-field"
          data-testid="repay-amount"
        />
        {selectedNote && (
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => setAmount(formatAmount(selectedNote.debt, 18))}
            data-testid="repay-max"
          >
            Max
          </button>
        )}
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      <button
        type="submit"
        className="btn btn-primary"
        disabled={isRepaying}
        data-testid="repay-submit"
      >
        {isRepaying ? <><Spinner size="sm" /> Repaying...</> : 'Repay'}
      </button>

      {validationError && <p className="error-text" data-testid="validation-error">{validationError}</p>}
      {error && <p className="error-text" data-testid="repay-error">{error.message}</p>}
      {result && <TxStatus txHash={result.txHash} status="confirmed" />}
    </form>
  );
}
