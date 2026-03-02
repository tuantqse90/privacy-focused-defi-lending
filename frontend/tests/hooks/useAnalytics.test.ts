import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useAnalytics } from '../../src/hooks/useAnalytics.js';

describe('useAnalytics', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('sends event via sendBeacon when endpoint is configured', () => {
    vi.stubEnv('VITE_ANALYTICS_ENDPOINT', 'https://example.com/analytics');
    const sendBeaconSpy = vi.fn(() => true);
    vi.stubGlobal('navigator', { sendBeacon: sendBeaconSpy });

    const { result } = renderHook(() => useAnalytics());
    act(() => { result.current.track('deposit_started'); });

    expect(sendBeaconSpy).toHaveBeenCalledTimes(1);
    const [url, blob] = sendBeaconSpy.mock.calls[0];
    expect(url).toBe('https://example.com/analytics');
    expect(blob).toBeInstanceOf(Blob);
    expect(blob.type).toBe('application/json');
  });

  it('does nothing without VITE_ANALYTICS_ENDPOINT', () => {
    vi.stubEnv('VITE_ANALYTICS_ENDPOINT', '');
    const sendBeaconSpy = vi.fn();
    vi.stubGlobal('navigator', { sendBeacon: sendBeaconSpy });

    const { result } = renderHook(() => useAnalytics());
    act(() => { result.current.track('page_viewed'); });

    expect(sendBeaconSpy).not.toHaveBeenCalled();
  });

  it('does not throw on failure', () => {
    vi.stubEnv('VITE_ANALYTICS_ENDPOINT', 'https://example.com/analytics');
    vi.stubGlobal('navigator', { sendBeacon: () => { throw new Error('fail'); } });

    const { result } = renderHook(() => useAnalytics());
    expect(() => {
      act(() => { result.current.track('wallet_connected'); });
    }).not.toThrow();
  });

  it('falls back to fetch when sendBeacon is unavailable', () => {
    vi.stubEnv('VITE_ANALYTICS_ENDPOINT', 'https://example.com/analytics');
    vi.stubGlobal('navigator', { sendBeacon: undefined });
    const fetchSpy = vi.fn(() => Promise.resolve(new Response()));
    vi.stubGlobal('fetch', fetchSpy);

    const { result } = renderHook(() => useAnalytics());
    act(() => { result.current.track('language_changed'); });

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(fetchSpy.mock.calls[0][1]).toEqual(
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      }),
    );
  });
});
