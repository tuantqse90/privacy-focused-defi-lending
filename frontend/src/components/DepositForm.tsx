import React, { useState } from 'react';
import { useAppStore } from '../store/useAppStore.js';
import { parseAmount } from '../utils/format.js';
import { useToast } from '../context/ToastContext.js';
import { TxStatus } from './TxStatus.js';
import { ProofProgressBar } from './ProofProgressBar.js';
import { Spinner } from './Spinner.js';
import { TokenBalance } from './TokenBalance.js';
import { useOnChainDeposit } from '../hooks/useOnChainDeposit.js';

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
  const [asset, setAsset] = useState('0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2'); // WETH
  const [protocol, setProtocol] = useState(0);
  const [validationError, setValidationError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError('');

    if (!secretKey) {
      setValidationError('Please connect first');
      return;
    }

    const trimmedAmount = amount.trim();
    if (!trimmedAmount || trimmedAmount === '0') {
      setValidationError('Amount must be greater than 0');
      return;
    }

    try {
      const parsedAmount = parseAmount(trimmedAmount);
      await executeDeposit({
        asset: asset as `0x${string}`,
        amount: parsedAmount,
        protocolId: protocol,
        secretKey: secretKey as `0x${string}`,
      });

      addTx({
        type: 'deposit',
        txHash: txHash ?? ('0x' as `0x${string}`),
        timestamp: Date.now(),
        status: 'confirmed',
      });
      showToast('Deposit confirmed', 'success');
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
          <option value="0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2">WETH</option>
          <option value="0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48">USDC</option>
        </select>
      </div>

      <div className="form-group" data-testid="deposit-balance">
        <span className="balance-label">Wallet balance: </span>
        <TokenBalance
          tokenAddress={asset as `0x${string}`}
          symbol={asset === '0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2' ? 'WETH' : 'USDC'}
        />
      </div>

      <div className="form-group">
        <label htmlFor="deposit-amount">Amount</label>
        <input
          id="deposit-amount"
          type="text"
          placeholder="0.0"
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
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
      {error && <p className="error-text" data-testid="deposit-error">{error.message}</p>}
      {step === 'confirmed' && txHash && <TxStatus txHash={txHash} status="confirmed" />}
    </form>
  );
}
