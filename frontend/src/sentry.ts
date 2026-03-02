import * as Sentry from '@sentry/react';

const ADDRESS_RE = /0x[a-fA-F0-9]{40}/g;

export { Sentry };

export function initSentry(): void {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!dsn) return;

  Sentry.init({
    dsn,
    tracesSampleRate: 0.1,
    replaysSessionSampleRate: 0,
    replaysOnErrorSampleRate: 1.0,
    sendDefaultPii: false,
    beforeSend(event) {
      // Redact wallet addresses from all string fields
      const json = JSON.stringify(event);
      const redacted = json.replace(ADDRESS_RE, '0x[REDACTED]');
      return JSON.parse(redacted);
    },
  });
}
