import React from 'react';
import { createRoot } from 'react-dom/client';
import { WagmiProvider } from 'wagmi';
import { RainbowKitProvider, darkTheme } from '@rainbow-me/rainbowkit';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { PrivacyProvider } from '@privacy-defi/react';
import { App } from './App.js';
import { DEFAULT_CONFIG } from './config.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { wagmiConfig } from './wagmi.js';
import '@rainbow-me/rainbowkit/styles.css';
import './styles/index.css';

const queryClient = new QueryClient();

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <React.StrictMode>
    <ErrorBoundary>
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
              <App />
            </PrivacyProvider>
          </RainbowKitProvider>
        </QueryClientProvider>
      </WagmiProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
