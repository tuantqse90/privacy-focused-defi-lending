import React, { useState, useEffect, useRef } from 'react';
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

const WETH_ADDRESS = '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2';
const USDC_ADDRESS = '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48';

function getAssetClass(asset: string): AssetClass {
  if (asset === WETH_ADDRESS) return AssetClass.ETH;
  if (asset === USDC_ADDRESS) return AssetClass.STABLECOIN;
  return AssetClass.ERC20;
}

export function DepositForm() {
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
  const [amount, setAmount] = useState('');
  const [selectedDenom, setSelectedDenom] = useState<bigint | null>(null);
  const [asset, setAsset] = useState(WETH_ADDRESS);
  const [protocol, setProtocol] = useState(0);
  const [validationError, setValidationError] = useState('');
  const toastedTxRef = useRef<string | null>(null);

  // Reset denomination + amount when asset changes
  useEffect(() => {
    setSelectedDenom(null);
    setAmount('');
  }, [asset]);

  // When user clicks a denomination button, fill the text input
  const handleDenomSelect = (denom: bigint) => {
    setSelectedDenom(denom);
    setAmount(formatAmount(denom));
  };

  // When user types in amount field, deselect denomination button
  const handleAmountChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setAmount(e.target.value);
    setSelectedDenom(null);
  };

  // Fire toast reactively when tx actually confirms on-chain
  useEffect(() => {
    if (step === 'confirmed' && txHash && toastedTxRef.current !== txHash) {
      toastedTxRef.current = txHash;
      addTx({ type: 'deposit', txHash, timestamp: Date.now(), status: 'confirmed' });
      showToast('Deposit confirmed on-chain', 'success');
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

    // Use denomination if selected, otherwise parse typed amount
    let depositAmount: bigint;
    if (selectedDenom !== null) {
      depositAmount = selectedDenom;
    } else {
      const trimmedAmount = amount.trim();
      if (!trimmedAmount || trimmedAmount === '0') {
        setValidationError('Amount must be greater than 0');
        return;
      }
      try {
        depositAmount = parseAmount(trimmedAmount);
      } catch {
        setValidationError('Invalid amount');
        return;
      }
    }

    try {
      await executeDeposit({
        asset: asset as `0x${string}`,
        amount: depositAmount,
        protocolId: protocol,
        secretKey: secretKey as `0x${string}`,
      });
    } catch {
      showToast('Deposit failed', 'error');
    }
  };

  return (
    <form className="deposit-form" onSubmit={handleSubmit} data-testid="deposit-form">
      <div className="form-group">
        <label htmlFor="deposit-asset">Asset</label>
        <select
          id="deposit-asset"
          value={asset}
          onChange={(e) => setAsset(e.target.value)}
          className="input-field"
          data-testid="deposit-asset"
        >
          <option value={WETH_ADDRESS}>WETH</option>
          <option value={USDC_ADDRESS}>USDC</option>
        </select>
      </div>

      <div className="form-group" data-testid="deposit-balance">
        <span className="balance-label">Wallet balance: </span>
        <TokenBalance
          tokenAddress={asset as `0x${string}`}
          symbol={asset === WETH_ADDRESS ? 'WETH' : 'USDC'}
        />
      </div>

      <DenominationSelector
        assetClass={getAssetClass(asset)}
        selectedAmount={selectedDenom}
        onSelect={handleDenomSelect}
      />

      <div className="form-group">
        <label htmlFor="deposit-amount">Or enter custom amount</label>
        <input
          id="deposit-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={handleAmountChange}
          className="input-field"
          data-testid="deposit-amount"
        />
      </div>

      <div className="form-group">
        <label htmlFor="deposit-protocol">Protocol</label>
        <select
          id="deposit-protocol"
          value={protocol}
          onChange={(e) => setProtocol(Number(e.target.value))}
          className="input-field"
          data-testid="deposit-protocol"
        >
          <option value={0}>Morpho V2</option>
          <option value={1}>Curvance</option>
          <option value={2}>TownSquare</option>
        </select>
      </div>

      <ProofProgressBar progress={proofProgress} estimatedTimeRemaining={estimatedTimeRemaining} />

      <button
        type="submit"
        className="btn btn-primary"
        disabled={isLoading}
        data-testid="deposit-submit"
      >
        {isLoading ? <><Spinner size="sm" /> {stepLabel}</> : 'Deposit'}
      </button>

      {validationError && <p className="error-text" data-testid="validation-error">{validationError}</p>}
      {step === 'error' && error && (
        <div className="error-actions" data-testid="error-actions">
          <p className="error-text" data-testid="deposit-error">{error.message}</p>
          <button type="button" className="btn btn-sm" onClick={reset} data-testid="retry-btn">
            Retry
          </button>
        </div>
      )}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
