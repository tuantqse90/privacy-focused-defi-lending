import React from 'react';
import { useAppStore } from '../store/useAppStore.js';

const STEPS = [
  {
    number: '1',
    title: 'Deposit',
    description: 'Deposit tokens into a privacy vault to create your first private note.',
    gradient: 'from-monad-purple to-[#8B6FFF]',
  },
  {
    number: '2',
    title: 'Borrow',
    description: 'Borrow against your collateral while keeping your position private.',
    gradient: 'from-monad-cyan to-[#00B4D8]',
  },
  {
    number: '3',
    title: 'Withdraw',
    description: 'Withdraw to any address with unlinkable privacy.',
    gradient: 'from-monad-success to-[#2DD4BF]',
  },
];

export function EmptyDashboard() {
  const { setPage } = useAppStore();

  return (
    <div className="text-center py-8" data-testid="empty-dashboard">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-monad-purple/10 flex items-center justify-center">
        <svg className="w-8 h-8 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v12m-3-2.818.879.659c1.171.879 3.07.879 4.242 0 1.172-.879 1.172-2.303 0-3.182C13.536 12.219 12.768 12 12 12c-.725 0-1.45-.22-2.003-.659-1.106-.879-1.106-2.303 0-3.182s2.9-.879 4.006 0l.415.33M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z" />
        </svg>
      </div>

      <h3 className="text-xl font-semibold mb-2">No Active Notes</h3>
      <p className="text-monad-muted text-sm mb-8 max-w-md mx-auto">
        Get started with private DeFi lending in three steps.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto mb-8">
        {STEPS.map((step) => (
          <div key={step.title} className="glass-card p-5 text-left">
            <div
              className={`w-8 h-8 rounded-lg bg-gradient-to-br ${step.gradient} flex items-center justify-center mb-3`}
            >
              <span className="text-white font-bold text-xs">{step.number}</span>
            </div>
            <h4 className="font-semibold text-sm mb-1">{step.title}</h4>
            <p className="text-xs text-monad-muted leading-relaxed">{step.description}</p>
          </div>
        ))}
      </div>

      <button
        type="button"
        className="px-6 py-2.5 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
        onClick={() => setPage('deposit')}
        data-testid="first-deposit-btn"
      >
        Make Your First Deposit
      </button>
    </div>
  );
}
