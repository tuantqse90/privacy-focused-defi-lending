import { useState, useEffect } from 'react';
import { MerkleTreeClient } from '@privacy-defi/sdk';
import { usePrivacyContext } from '../context/PrivacyContext.js';

export type AnonymityStrength = 'Weak' | 'Moderate' | 'Strong';

export interface UseAnonymitySetResult {
  size: number;
  strength: AnonymityStrength;
  isLoading: boolean;
}

function getStrength(leafCount: number): AnonymityStrength {
  if (leafCount >= 1000) return 'Strong';
  if (leafCount >= 100) return 'Moderate';
  return 'Weak';
}

export function useAnonymitySet(indexerUrl?: string): UseAnonymitySetResult {
  const { client } = usePrivacyContext();
  const [size, setSize] = useState(0);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const fetchLeafCount = async () => {
      // Use provided indexer URL or try to detect from client config
      const url = indexerUrl;
      if (!url) {
        setIsLoading(false);
        return;
      }

      try {
        const merkleClient = new MerkleTreeClient(url);
        const count = await merkleClient.getLeafCount();
        if (!cancelled) {
          setSize(count);
          setIsLoading(false);
        }
      } catch {
        if (!cancelled) {
          setSize(0);
          setIsLoading(false);
        }
      }
    };

    void fetchLeafCount();

    return () => {
      cancelled = true;
    };
  }, [client, indexerUrl]);

  return {
    size,
    strength: getStrength(size),
    isLoading,
  };
}
