import React from 'react';
import { BorrowForm } from '../components/BorrowForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { Shield, Heart, Wallet, AlertTriangle } from 'lucide-react';

export function BorrowPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="borrow-page">
      <h2 className="text-2xl font-semibold mb-2">Borrow</h2>
      <p className="text-monad-muted text-sm mb-6">Borrow against your collateral. The loan is processed privately through a relayer.</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <BorrowForm />
        </div>
        <div className="space-y-4" data-testid="borrow-info">
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5">
            <h3 className="text-sm font-semibold text-monad-text mb-3">How Borrow Works</h3>
            <ol className="space-y-3 text-xs text-monad-muted leading-relaxed list-decimal list-inside">
              <li>Select an existing note with collateral</li>
              <li>Enter the amount you want to borrow and a recipient address</li>
              <li>A ZK proof proves you have sufficient health factor — without revealing amounts</li>
              <li>The old note is nullified and a new note with debt is created</li>
            </ol>
          </div>
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <Shield size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Private loan</strong> — Borrowed amount and position are hidden from public view</p>
            </div>
            <div className="flex items-start gap-3">
              <Heart size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Health factor</strong> — Must stay above 1.0 after borrowing. Recommended: above 1.5</p>
            </div>
            <div className="flex items-start gap-3">
              <Wallet size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Recipient</strong> — Use a fresh address unlinked to your deposit for maximum privacy</p>
            </div>
          </div>
          <div className="rounded-xl bg-yellow-500/5 border border-yellow-500/20 p-4 flex items-start gap-3">
            <AlertTriangle size={16} className="text-yellow-500 mt-0.5 shrink-0" />
            <p className="text-xs text-monad-muted"><strong className="text-monad-text">Warning:</strong> If your health factor drops below 1.0, your position may be liquidated. Monitor price movements and repay early if needed.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
