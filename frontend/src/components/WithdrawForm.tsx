import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import type { Note } from '@privacy-defi/sdk';
import { useNotes } from '@privacy-defi/react';
import { useAppStore } from '../store/useAppStore.js';
import { parseAmount, formatAmount, shortenHex } from '../utils/format.js';
import { useToast } from '../context/ToastContext.js';
import { TxStatus } from './TxStatus.js';
import { ProofProgressBar } from './ProofProgressBar.js';
import { Spinner } from './Spinner.js';
import { useOnChainWithdraw } from '../hooks/useOnChainWithdraw.js';
import { INPUT, BTN_PRIMARY } from '../styles/shared.js';

export function WithdrawForm() {
  const { t } = useTranslation(['withdraw', 'common']);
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
  const toastedTxRef = useRef<string | null>(null);

  useEffect(() => {
    if (step === 'confirmed' && txHash && toastedTxRef.current !== txHash) {
      toastedTxRef.current = txHash;
      addTx({ type: 'withdraw', txHash, timestamp: Date.now(), status: 'confirmed' });
      showToast(t('withdraw:toast.confirmed'), 'success', { txHash });
    }
  }, [step, txHash, addTx, showToast, t]);

  useEffect(() => {
    if (step === 'confirming') {
      showToast(t('deposit:toast.submitted', { defaultValue: 'Transaction submitted \u2014 waiting for confirmation...' }), 'info');
    }
  }, [step, showToast, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!secretKey) {
      setValidationError(t('deposit:form.connectFirst', { defaultValue: 'Please connect first' }));
      return;
    }
    if (!selectedNote) {
      setValidationError(t('borrow:validation.selectNote', { defaultValue: 'Please select a note' }));
      return;
    }
    if (!amount.trim()) {
      setValidationError(t('borrow:validation.amountRequired', { defaultValue: 'Amount is required' }));
      return;
    }
    if (!recipient.trim() || !/^0x[0-9a-fA-F]{40}$/.test(recipient.trim())) {
      setValidationError(t('borrow:validation.validRecipient', { defaultValue: 'Valid recipient address required' }));
      return;
    }

    const withdrawAmount = parseAmount(amount);
    if (withdrawAmount > selectedNote.amount) {
      setValidationError(t('withdraw:validation.exceedsBalance'));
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
    } catch {
      showToast(t('withdraw:toast.failed'), 'error');
    }
  };

  return (
    <form className="glass-card p-6 max-w-lg space-y-4" onSubmit={handleSubmit} data-testid="withdraw-form">
      <div>
        <label htmlFor="withdraw-note" className="block text-sm text-monad-muted mb-1">{t('withdraw:form.selectNote')}</label>
        <select
          id="withdraw-note"
          value={selectedNote?.commitment ?? ''}
          onChange={(e) => {
            const note = activeNotes.find((n) => n.commitment === e.target.value);
            setSelectedNote(note ?? null);
          }}
          className={`${INPUT} cursor-pointer`}
          data-testid="withdraw-note-select"
        >
          <option value="">{t('borrow:form.selectPlaceholder', { defaultValue: '-- Select a note --' })}</option>
          {activeNotes.map((note) => (
            <option key={note.commitment} value={note.commitment}>
              {shortenHex(note.commitment)} — {formatAmount(note.amount)} {t('withdraw:form.available')}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor="withdraw-amount" className="block text-sm text-monad-muted mb-1">{t('withdraw:form.withdrawAmount')}</label>
        <input
          id="withdraw-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          className={INPUT}
          data-testid="withdraw-amount"
        />
      </div>

      <div>
        <label htmlFor="withdraw-recipient" className="block text-sm text-monad-muted mb-1">{t('withdraw:form.recipientAddress')}</label>
        <input
          id="withdraw-recipient"
          type="text"
          placeholder="0x..."
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          className={INPUT}
          data-testid="withdraw-recipient"
        />
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      <button
        type="submit"
        className={`${BTN_PRIMARY} inline-flex items-center gap-2`}
        disabled={isLoading}
        data-testid="withdraw-submit"
      >
        {isLoading ? <><Spinner size="sm" /> {stepLabel}</> : t('withdraw:form.submit')}
      </button>

      {validationError && <p className="text-monad-danger text-sm mt-2" data-testid="validation-error">{validationError}</p>}
      {step === 'error' && error && (
        <div className="flex items-center gap-3 mt-2" data-testid="error-actions">
          <p className="text-monad-danger text-sm" data-testid="withdraw-error">{error.message}</p>
          <button type="button" className="px-3 py-1 rounded text-xs bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors" onClick={reset} data-testid="retry-btn">
            {t('common:actions.retry')}
          </button>
        </div>
      )}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
