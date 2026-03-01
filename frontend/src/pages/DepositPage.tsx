import React from 'react';
import { DepositForm } from '../components/DepositForm.js';
import { ConnectForm } from '../components/ConnectForm.js';
import { useAppStore } from '../store/useAppStore.js';
import { Shield, Eye, Layers, Lightbulb } from 'lucide-react';

export function DepositPage() {
  const { secretKey, walletAddress } = useAppStore();

  if (!walletAddress || !secretKey) {
    return <ConnectForm />;
  }

  return (
    <div data-testid="deposit-page">
      <h2 className="text-2xl font-semibold mb-2">Deposit Collateral</h2>
      <p className="text-monad-muted text-sm mb-6">Deposit assets into a private note. Your identity and amount will be hidden using ZK proofs.</p>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2">
          <DepositForm />
        </div>
        <div className="space-y-4" data-testid="deposit-info">
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5">
            <h3 className="text-sm font-semibold text-monad-text mb-3">How Deposit Works</h3>
            <ol className="space-y-3 text-xs text-monad-muted leading-relaxed list-decimal list-inside">
              <li>Choose an asset (WETH or USDC) and a fixed denomination</li>
              <li>A ZK proof is generated client-side proving you own the tokens</li>
              <li>Tokens are sent to the PrivacyVault smart contract</li>
              <li>A private <strong className="text-monad-text">Note</strong> is created — only you can see it</li>
            </ol>
          </div>
          <div className="rounded-xl bg-monad-surface/60 border border-monad-border p-5 space-y-3">
            <div className="flex items-start gap-3">
              <Shield size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Privacy</strong> — Your identity and amount are hidden on-chain via ZK proofs</p>
            </div>
            <div className="flex items-start gap-3">
              <Eye size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Non-custodial</strong> — Only your secret key can access your deposited funds</p>
            </div>
            <div className="flex items-start gap-3">
              <Layers size={16} className="text-monad-purple mt-0.5 shrink-0" />
              <p className="text-xs text-monad-muted"><strong className="text-monad-text">Anonymity set</strong> — Fixed denominations maximize your privacy by blending with others</p>
            </div>
          </div>
          <div className="rounded-xl bg-monad-purple/5 border border-monad-purple/20 p-4 flex items-start gap-3">
            <Lightbulb size={16} className="text-monad-purple mt-0.5 shrink-0" />
            <p className="text-xs text-monad-muted"><strong className="text-monad-text">Tip:</strong> Use fixed denominations (0.1 / 1 / 10 / 100 ETH) for the strongest privacy. Custom amounts have a smaller anonymity set.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
