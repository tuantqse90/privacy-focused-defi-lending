import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// Capture callbacks registered with web-vitals
const handlers: Record<string, Function> = {};
vi.mock('web-vitals', () => ({
  onCLS: vi.fn((cb: Function) => { handlers['CLS'] = cb; }),
  onFCP: vi.fn((cb: Function) => { handlers['FCP'] = cb; }),
  onLCP: vi.fn((cb: Function) => { handlers['LCP'] = cb; }),
  onINP: vi.fn((cb: Function) => { handlers['INP'] = cb; }),
  onTTFB: vi.fn((cb: Function) => { handlers['TTFB'] = cb; }),
}));

describe('vitals', () => {
  beforeEach(() => {
    vi.resetModules();
    Object.keys(handlers).forEach((k) => delete handlers[k]);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('registers handlers for all 5 web vitals', async () => {
    const { initWebVitals } = await import('../src/vitals.js');
    initWebVitals();
    expect(Object.keys(handlers)).toEqual(
      expect.arrayContaining(['CLS', 'FCP', 'LCP', 'INP', 'TTFB']),
    );
  });

  it('sends beacon with application/json Blob when endpoint configured', async () => {
    vi.stubEnv('VITE_VITALS_ENDPOINT', 'https://example.com/vitals');
    const sendBeaconSpy = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon: sendBeaconSpy });

    const { initWebVitals } = await import('../src/vitals.js');
    initWebVitals();

    handlers['LCP']({ name: 'LCP', value: 1234, rating: 'good', delta: 1234, id: 'v1', navigationType: 'navigate' });

    expect(sendBeaconSpy).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeaconSpy.mock.calls[0];
    expect(url).toBe('https://example.com/vitals');
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/json');
  });

  it('falls back to fetch when sendBeacon is unavailable', async () => {
    vi.stubEnv('VITE_VITALS_ENDPOINT', 'https://example.com/vitals');
    vi.stubGlobal('navigator', { sendBeacon: undefined });
    const fetchSpy = vi.fn(() => Promise.resolve(new Response()));
    vi.stubGlobal('fetch', fetchSpy);

    const { initWebVitals } = await import('../src/vitals.js');
    initWebVitals();

    handlers['CLS']({ name: 'CLS', value: 0.05, rating: 'good', delta: 0.05, id: 'v2', navigationType: 'navigate' });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });

  it('does nothing without endpoint configured', async () => {
    vi.stubEnv('VITE_VITALS_ENDPOINT', '');
    const sendBeaconSpy = vi.fn();
    vi.stubGlobal('navigator', { sendBeacon: sendBeaconSpy });
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    const { initWebVitals } = await import('../src/vitals.js');
    initWebVitals();

    handlers['TTFB']({ name: 'TTFB', value: 100, rating: 'good', delta: 100, id: 'v3', navigationType: 'navigate' });

    expect(sendBeaconSpy).not.toHaveBeenCalled();
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
