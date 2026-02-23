import { createContext, useContext, useState, useEffect, type ReactNode } from 'react';
import { PrivacyClient, type PrivacyClientConfig } from '@privacy-defi/sdk';

interface PrivacyContextValue {
  client: PrivacyClient | null;
  isConnecting: boolean;
  error: Error | null;
}

const PrivacyContext = createContext<PrivacyContextValue | null>(null);

export interface PrivacyProviderProps {
  config: PrivacyClientConfig;
  children: ReactNode;
}

export function PrivacyProvider({ config, children }: PrivacyProviderProps) {
  const [client, setClient] = useState<PrivacyClient | null>(null);
  const [isConnecting, setIsConnecting] = useState(true);
  const [error, setError] = useState<Error | null>(null);

  useEffect(() => {
    let cancelled = false;
    const privacyClient = new PrivacyClient(config);

    setIsConnecting(true);
    setError(null);

    privacyClient
      .connect()
      .then(() => {
        if (!cancelled) {
          setClient(privacyClient);
          setIsConnecting(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err : new Error(String(err)));
          setIsConnecting(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [config]);

  return (
    <PrivacyContext.Provider value={{ client, isConnecting, error }}>
      {children}
    </PrivacyContext.Provider>
  );
}

export function usePrivacyContext(): PrivacyContextValue {
  const ctx = useContext(PrivacyContext);
  if (!ctx) {
    throw new Error('usePrivacyContext must be used within a PrivacyProvider');
  }
  return ctx;
}
