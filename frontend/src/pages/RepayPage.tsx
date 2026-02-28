import React from 'react';
import { RepayForm } from '../components/RepayForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';

export function RepayPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="repay-page">
      <h2 className="text-2xl font-semibold mb-2">Repay Debt</h2>
      <p className="text-monad-muted text-sm mb-6">Repay outstanding debt on your private positions.</p>
      <RepayForm />
    </div>
  );
}
