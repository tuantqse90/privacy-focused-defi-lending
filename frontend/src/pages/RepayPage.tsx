import React from 'react';
import { RepayForm } from '../components/RepayForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { Shield, Heart, TrendingUp, Lightbulb } from 'lucide-react';

export function RepayPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="repay-page">
      <h2 className="text-2xl font-semibold mb-2">Repay Debt</h2>
      <p className="text-monad-muted text-sm mb-6">Repay outstanding debt on your private positions.</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <RepayForm />
        </div>
        <div className="space-y-4" data-testid="repay-info">
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5">
            <h3 className="text-sm font-semibold text-monad-text mb-3">How Repay Works</h3>
            <ol className="space-y-3 text-xs text-monad-muted leading-relaxed list-decimal list-inside">
              <li>Select a note that has outstanding debt</li>
              <li>Enter the repayment amount (partial or full)</li>
              <li>A ZK proof is generated to validate the repayment privately</li>
              <li>The old note is nullified and a new note with reduced debt is created</li>
            </ol>
          </div>
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <Shield size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Private repayment</strong> — The amount you repay is hidden on-chain</p>
            </div>
            <div className="flex items-start gap-3">
              <Heart size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Health factor</strong> — Repaying increases your health factor, reducing liquidation risk</p>
            </div>
            <div className="flex items-start gap-3">
              <TrendingUp size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Unlock collateral</strong> — Fully repaying debt allows you to withdraw your collateral</p>
            </div>
          </div>
          <div className="rounded-xl bg-monad-purple/5 border border-monad-purple/20 p-4 flex items-start gap-3">
            <Lightbulb size={16} className="text-monad-purple mt-0.5 shrink-0" />
            <p className="text-xs text-monad-muted"><strong className="text-monad-text">Tip:</strong> Keep your health factor above 1.5 to maintain a safety buffer against price volatility.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
