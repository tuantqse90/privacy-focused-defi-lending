import React from 'react';
import { WagmiProvider } from 'wagmi';
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PrivacyProvider } from '@privacy-defi/react';
import { wagmiConfig } from './wagmi.js';
import { DEFAULT_CONFIG } from './config.js';
import '@rainbow-me/rainbowkit/styles.css';

const queryClient = new QueryClient();

export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <WagmiProvider config={wagmiConfig}>
      <QueryClientProvider client={queryClient}>
        <RainbowKitProvider
          theme={darkTheme({
            accentColor: '#6E54FF',
            accentColorForeground: '#fff',
            borderRadius: 'medium',
            overlayBlur: 'small',
          })}
        >
          <PrivacyProvider config={DEFAULT_CONFIG.privacyClient}>
            {children}
          </PrivacyProvider>
        </RainbowKitProvider>
      </QueryClientProvider>
    </WagmiProvider>
  );
}
