import React, { Suspense } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App.js';
import { ErrorBoundary } from './components/ErrorBoundary.js';
import { Spinner } from './components/Spinner.js';
import { initSentry } from './sentry.js';
import { initWebVitals } from './vitals.js';
import './i18n/index.js';
import './styles/index.css';

initSentry();
initWebVitals();

const LazyProviders = React.lazy(() =>
  import('./Providers.js').then((m) => ({ default: m.Providers })),
);

const root = document.getElementById('root');
if (!root) throw new Error('Root element not found');

createRoot(root).render(
  <React.StrictMode>
    <ErrorBoundary>
      <Suspense fallback={<div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}><Spinner /></div>}>
        <LazyProviders>
          <App />
        </LazyProviders>
      </Suspense>
    </ErrorBoundary>
  </React.StrictMode>,
);
