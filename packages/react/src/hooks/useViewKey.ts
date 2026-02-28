import { useState, useCallback, useMemo } from 'react';
import type { PositionMetadata } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export interface UseViewKeyResult {
  /** Whether a ViewKeyManager is available (requires viewKeySeed in config). */
  isAvailable: boolean;
  /** Whether the view key manager is initialized with keys. */
  isInitialized: boolean;
  /** Full view key public key (hex). */
  fullViewPublicKey: `0x${string}` | null;
  /** Incoming view key public key (hex). */
  incomingViewPublicKey: `0x${string}` | null;
  /** Export the view key bundle for backup or sharing. Returns null on error. */
  exportBundle: () => unknown | null;
  /** Encrypt metadata for view key holder. Returns null on error. */
  encryptForViewKey: (commitment: `0x${string}`, metadata: PositionMetadata) => `0x${string}` | null;
  /** Error from last operation. */
  error: string | null;
}

export function useViewKey(): UseViewKeyResult {
  const { client } = usePrivacyContext();
  const [error, setError] = useState<string | null>(null);

  const manager = useMemo(() => {
    return client?.viewKeyManager ?? null;
  }, [client]);

  const isAvailable = manager !== null;
  const isInitialized = manager?.isInitialized ?? false;

  const fullViewPublicKey = useMemo((): `0x${string}` | null => {
    try {
      return manager?.isInitialized ? manager.fullViewPublicKey : null;
    } catch {
      return null;
    }
  }, [manager]);

  const incomingViewPublicKey = useMemo((): `0x${string}` | null => {
    try {
      return manager?.isInitialized ? manager.incomingViewPublicKey : null;
    } catch {
      return null;
    }
  }, [manager]);

  const exportBundle = useCallback((): unknown | null => {
    if (!manager?.isInitialized) {
      setError('View key not initialized');
      return null;
    }
    try {
      setError(null);
      return manager.exportBundle();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export bundle');
      return null;
    }
  }, [manager]);

  const encryptForViewKey = useCallback(
    (commitment: `0x${string}`, metadata: PositionMetadata): `0x${string}` | null => {
      if (!manager?.isInitialized) {
        setError('View key not initialized');
        return null;
      }
      try {
        setError(null);
        return manager.encryptForViewKey(commitment, metadata);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to encrypt');
        return null;
      }
    },
    [manager],
  );

  return {
    isAvailable,
    isInitialized,
    fullViewPublicKey,
    incomingViewPublicKey,
    exportBundle,
    encryptForViewKey,
    error,
  };
}
