import React from 'react';
import { WithdrawForm } from '../components/WithdrawForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';

export function WithdrawPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div className="withdraw-page" data-testid="withdraw-page">
      <h2>Withdraw Collateral</h2>
      <p>Withdraw collateral from your private positions to any address.</p>
      <WithdrawForm />
    </div>
  );
}
