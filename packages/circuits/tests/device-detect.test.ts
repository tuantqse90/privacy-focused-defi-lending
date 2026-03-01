import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { detectDeviceCapabilities, isMobileDevice, hasSharedArrayBuffer } from '../src/device-detect.js';

describe('device-detect', () => {
  const originalNavigator = globalThis.navigator;

  afterEach(() => {
    Object.defineProperty(globalThis, 'navigator', {
      value: originalNavigator,
      writable: true,
      configurable: true,
    });
  });

  describe('isMobileDevice', () => {
    it('should return false in non-browser env', () => {
      Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true });
      expect(isMobileDevice()).toBe(false);
    });

    it('should detect iPhone', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
        configurable: true,
      });
      expect(isMobileDevice()).toBe(true);
    });

    it('should detect Android', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918B)' },
        configurable: true,
      });
      expect(isMobileDevice()).toBe(true);
    });

    it('should return false for desktop Chrome', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120.0' },
        configurable: true,
      });
      expect(isMobileDevice()).toBe(false);
    });
  });

  describe('detectDeviceCapabilities', () => {
    it('should recommend 1 thread on mobile', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)',
          hardwareConcurrency: 6,
        },
        configurable: true,
      });
      const caps = detectDeviceCapabilities();
      expect(caps.isMobile).toBe(true);
      expect(caps.recommendedThreads).toBe(1);
      expect(caps.maxConcurrency).toBe(1);
      expect(caps.shouldDestroyAfterProof).toBe(true);
    });

    it('should recommend multiple threads on desktop with SharedArrayBuffer', () => {
      Object.defineProperty(globalThis, 'navigator', {
        value: {
          userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0',
          hardwareConcurrency: 8,
        },
        configurable: true,
      });
      const caps = detectDeviceCapabilities();
      expect(caps.isMobile).toBe(false);
      expect(caps.recommendedThreads).toBeGreaterThanOrEqual(1);
    });
  });
});
