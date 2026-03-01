import React from 'react';
import { usePrivacyKey } from '../../hooks/usePrivacyKey.js';
import { Spinner } from '../Spinner.js';

export function SignStep() {
  const { status, error, deriveKey } = usePrivacyKey();

  return (
    <div className="text-center max-w-md mx-auto" data-testid="sign-step">
      <div className="w-16 h-16 mx-auto mb-4 rounded-2xl bg-monad-purple/10 flex items-center justify-center">
        <svg className="w-8 h-8 text-monad-purple" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 5.25a3 3 0 0 1 3 3m3 0a6 6 0 0 1-7.029 5.912c-.563-.097-1.159.026-1.563.43L10.5 17.25H8.25v2.25H6v2.25H2.25v-2.818c0-.597.237-1.17.659-1.591l6.499-6.499c.404-.404.527-1 .43-1.563A6 6 0 1 1 21.75 8.25Z" />
        </svg>
      </div>

      <h2 className="text-2xl font-bold mb-2">Derive Your Privacy Key</h2>
      <p className="text-monad-muted mb-4 text-sm leading-relaxed">
        Sign a message with your wallet to derive a unique privacy key. This key encrypts your notes and generates ZK proofs.
      </p>

      <div className="glass-card p-4 mb-6 text-left space-y-2">
        <div className="flex items-start gap-2">
          <svg className="w-4 h-4 text-monad-success mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
          <span className="text-xs text-monad-muted">No gas fee required — just a signature</span>
        </div>
        <div className="flex items-start gap-2">
          <svg className="w-4 h-4 text-monad-success mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
          <span className="text-xs text-monad-muted">Key never leaves your browser</span>
        </div>
        <div className="flex items-start gap-2">
          <svg className="w-4 h-4 text-monad-success mt-0.5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
          <span className="text-xs text-monad-muted">Deterministic — same wallet always produces same key</span>
        </div>
      </div>

      {status === 'derived' ? (
        <div className="inline-flex items-center gap-2 text-monad-success" data-testid="key-derived">
          <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
          <span className="text-sm font-medium">Privacy key derived</span>
        </div>
      ) : status === 'signing' ? (
        <div className="inline-flex items-center gap-2 text-monad-muted" data-testid="key-signing">
          <Spinner size="sm" />
          <span className="text-sm">Waiting for signature...</span>
        </div>
      ) : (
        <button
          type="button"
          className="px-6 py-2.5 rounded-lg font-medium text-sm text-white bg-gradient-to-r from-monad-purple to-[#8B6FFF] hover:shadow-lg hover:shadow-monad-purple/35 active:scale-[0.98] transition-all"
          onClick={deriveKey}
          data-testid="derive-key-btn"
        >
          Sign Message
        </button>
      )}

      {status === 'error' && error && (
        <p className="text-monad-danger text-xs mt-3" data-testid="derive-error">{error}</p>
      )}
    </div>
  );
}
