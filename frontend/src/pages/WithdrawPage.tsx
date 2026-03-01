import React from 'react';
import { WithdrawForm } from '../components/WithdrawForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { Shield, Unlink, Clock, AlertTriangle } from 'lucide-react';

export function WithdrawPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="withdraw-page">
      <h2 className="text-2xl font-semibold mb-2">Withdraw Collateral</h2>
      <p className="text-monad-muted text-sm mb-6">Withdraw collateral from your private positions to any address.</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <WithdrawForm />
        </div>
        <div className="space-y-4" data-testid="withdraw-info">
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5">
            <h3 className="text-sm font-semibold text-monad-text mb-3">How Withdraw Works</h3>
            <ol className="space-y-3 text-xs text-monad-muted leading-relaxed list-decimal list-inside">
              <li>Select a note with available collateral</li>
              <li>Enter the withdrawal amount and a recipient address</li>
              <li>A ZK proof proves ownership and sufficient health factor privately</li>
              <li>Collateral is sent to the recipient. The old note is nullified</li>
            </ol>
          </div>
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <Shield size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Private withdrawal</strong> — No link between your deposit and withdrawal on-chain</p>
            </div>
            <div className="flex items-start gap-3">
              <Unlink size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Unlinkable</strong> — Use a fresh recipient address to break the deposit-withdrawal link</p>
            </div>
            <div className="flex items-start gap-3">
              <Clock size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Partial withdrawal</strong> — Withdraw part of your collateral; a new note is created for the remainder</p>
            </div>
          </div>
          <div className="rounded-xl bg-yellow-500/5 border border-yellow-500/20 p-4 flex items-start gap-3">
            <AlertTriangle size={16} className="text-yellow-500 mt-0.5 shrink-0" />
            <p className="text-xs text-monad-muted"><strong className="text-monad-text">Warning:</strong> Do NOT withdraw to the same address you deposited from — this creates a direct on-chain link and breaks your privacy.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
