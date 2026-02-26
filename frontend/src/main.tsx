import React from 'react';
import { createRoot } from 'react-dom/client';
import { PrivacyProvider } from '@privacy-defi/react';
import { App } from './App.js';
import { DEFAULT_CONFIG } from './config.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import './styles/index.css';

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <React.StrictMode>
    <ErrorBoundary>
      <PrivacyProvider config={DEFAULT_CONFIG.privacyClient}>
        <App />
      </PrivacyProvider>
    </ErrorBoundary>
  </React.StrictMode>,
);
