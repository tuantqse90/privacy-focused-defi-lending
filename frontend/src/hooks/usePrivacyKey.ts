import { useCallback, useEffect, useRef, useState } from 'react';
import { useAccount, useWalletClient } from 'wagmi';
import { keccak256, toHex } from 'viem';
import { useAppStore } from '../store/useAppStore.js';
import { useOnboarding } from './useOnboarding.js';

export type DerivationStatus = 'idle' | 'signing' | 'derived' | 'error';

function buildSignMessage(chainId: number, address: string): string {
  return `ShadowLend Privacy Key v1\nChain: ${chainId}\nAddress: ${address}`;
}

export function usePrivacyKey() {
  const { address, isConnected, chainId } = useAccount();
  const { data: walletClient } = useWalletClient();
  const { setSecretKey, setWalletAddress, clearWallet } = useAppStore();
  const { onboardingInProgress } = useOnboarding();
  const [status, setStatus] = useState<DerivationStatus>('idle');
  const [error, setError] = useState<string | null>(null);
  const derivedForRef = useRef<string | null>(null);

  const deriveKey = useCallback(async () => {
    if (!address || !chainId || !walletClient) return;

    const derivedId = `${chainId}:${address}`;
    if (derivedForRef.current === derivedId) return;

    setStatus('signing');
    setError(null);

    try {
      const message = buildSignMessage(chainId, address);
      const signature = await walletClient.signMessage({ message, account: address });
      const secretKey = keccak256(toHex(signature));

      setSecretKey(secretKey);
      setWalletAddress(address);
      derivedForRef.current = derivedId;
      setStatus('derived');
    } catch (err) {
      setStatus('error');
      setError(err instanceof Error ? err.message : 'Signature rejected');
      derivedForRef.current = null;
    }
  }, [address, chainId, walletClient, setSecretKey, setWalletAddress]);

  // Auto-derive on connect (wait for walletClient to be ready)
  // Suppress during onboarding — let the Sign step trigger derivation explicitly.
  useEffect(() => {
    if (onboardingInProgress) return;
    if (isConnected && address && chainId && walletClient && status === 'idle') {
      deriveKey();
    }
  }, [isConnected, address, chainId, walletClient, status, deriveKey, onboardingInProgress]);

  // Clear on disconnect
  useEffect(() => {
    if (!isConnected) {
      clearWallet();
      setStatus('idle');
      setError(null);
      derivedForRef.current = null;
    }
  }, [isConnected, clearWallet]);

  return { status, error, deriveKey, isConnected, address };
}
