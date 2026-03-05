import React from 'react';
import type { ToastItem } from '../context/ToastContext.js';
import { getExplorerTxUrl } from '../utils/format.js';

const VARIANT_BORDER: Record<string, string> = {
  success: 'border-l-monad-success',
  error: 'border-l-monad-danger',
  info: 'border-l-monad-purple',
  warning: 'border-l-monad-warning',
};

interface ToastProps {
  toast: ToastItem;
  onDismiss: (id: number) => void;
}

export function Toast({ toast, onDismiss }: ToastProps) {
  return (
    <div
      className={`glass-card flex items-center gap-2 px-4 py-3 text-sm border-l-4 ${VARIANT_BORDER[toast.variant] ?? 'border-l-monad-purple'}`}
      style={{ animation: 'toast-in 0.25s ease-out' }}
      data-testid="toast"
      data-variant={toast.variant}
      role="alert"
    >
      <span className="flex-1">{toast.message}</span>
      {toast.txHash && (
        <a
          href={getExplorerTxUrl(toast.txHash)}
          target="_blank"
          rel="noopener noreferrer"
          className="shrink-0 text-xs font-medium text-monad-purple hover:text-monad-cyan transition-colors"
          data-testid="toast-tx-link"
        >
          View tx &rarr;
        </a>
      )}
      {toast.action && (
        <button
          className="shrink-0 px-2 py-0.5 rounded text-xs font-medium text-monad-purple border border-monad-purple/30 hover:bg-monad-purple/10 transition-colors"
          onClick={() => {
            toast.action?.onClick();
            onDismiss(toast.id);
          }}
          data-testid="toast-action"
        >
          {toast.action.label}
        </button>
      )}
      <button
        className="ml-auto text-monad-muted hover:text-monad-text text-base leading-none px-1 transition-colors"
        onClick={() => onDismiss(toast.id)}
        aria-label="Dismiss"
        data-testid="toast-dismiss"
      >
        &times;
      </button>
    </div>
  );
}

interface ToastContainerProps {
  toasts: ToastItem[];
  onDismiss: (id: number) => void;
}

export function ToastContainer({ toasts, onDismiss }: ToastContainerProps) {
  if (toasts.length === 0) return null;

  return (
    <div className="fixed bottom-20 lg:bottom-6 right-4 lg:right-6 flex flex-col gap-2 z-[9999] max-w-sm" data-testid="toast-container">
      {toasts.map((t) => (
        <Toast key={t.id} toast={t} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
