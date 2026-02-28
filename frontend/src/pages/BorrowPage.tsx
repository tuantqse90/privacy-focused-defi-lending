import React from 'react';
import { BorrowForm } from '../components/BorrowForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';

export function BorrowPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="borrow-page">
      <h2 className="text-2xl font-semibold mb-2">Borrow</h2>
      <p className="text-monad-muted text-sm mb-6">Borrow against your collateral. The loan is processed privately through a relayer.</p>
      <BorrowForm />
    </div>
  );
}
