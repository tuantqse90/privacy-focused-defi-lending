import React from 'react';
import { useAppStore } from '../../store/useAppStore.js';

const LIFECYCLE_STEPS = [
  {
    number: '1',
    title: 'Deposit',
    description: 'Deposit tokens into a privacy vault. Your deposit creates a private UTXO note.',
    color: 'from-monad-purple to-[#8B6FFF]',
  },
  {
    number: '2',
    title: 'Borrow',
    description: 'Borrow against your collateral without revealing your position to anyone.',
    color: 'from-monad-cyan to-[#00B4D8]',
  },
  {
    number: '3',
    title: 'Repay',
    description: 'Repay your debt privately. Only you know when your loan is closed.',
    color: 'from-monad-success to-[#2DD4BF]',
  },
  {
    number: '4',
    title: 'Withdraw',
    description: 'Withdraw to any address. The link between deposit and withdrawal is broken.',
    color: 'from-monad-orange to-[#FB923C]',
  },
];

interface DepositGuideStepProps {
  onGoToDeposit?: () => void;
}

export function DepositGuideStep({ onGoToDeposit }: DepositGuideStepProps) {
  const { setPage } = useAppStore();

  const handleGoToDeposit = () => {
    setPage('deposit');
    onGoToDeposit?.();
  };

  return (
    <div className="text-center max-w-lg mx-auto" data-testid="deposit-guide-step">
      <h2 className="text-2xl font-bold mb-2">How It Works</h2>
      <p className="text-monad-muted mb-6 text-sm">
        The privacy lifecycle in four steps. Fixed denomination amounts ensure maximum anonymity.
      </p>

      <div className="space-y-3 mb-6">
        {LIFECYCLE_STEPS.map((step, i) => (
          <div key={step.title} className="glass-card p-4 flex items-center gap-4 text-left">
            <div
              className={`w-10 h-10 rounded-xl bg-gradient-to-br ${step.color} flex items-center justify-center shrink-0`}
            >
              <span className="text-white font-bold text-sm">{step.number}</span>
            </div>
            <div>
              <h4 className="font-semibold text-sm">{step.title}</h4>
              <p className="text-xs text-monad-muted leading-relaxed">{step.description}</p>
            </div>
            {i < LIFECYCLE_STEPS.length - 1 && (
              <div className="absolute left-[2.25rem] mt-10 w-px h-3 bg-monad-border hidden sm:block" />
            )}
          </div>
        ))}
      </div>

      <div className="glass-card p-4 mb-6 text-left">
        <h4 className="font-semibold text-sm mb-1">About Denominations</h4>
        <p className="text-xs text-monad-muted leading-relaxed">
          Deposits use fixed amounts (0.1, 1, 10, 100 ETH) to ensure every user in a denomination tier
          looks identical on-chain. The larger the tier, the stronger your anonymity set.
        </p>
      </div>

      <button
        type="button"
        className="px-6 py-2.5 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
        onClick={handleGoToDeposit}
        data-testid="go-to-deposit-btn"
      >
        Go to Deposit
      </button>
    </div>
  );
}
