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
import { TransactionStepper } from './TransactionStepper.js';
import type { StepperStep } from './TransactionStepper.js';
import { INPUT, BTN_PRIMARY } from '../styles/shared.js';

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

  useEffect(() => {
    if (step === 'confirmed' && txHash && toastedTxRef.current !== txHash) {
      toastedTxRef.current = txHash;
      addTx({ type: 'borrow', txHash, timestamp: Date.now(), status: 'confirmed' });
      showToast('Borrow confirmed on-chain', 'success');
    }
  }, [step, txHash, addTx, showToast]);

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
    <form className="glass-card p-6 max-w-lg space-y-4" onSubmit={handleSubmit} data-testid="borrow-form">
      <div>
        <label htmlFor="borrow-note" className="block text-sm text-monad-muted mb-1">Select Note</label>
        <select
          id="borrow-note"
          value={selectedNote?.commitment ?? ''}
          onChange={(e) => {
            const note = activeNotes.find((n) => n.commitment === e.target.value);
            setSelectedNote(note ?? null);
          }}
          className={`${INPUT} cursor-pointer`}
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

      <div>
        <label htmlFor="borrow-amount" className="block text-sm text-monad-muted mb-1">Borrow Amount</label>
        <input
          id="borrow-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={INPUT}
          data-testid="borrow-amount"
        />
      </div>

      <div>
        <label htmlFor="borrow-recipient" className="block text-sm text-monad-muted mb-1">Recipient Address</label>
        <input
          id="borrow-recipient"
          type="text"
          placeholder="0x..."
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          className={INPUT}
          data-testid="borrow-recipient"
        />
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      {isLoading && (
        <TransactionStepper
          steps={[
            { label: 'Generating ZK proof', status: step === 'generating-proof' ? 'active' : step === 'submitting' || step === 'confirming' || step === 'confirmed' ? 'completed' : 'pending' },
            { label: 'Submitting transaction', status: step === 'submitting' ? 'active' : step === 'confirming' || step === 'confirmed' ? 'completed' : 'pending' },
            { label: 'Confirming on-chain', status: step === 'confirming' ? 'active' : step === 'confirmed' ? 'completed' : 'pending' },
          ] satisfies StepperStep[]}
        />
      )}

      <button
        type="submit"
        className={`${BTN_PRIMARY} inline-flex items-center gap-2`}
        disabled={isLoading}
        data-testid="borrow-submit"
      >
        {isLoading ? <><Spinner size="sm" /> {stepLabel}</> : 'Borrow'}
      </button>

      {validationError && <p className="text-monad-danger text-sm mt-2" data-testid="validation-error">{validationError}</p>}
      {step === 'error' && error && (
        <div className="flex items-center gap-3 mt-2" data-testid="error-actions">
          <p className="text-monad-danger text-sm" data-testid="borrow-error">{error.message}</p>
          <button type="button" className="px-3 py-1 rounded text-xs bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors" onClick={reset} data-testid="retry-btn">
            Retry
          </button>
        </div>
      )}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
