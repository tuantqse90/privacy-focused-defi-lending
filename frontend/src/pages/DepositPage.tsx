import React from 'react';
import { DepositForm } from '../components/DepositForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';

export function DepositPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="deposit-page">
      <h2 className="text-2xl font-semibold mb-2">Deposit Collateral</h2>
      <p className="text-monad-muted text-sm mb-6">Deposit assets into a private note. Your identity and amount will be hidden using ZK proofs.</p>
      <DepositForm />
    </div>
  );
}
