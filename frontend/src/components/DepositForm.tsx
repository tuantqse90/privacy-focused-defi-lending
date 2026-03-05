import React, { useState, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppStore } from '../store/useAppStore.js';
import { AssetClass } from '@privacy-defi/sdk';
import { parseAmount, formatAmount } from '../utils/format.js';
import { useToast } from '../context/ToastContext.js';
import { TxStatus } from './TxStatus.js';
import { ProofProgressBar } from './ProofProgressBar.js';
import { Spinner } from './Spinner.js';
import { TokenBalance } from './TokenBalance.js';
import { DenominationSelector } from './DenominationSelector.js';
import { useOnChainDeposit } from '../hooks/useOnChainDeposit.js';
import { useAnalytics } from '../hooks/useAnalytics.js';
import { TransactionStepper } from './TransactionStepper.js';
import type { StepperStep } from './TransactionStepper.js';
import { INPUT, BTN_PRIMARY } from '../styles/shared.js';

const WETH_ADDRESS = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';
const USDC_ADDRESS = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';

function getAssetClass(asset: string): AssetClass {
  if (asset === WETH_ADDRESS) return AssetClass.ETH;
  if (asset === USDC_ADDRESS) return AssetClass.STABLECOIN;
  return AssetClass.ERC20;
}

export function DepositForm() {
  const { t } = useTranslation(['deposit', 'common']);
  const { secretKey, addTx } = useAppStore();
  const {
    executeDeposit,
    step,
    stepLabel,
    txHash,
    error,
    proofProgress,
    estimatedTimeRemaining,
    isLoading,
    reset,
  } = useOnChainDeposit();
  const { showToast } = useToast();
  const { track } = useAnalytics();
  const [amount, setAmount] = useState('');
  const [selectedDenom, setSelectedDenom] = useState<bigint | null>(null);
  const [asset, setAsset] = useState(WETH_ADDRESS);
  const [protocol, setProtocol] = useState(0);
  const [validationError, setValidationError] = useState('');
  const toastedTxRef = useRef<string | null>(null);

  useEffect(() => {
    setSelectedDenom(null);
    setAmount('');
  }, [asset]);

  const handleDenomSelect = (denom: bigint) => {
    setSelectedDenom(denom);
    setAmount(formatAmount(denom));
  };

  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAmount(e.target.value);
    setSelectedDenom(null);
  };

  useEffect(() => {
    if (step === 'confirmed' && txHash && toastedTxRef.current !== txHash) {
      toastedTxRef.current = txHash;
      addTx({ type: 'deposit', txHash, timestamp: Date.now(), status: 'confirmed' });
      showToast(t('deposit:toast.confirmed'), 'success', { txHash });
    }
  }, [step, txHash, addTx, showToast, t]);

  useEffect(() => {
    if (step === 'confirming') {
      showToast(t('deposit:toast.submitted'), 'info');
    }
  }, [step, showToast, t]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!secretKey) {
      setValidationError(t('deposit:form.connectFirst'));
      return;
    }

    let depositAmount: bigint;
    if (selectedDenom !== null) {
      depositAmount = selectedDenom;
    } else {
      const trimmedAmount = amount.trim();
      if (!trimmedAmount || trimmedAmount === '0') {
        setValidationError(t('deposit:validation.amountRequired'));
        return;
      }
      try {
        depositAmount = parseAmount(trimmedAmount);
      } catch {
        setValidationError(t('deposit:validation.invalidAmount'));
        return;
      }
    }

    try {
      track('deposit_started');
      await executeDeposit({
        asset: asset as `0x${string}`,
        amount: depositAmount,
        protocolId: protocol,
        secretKey: secretKey as `0x${string}`,
      });
      track('deposit_completed');
    } catch {
      showToast(t('deposit:toast.failed'), 'error');
    }
  };

  return (
    <form className="glass-card p-6 max-w-lg space-y-4" onSubmit={handleSubmit} data-testid="deposit-form">
      <div>
        <label htmlFor="deposit-asset" className="block text-sm text-monad-muted mb-1">{t('common:labels.asset')}</label>
        <select
          id="deposit-asset"
          value={asset}
          onChange={(e) => setAsset(e.target.value)}
          className={`${INPUT} cursor-pointer`}
          data-testid="deposit-asset"
        >
          <option value={WETH_ADDRESS}>{t('common:tokens.weth')}</option>
          <option value={USDC_ADDRESS}>{t('common:tokens.usdc')}</option>
        </select>
      </div>

      <div className="text-sm text-monad-muted" data-testid="deposit-balance">
        <span>{t('deposit:form.walletBalance')} </span>
        <TokenBalance
          tokenAddress={asset as `0x${string}`}
          symbol={asset === WETH_ADDRESS ? t('common:tokens.weth') : t('common:tokens.usdc')}
        />
      </div>

      <DenominationSelector
        assetClass={getAssetClass(asset)}
        selectedAmount={selectedDenom}
        onSelect={handleDenomSelect}
      />

      <div>
        <label htmlFor="deposit-amount" className="block text-sm text-monad-muted mb-1">{t('deposit:form.customAmount')}</label>
        <input
          id="deposit-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={handleAmountChange}
          className={INPUT}
          data-testid="deposit-amount"
        />
      </div>

      <div>
        <label htmlFor="deposit-protocol" className="block text-sm text-monad-muted mb-1">{t('deposit:form.protocol')}</label>
        <select
          id="deposit-protocol"
          value={protocol}
          onChange={(e) => setProtocol(Number(e.target.value))}
          className={`${INPUT} cursor-pointer`}
          data-testid="deposit-protocol"
        >
          <option value={0}>{t('common:protocols.morpho')}</option>
          <option value={1}>{t('common:protocols.curvance')}</option>
          <option value={2}>{t('common:protocols.townSquare')}</option>
        </select>
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      {isLoading && (
        <TransactionStepper
          steps={[
            { label: t('deposit:form.generatingProof'), status: step === 'generating-proof' ? 'active' : step === 'approving' || step === 'depositing' || step === 'confirming' || step === 'confirmed' ? 'completed' : 'pending' },
            { label: t('deposit:form.submittingTx'), status: step === 'approving' || step === 'depositing' ? 'active' : step === 'confirming' || step === 'confirmed' ? 'completed' : 'pending' },
            { label: t('deposit:form.confirmingOnChain'), status: step === 'confirming' ? 'active' : step === 'confirmed' ? 'completed' : 'pending' },
          ] satisfies StepperStep[]}
        />
      )}

      <button
        type="submit"
        className={`${BTN_PRIMARY} inline-flex items-center gap-2`}
        disabled={isLoading}
        data-testid="deposit-submit"
      >
        {isLoading ? <><Spinner size="sm" /> {stepLabel}</> : t('deposit:form.submit')}
      </button>

      {validationError && <p className="text-monad-danger text-sm mt-2" data-testid="validation-error">{validationError}</p>}
      {step === 'error' && error && (
        <div className="flex items-center gap-3 mt-2" data-testid="error-actions">
          <p className="text-monad-danger text-sm" data-testid="deposit-error">{error.message}</p>
          <button type="button" className="px-3 py-1 rounded text-xs bg-monad-surface border border-monad-border text-monad-text hover:border-monad-purple transition-colors" onClick={reset} data-testid="retry-btn">
            {t('common:actions.retry')}
          </button>
        </div>
      )}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
