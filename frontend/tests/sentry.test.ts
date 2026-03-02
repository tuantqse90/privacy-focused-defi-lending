import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Mock @sentry/react before importing sentry module
const mockInit = vi.fn();
vi.mock('@sentry/react', () => ({
  init: mockInit,
  captureException: vi.fn(),
}));

describe('sentry', () => {
  beforeEach(() => {
    vi.resetModules();
    mockInit.mockClear();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('does not initialize Sentry without VITE_SENTRY_DSN', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', '');
    const { initSentry } = await import('../src/sentry.js');
    initSentry();
    expect(mockInit).not.toHaveBeenCalled();
  });

  it('initializes Sentry when DSN is set', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123');
    const { initSentry } = await import('../src/sentry.js');
    initSentry();
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({
        dsn: 'https://test@sentry.io/123',
        tracesSampleRate: 0.1,
        sendDefaultPii: false,
      }),
    );
  });

  it('redacts wallet addresses in beforeSend', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123');
    const { initSentry } = await import('../src/sentry.js');
    initSentry();

    const beforeSend = mockInit.mock.calls[0][0].beforeSend;
    const event = {
      message: 'Error for 0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2',
      extra: { wallet: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48' },
    };
    const result = beforeSend(event);
    expect(result.message).toContain('0x[REDACTED]');
    expect(result.message).not.toContain('0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2');
    expect(JSON.stringify(result)).not.toContain('0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48');
  });

  it('disables session replays by default', async () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://test@sentry.io/123');
    const { initSentry } = await import('../src/sentry.js');
    initSentry();
    expect(mockInit).toHaveBeenCalledWith(
      expect.objectContaining({
        replaysSessionSampleRate: 0,
        replaysOnErrorSampleRate: 1.0,
      }),
    );
  });
});
