import { useCallback } from 'react';

export type AnalyticsEvent =
  | 'wallet_connected'
  | 'deposit_started'
  | 'deposit_completed'
  | 'borrow_started'
  | 'borrow_completed'
  | 'repay_started'
  | 'repay_completed'
  | 'withdraw_started'
  | 'withdraw_completed'
  | 'proof_generated'
  | 'language_changed'
  | 'page_viewed';

function sendEvent(event: AnalyticsEvent): void {
  const endpoint = import.meta.env.VITE_ANALYTICS_ENDPOINT as string | undefined;
  if (!endpoint) return;

  try {
    const body = JSON.stringify({ event });
    if (typeof navigator !== 'undefined' && navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon(endpoint, blob);
    } else {
      fetch(endpoint, {
        body,
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Never throw — analytics is best-effort
  }
}

export function useAnalytics() {
  const track = useCallback((event: AnalyticsEvent) => {
    sendEvent(event);
  }, []);

  return { track };
}
