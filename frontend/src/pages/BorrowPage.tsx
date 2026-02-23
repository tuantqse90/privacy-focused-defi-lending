import React from 'react';
import { BorrowForm } from '../components/BorrowForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';

export function BorrowPage() {
  const { secretKey } = useAppStore();

  if (!secretKey) {
    return <ConnectForm />;
  }

  return (
    <div className="borrow-page" data-testid="borrow-page">
      <h2>Borrow</h2>
      <p>Borrow against your collateral. The loan is processed privately through a relayer.</p>
      <BorrowForm />
    </div>
  );
}
