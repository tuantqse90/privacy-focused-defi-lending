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
import { TokenBalance } from './TokenBalance.js';
import { useOnChainRepay } from '../hooks/useOnChainRepay.js';
import { INPUT, BTN_PRIMARY } from '../styles/shared.js';

export function RepayForm() {
  const { t } = useTranslation(['repay', 'common']);
  const { secretKey, addTx } = useAppStore();
  const { activeNotes } = useNotes();
  const {
    executeRepay,
    step,
    stepLabel,
    txHash,
    error,
    proofProgress,
    estimatedTimeRemaining,
    isLoading,
    reset,
  } = useOnChainRepay();
  const { showToast } = useToast();
  const [selectedNote, setSelectedNote] = useState<Note | null>(null);
  const [amount, setAmount] = useState('');
  const [validationError, setValidationError] = useState('');
  const toastedTxRef = useRef<string | null>(null);

  const notesWithDebt = activeNotes.filter((n) => n.debt > 0n);

  useEffect(() => {
    if (step === 'confirmed' && txHash && toastedTxRef.current !== txHash) {
      toastedTxRef.current = txHash;
      addTx({ type: 'repay', txHash, timestamp: Date.now(), status: 'confirmed' });
      showToast(t('repay:toast.confirmed'), 'success', { txHash });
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

    const repayAmount = parseAmount(amount);
    if (repayAmount > selectedNote.debt) {
      setValidationError(t('repay:validation.exceedsDebt'));
      return;
    }

    try {
      await executeRepay({
        note: selectedNote,
        repayAmount,
        secretKey: secretKey as `0x${string}`,
        maxRelayerFee: parseAmount('0.001'),
      });
    } catch {
      showToast(t('repay:toast.failed'), 'error');
    }
  };

  return (
    <form className="glass-card p-6 max-w-lg space-y-4" onSubmit={handleSubmit} data-testid="repay-form">
      <div>
        <label htmlFor="repay-note" className="block text-sm text-monad-muted mb-1">{t('repay:form.selectNote')}</label>
        <select
          id="repay-note"
          value={selectedNote?.commitment ?? ''}
          onChange={(e) => {
            const note = notesWithDebt.find((n) => n.commitment === e.target.value);
            setSelectedNote(note ?? null);
          }}
          className={`${INPUT} cursor-pointer`}
          data-testid="repay-note-select"
        >
          <option value="">{t('borrow:form.selectPlaceholder', { defaultValue: '-- Select a note --' })}</option>
          {notesWithDebt.map((note) => (
            <option key={note.commitment} value={note.commitment}>
              {shortenHex(note.commitment)} — {t('repay:form.debt')} {formatAmount(note.debt)}
            </option>
          ))}
        </select>
      </div>

      {selectedNote && (
        <div className="text-sm text-monad-muted" data-testid="repay-balance">
          <span>{t('deposit:form.walletBalance', { defaultValue: 'Wallet balance:' })} </span>
          <TokenBalance tokenAddress={selectedNote.debtAsset} symbol="debt token" />
        </div>
      )}

      <div>
        <label htmlFor="repay-amount" className="block text-sm text-monad-muted mb-1">{t('repay:form.repayAmount')}</label>
        <div className="flex items-center gap-2">
          <input
            id="repay-amount"
            type="text"
            placeholder="0.0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={INPUT}
            data-testid="repay-amount"
          />
          {selectedNote && (
            <button
              type="button"
              className="px-3 py-2 rounded-lg text-xs font-medium bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors shrink-0"
              onClick={() => setAmount(formatAmount(selectedNote.debt, 18))}
              data-testid="repay-max"
            >
              {t('common:actions.max')}
            </button>
          )}
        </div>
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      <button
        type="submit"
        className={`${BTN_PRIMARY} inline-flex items-center gap-2`}
        disabled={isLoading}
        data-testid="repay-submit"
      >
        {isLoading ? <><Spinner size="sm" /> {stepLabel}</> : t('repay:form.submit')}
      </button>

      {validationError && <p className="text-monad-danger text-sm mt-2" data-testid="validation-error">{validationError}</p>}
      {step === 'error' && error && (
        <div className="flex items-center gap-3 mt-2" data-testid="error-actions">
          <p className="text-monad-danger text-sm" data-testid="repay-error">{error.message}</p>
          <button type="button" className="px-3 py-1 rounded text-xs bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors" onClick={reset} data-testid="retry-btn">
            {t('common:actions.retry')}
          </button>
        </div>
      )}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
