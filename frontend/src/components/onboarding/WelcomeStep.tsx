import React from 'react';

const FEATURES = [
  {
    icon: (
      <svg className="w-8 h-8 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75 11.25 15 15 9.75m-3-7.036A11.959 11.959 0 0 1 3.598 6 11.99 11.99 0 0 0 3 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285Z" />
      </svg>
    ),
    title: 'Private Transactions',
    description: 'Your identity, collateral, and loan positions are hidden using Zero-Knowledge proofs.',
  },
  {
    icon: (
      <svg className="w-8 h-8 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.036 12.322a1.012 1.012 0 0 1 0-.639C3.423 7.51 7.36 4.5 12 4.5c4.638 0 8.573 3.007 9.963 7.178.07.207.07.431 0 .639C20.577 16.49 16.64 19.5 12 19.5c-4.638 0-8.573-3.007-9.963-7.178Z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z" />
      </svg>
    ),
    title: 'Non-Custodial',
    description: 'You retain sole control via secret keys. The system cannot seize or freeze your funds.',
  },
  {
    icon: (
      <svg className="w-8 h-8 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M6.429 9.75 2.25 12l4.179 2.25m0-4.5 5.571 3 5.571-3m-11.142 0L2.25 7.5 12 2.25l9.75 5.25-4.179 2.25m0 0L21.75 12l-4.179 2.25m0 0L21.75 16.5 12 21.75 2.25 16.5l4.179-2.25m0 0 5.571 3 5.571-3" />
      </svg>
    ),
    title: 'Multi-Protocol',
    description: 'Access Morpho V2, Curvance, and TownSquare lending pools through a single privacy layer.',
  },
];

export function WelcomeStep() {
  return (
    <div className="text-center" data-testid="welcome-step">
      <h2 className="text-3xl font-bold mb-2 bg-gradient-to-r from-monad-purple to-[#8B6FFF] bg-clip-text text-transparent">
        Welcome to ShadowLend
      </h2>
      <p className="text-monad-muted mb-8 max-w-md mx-auto">
        Privacy-preserving DeFi lending powered by Zero-Knowledge proofs on Monad.
      </p>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 max-w-2xl mx-auto">
        {FEATURES.map((feature) => (
          <div
            key={feature.title}
            className="glass-card p-5 text-left hover:border-monad-purple transition-colors"
          >
            <div className="mb-3">{feature.icon}</div>
            <h3 className="font-semibold text-sm mb-1">{feature.title}</h3>
            <p className="text-xs text-monad-muted leading-relaxed">{feature.description}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
